import { Request, Response } from 'express';
import { HistoryService } from '../services/history.service';
import { OpenAIService } from '../services/openai.service';
import { EvolutionService } from '../services/evolution.service';
import { messageQueue } from '../queues/message.queue';
import { connection } from '../config/redis';

const historyService = new HistoryService()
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


        // 1. Batch & Debounce Logic
        const redisKey = `group_messages:${remoteJid}`;
        const messagePayload = JSON.stringify({
            pushName,
            text: textContent,
            timestamp: Date.now()
        });

        // Store message in Redis List
        await connection.rpush(redisKey, messagePayload);
        console.log(`[Webhook] Message buffered for group ${remoteJid}`);

        // Debounce: Remove existing job for this group if it exists
        const jobName = `group_process_${remoteJid}`;
        const existingJob = await messageQueue.getJob(jobName);
        if (existingJob) {
            console.log(`[Webhook] Debouncing: Removing existing job ${jobName}`);
            await existingJob.remove();
        }

        // Add new job with 15s delay
        console.log(`[Webhook] Schedule processing for group ${remoteJid} in 15s...`);
        await messageQueue.add('processGroup', {
            remoteJid,
            instance: event.instance
        }, {
            delay: 15000,
            jobId: jobName, // Fixed Job ID for the group to maintain singleton pending job
            removeOnComplete: true,
            removeOnFail: false
        });

        return res.status(200).json({ status: 'buffered', message: 'Message added to batch buffer with debounce' });

    } catch (error: any) {
        console.error('Error processing webhook:', error);
        return res.status(500).json({ error: error.message });
    }
};
