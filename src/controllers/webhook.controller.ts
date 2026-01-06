import { Request, Response } from 'express';
import { HistoryService } from '../services/history.service';
import { OpenAIService } from '../services/openai.service';
import { EvolutionService } from '../services/evolution.service';

const historyService = new HistoryService();
const openAIService = new OpenAIService();
const evolutionService = new EvolutionService();

120363422734758860@g.us
120363422734758860@g.us
120363422109805262@g.us

export const webhookController = async (req: Request, res: Response) => {
    try {
        const event = req.body;

        console.dir(event, { depth: null });
        console.log("\n---------------------\n");
        // We only care about MESSAGES_UPSERT
        if (event.type !== 'MESSAGES_UPSERT') {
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
        const contact = await historyService.createContact(remoteJid, pushName);

        // 2. Check Bot Status (Handoff)
        if (!contact.isBotActive) {
            return res.status(200).send('Bot inactive for this user');
        }

        // 3. Save User Message
        await historyService.saveMessage(contact.id, 'user', textContent);

        // 4. Retrieve Context
        const lastMessages = await historyService.getLastMessages(contact.id, 10);

        // 5. Generate AI Response
        const responseText = await openAIService.generateResponse(pushName, lastMessages, textContent);

        // 5.1 Check for Handoff Intention
        if (responseText.includes('[TRANSBORDO]')) {
            await historyService.setBotStatus(remoteJid, false);
            const handoffMessage = "Entendi. Estou transferindo seu atendimento para um de nossos especialistas humanos. Aguarde um momento.";
            await evolutionService.sendText(remoteJid, handoffMessage);
            await historyService.saveMessage(contact.id, 'assistant', handoffMessage);
            return res.status(200).json({ status: 'handoff_triggered' });
        }

        // 6. Send Response via Evolution
        await evolutionService.sendText(remoteJid, responseText);

        // 7. Save Assistant Message
        await historyService.saveMessage(contact.id, 'assistant', responseText);

        return res.status(200).json({ status: 'processed' });

    } catch (error: any) {
        console.error('Error processing webhook:', error);
        return res.status(500).json({ error: error.message });
    }
};
