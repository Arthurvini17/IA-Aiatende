import { Queue, Worker, Job } from 'bullmq';
import { redisConfig } from '../config/redis';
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
    const { event } = job.data;
    console.log(`[Queue] Processing message for job ${job.id}`);

    try {
        const messageData = event.data;
        const key = messageData.key;
        const remoteJid = key.remoteJid;
        const pushName = messageData.pushName || 'Usuário';
        const textContent = messageData.message?.conversation || messageData.message?.extendedTextMessage?.text;

        // 0. AI Relevance Filter
        console.log(`[Worker] Validating message relevance for job ${job.id}...`);
        const isRelevant = await openAIService.validateMessageRelevance(textContent);

        if (!isRelevant) {
            console.log(`[Worker] Message ignored by AI (Not relevant/Internal chatter): "${textContent}"`);
            return; // Stop processing
        }
        console.log(`[Worker] Message validated as relevant.`);

        // 1. Get or Create Contact
        console.log(`[Worker] Processing contact for remoteJid: ${remoteJid}`);
        const contact = await historyService.createContact(remoteJid, pushName);
        console.log(`[Worker] Contact resolved: ${contact.id}`);

        // 2. Check Bot Status (Handoff)
        if (!contact.isBotActive) {
            console.log(`[Worker] Bot inactive for contact: ${contact.id}`);
            return; // Stop processing
        }

        // 3. Save User Message
        console.log(`[Worker] Saving user message...`);
        await historyService.saveMessage(contact.id, 'user', textContent);
        console.log(`[Worker] User message saved.`);

        // 4. Retrieve Context
        const lastMessages = await historyService.getLastMessages(contact.id, 10);

        // 5. Generate AI Response
        console.log(`[Worker] Generating AI response...`);
        const responseText = await openAIService.generateResponse(pushName, lastMessages, textContent);
        console.log(`[Worker] AI Response generated.`);

        // 5.1 Check for Handoff Intention
        if (responseText.includes('[TRANSBORDO]')) {
            console.log(`[Worker] Handoff triggered.`);
            await historyService.setBotStatus(remoteJid, false);
            const handoffMessage = "Entendi. Estou transferindo seu atendimento para um de nossos especialistas humanos. Aguarde um momento.";
            await evolutionService.sendText(remoteJid, handoffMessage, event.instance);
            await historyService.saveMessage(contact.id, 'assistant', handoffMessage);
            return;
        }

        // 6. Send Response via Evolution
        await evolutionService.sendText(remoteJid, responseText, event.instance);

        // 7. Save Assistant Message
        await historyService.saveMessage(contact.id, 'assistant', responseText);

    } catch (error) {
        console.error(`[Worker] Error processing job ${job.id}:`, error);
        throw error; // Let BullMQ handle retries if configured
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
