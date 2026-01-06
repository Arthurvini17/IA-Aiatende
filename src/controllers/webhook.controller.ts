import { Request, Response } from 'express';
import { HistoryService } from '../services/history.service';
import { OpenAIService } from '../services/openai.service';
import { EvolutionService } from '../services/evolution.service';

const historyService = new HistoryService();
const openAIService = new OpenAIService();
const evolutionService = new EvolutionService();

// Stray lines removed

export const webhookController = async (req: Request, res: Response) => {
    try {
        const event = req.body;

        // console.dir(event, { depth: null }); // Too verbose, disabling
        console.log(`[Webhook] Event received. Checking type...`);
        // We only care about MESSAGES_UPSERT
        // Fix: Evolution API sends 'event' property, usually lowercase 'messages.upsert'
        const eventType = event.event || event.type;
        if (eventType !== 'messages.upsert' && eventType !== 'MESSAGES_UPSERT') {
            console.log(`[Webhook] Ignored event type: ${eventType}`);
            return res.status(200).send('Ignored event type');
        }

        const messageData = event.data;
        const key = messageData.key;
        const remoteJid = key.remoteJid;
        const fromMe = key.fromMe;

        // Ignore updates from our own bot to prevent loops
        if (fromMe) {
            return res.status(200).send('Ignored fromMe');
        }

        const pushName = messageData.pushName || 'Usuário';
        const textContent = messageData.message?.conversation || messageData.message?.extendedTextMessage?.text;

        if (!textContent) {
            return res.status(200).send('No text content found');
        }

        // 1. Get or Create Contact
        console.log(`[Webhook] Processing contact for remoteJid: ${remoteJid}`);
        const contact = await historyService.createContact(remoteJid, pushName);
        console.log(`[Webhook] Contact resolved: ${contact.id}`);

        // 2. Check Bot Status (Handoff)
        if (!contact.isBotActive) {
            console.log(`[Webhook] Bot inactive for contact: ${contact.id}`);
            return res.status(200).send('Bot inactive for this user');
        }

        // 3. Save User Message
        console.log(`[Webhook] Saving user message...`);
        await historyService.saveMessage(contact.id, 'user', textContent);
        console.log(`[Webhook] User message saved.`);

        // 4. Retrieve Context
        const lastMessages = await historyService.getLastMessages(contact.id, 10);

        // 5. Generate AI Response
        console.log(`[Webhook] Generating AI response...`);
        const responseText = await openAIService.generateResponse(pushName, lastMessages, textContent);
        console.log(`[Webhook] AI Response generated.`);

        // 5.1 Check for Handoff Intention
        if (responseText.includes('[TRANSBORDO]')) {
            console.log(`[Webhook] Handoff triggered.`);
            await historyService.setBotStatus(remoteJid, false);
            const handoffMessage = "Entendi. Estou transferindo seu atendimento para um de nossos especialistas humanos. Aguarde um momento.";
            await evolutionService.sendText(remoteJid, handoffMessage, event.instance);
            await historyService.saveMessage(contact.id, 'assistant', handoffMessage);
            return res.status(200).json({ status: 'handoff_triggered' });
        }

        // 6. Send Response via Evolution
        await evolutionService.sendText(remoteJid, responseText, event.instance);

        // 7. Save Assistant Message
        await historyService.saveMessage(contact.id, 'assistant', responseText);

        return res.status(200).json({ status: 'processed' });

    } catch (error: any) {
        console.error('Error processing webhook:', error);
        return res.status(500).json({ error: error.message });
    }
};
