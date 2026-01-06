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
        // Remove trailing slash if present
        // Remove trailing slash if present
        if (this.apiUrl.endsWith('/')) {
            this.apiUrl = this.apiUrl.slice(0, -1);
        }
        this.instanceName = 'default'; // Initializing to satisfy TS, though strictly we use the one from the event
    }

    async sendText(remoteJid: string, text: string, instanceName?: string): Promise<void> {
        // Use provided instance name or fallback to default
        const instance = instanceName || this.instanceName;
        const url = `${this.apiUrl}/message/sendText/${instance}`;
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
