import { Queue, Worker, Job } from 'bullmq';
import { redisConfig, connection } from '../config/redis';
import { HistoryService } from '../services/history.service';
import { OpenAIService } from '../services/openai.service';
import { EvolutionService } from '../services/evolution.service';

const historyService = new HistoryService();
const openAIService = new OpenAIService();
const evolutionService = new EvolutionService();

export const messageQueue = new Queue('messageQueue', {
    connection: redisConfig
});

export const messageWorker = new Worker('messageQueue', async (job: Job) => {
    // New payload structure from webhook.controller.ts
    const { remoteJid, instance } = job.data;
    console.log(`[Queue] Processing batch for group ${remoteJid} (Job ${job.id})`);

    try {
        // 1. Fetch buffered messages
        const redisKey = `group_messages:${remoteJid}`;
        const rawMessages = await connection.lrange(redisKey, 0, -1);

        if (!rawMessages || rawMessages.length === 0) {
            console.log(`[Worker] No messages found in buffer for ${remoteJid}`);
            return;
        }

        // Clear buffer AFTER fetching
        await connection.del(redisKey);

        const messages = rawMessages.map(msg => JSON.parse(msg));
        console.log(`[Worker] Processing ${messages.length} messages for ${remoteJid}`);

        // 2. Combine Text and Context
        // Use the last pushName as the "primary" user for identifying the contact in CRM
        const lastMessage = messages[messages.length - 1];
        const pushName = lastMessage.pushName || 'Usuário';

        // Combine all texts into a transcript format
        const fullTextContent = messages.map(m => `[${m.pushName}]: ${m.text}`).join('\n');

        // 3. AI Relevance Filter (on the batch)
        console.log(`[Worker] Validating batch relevance...`);
        const isRelevant = await openAIService.validateMessageRelevance(fullTextContent);

        if (!isRelevant) {
            console.log(`[Worker] Batch ignored by AI (Not relevant/Internal chatter): "${fullTextContent.substring(0, 50).replace(/\n/g, ' ')}..."`);
            return;
        }

        // 4. Get or Create Contact (Use Group ID as contact)
        const contact = await historyService.createContact(remoteJid, pushName);
        console.log(`[Worker] Contact resolved: ${contact.id}`);

        // 4.1 Check Bot Status (Handoff)
        if (!contact.isBotActive) {
            console.log(`[Worker] Bot inactive for contact: ${contact.id}`);
            return;
        }

        // 5. Save Messages to History 
        // Save the combined transcript as a single 'user' message to give context to AI
        await historyService.saveMessage(contact.id, 'user', fullTextContent);

        // 6. Retrieve Context
        const lastMessages = await historyService.getLastMessages(contact.id, 10);

        // 7. Generate AI Response
        console.log(`[Worker] Generating AI response for batch...`);
        // Pass the combined text as the "new message"
        const responseText = await openAIService.generateResponse(pushName, lastMessages, fullTextContent);

        // 8. Handoff/Silence Checks
        if (responseText.includes('[SILENCIO]')) {
            console.log(`[Worker] Silence triggered.`);
            return;
        }

        if (responseText.includes('[TRANSBORDO]')) {
            console.log(`[Worker] Handoff triggered.`);
            await historyService.setBotStatus(remoteJid, false);
            const handoffMessage = "Entendi. Estou transferindo seu atendimento para um de nossos especialistas humanos.";
            await evolutionService.sendText(remoteJid, handoffMessage, instance);
            await historyService.saveMessage(contact.id, 'assistant', handoffMessage);
            return;
        }

        console.log(`[Worker] AI response: ${responseText}`);

        // 9. Send Response
        const responseTextWithPrefix = `Assistente virtual: Anya\n\n${responseText}`;
        console.log(`[Worker] Sending response to ${remoteJid}`);
        console.log(`[Worker] AI response with prefix: ${responseTextWithPrefix}`);
        await evolutionService.sendText(remoteJid, responseTextWithPrefix, instance);

        // 10. Save Assistant Message
        await historyService.saveMessage(contact.id, 'assistant', responseText);

    } catch (error) {
        console.error(`[Worker] Error processing job ${job.id}:`, error);
        throw error;
    }

}, {
    connection: redisConfig
});

messageWorker.on('completed', job => {
    console.log(`[Queue] Job ${job.id} has completed!`);
});

messageWorker.on('failed', (job, err) => {
    console.log(`[Queue] Job ${job?.id} has failed with ${err.message}`);
});
