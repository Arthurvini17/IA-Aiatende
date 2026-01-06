import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

export class EvolutionService {
    private apiUrl: string;
    private apiKey: string;
    private instanceName: string;

    constructor() {
        this.apiUrl = process.env.EVOLUTION_API_URL || '';
        this.apiKey = process.env.EVOLUTION_API_KEY || '';
        this.instanceName = 'default'; // In a multi-tenant setup, this would be dynamic
    }

    async sendText(remoteJid: string, text: string): Promise<void> {
        const url = `${this.apiUrl}/message/sendText/${this.instanceName}`;
        const headers = {
            'apikey': this.apiKey,
            'Content-Type': 'application/json',
        };
        const data = {
            number: remoteJid,
            text: text,
        };

        try {
            await axios.post(url, data, { headers });
        } catch (error: any) {
            console.error(`Error sending message to ${remoteJid}:`, error.message);
            throw error;
        }
    }
}
