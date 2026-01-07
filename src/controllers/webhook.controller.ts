import { Request, Response } from 'express';
import { HistoryService } from '../services/history.service';
import { OpenAIService } from '../services/openai.service';
import { EvolutionService } from '../services/evolution.service';
import { messageQueue } from '../queues/message.queue';

const historyService = new HistoryService();
const openAIService = new OpenAIService();
const evolutionService = new EvolutionService();

// Stray lines removed

export const webhookController = async (req: Request, res: Response) => {
    try {
        const event = req.body;

        // console.dir(event, { depth: null }); // Too verbose, disabling
        console.log(`[Webhook] Event received. Checking type...`);
        console.dir(event, { depth: null });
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

        // Filter: Only allow GROUP messages
        if (!remoteJid.endsWith('@g.us')) {
            console.log(`[Webhook] Ignored private message from: ${remoteJid}. Bot is group-only.`);
            return res.status(200).send('Ignored: Private message (Bot is group-only)');
        }

        const pushName = messageData.pushName || 'Usuário';
        const textContent = messageData.message?.conversation || messageData.message?.extendedTextMessage?.text;

        if (!textContent) {
            return res.status(200).send('No text content found');
        }


        // 1. Add to Queue with Delay
        // Using composite ID: GroupID_MessageID to identify the group but keep uniqueness per message
        const jobId = `${remoteJid}_${key.id}`;
        console.log(`[Webhook] Adding event to queue with 5s delay. JobID: ${jobId}`);
        await messageQueue.add('processMessage', { event }, {
            delay: 5000,
            jobId: jobId, // Custom ID as requested
            removeOnComplete: true,
            removeOnFail: false
        });

        return res.status(200).json({ status: 'queued', message: 'Event added to processing queue with delay' });

    } catch (error: any) {
        console.error('Error processing webhook:', error);
        return res.status(500).json({ error: error.message });
    }
};
