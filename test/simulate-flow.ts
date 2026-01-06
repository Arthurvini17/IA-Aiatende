import { webhookController } from '../src/controllers/webhook.controller';
import { Request, Response } from 'express';

// Mock Express Request/Response
const mockRequest = (body: any): Request => ({
    body,
} as Request);

const mockResponse = (): Response => {
    const res: Partial<Response> = {};
    res.status = (code: number) => {
        console.log(`Response Status: ${code}`);
        return res as Response;
    };
    res.send = (body: any) => {
        console.log(`Response Body: ${body}`);
        return res as Response;
    };
    res.json = (body: any) => {
        console.log(`Response JSON: ${JSON.stringify(body)}`);
        return res as Response;
    };
    return res as Response;
};

// Simulation Data
const mockEvents = [
    {
        type: 'MESSAGES_UPSERT',
        data: {
            key: { remoteJid: '5511999999999@s.whatsapp.net', fromMe: false },
            pushName: 'TestUser',
            message: { conversation: 'Como configuro a API Key?' }
        }
    },
    {
        type: 'MESSAGES_UPSERT',
        data: {
            key: { remoteJid: '5511999999999@s.whatsapp.net', fromMe: false },
            pushName: 'TestUser',
            message: { conversation: 'Quero falar com um humano' }
        }
    }
];

// Run Simulation
async function runSimulation() {
    console.log('--- Starting Webhook Simulation ---');

    for (const event of mockEvents) {
        console.log(`\nProcessing message: "${event.data.message.conversation}"`);
        const req = mockRequest(event);
        const res = mockResponse();
        await webhookController(req, res);
    }
}

// Note: This requires the DB and Services to be mocked or actual connection. 
// Since we don't have the environment running, this is a conceptual test file.
console.log("Please run this script with 'ts-node test/simulate-flow.ts' after installing dependencies and setting up Prisma.");
