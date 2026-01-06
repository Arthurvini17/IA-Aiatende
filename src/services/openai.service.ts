import OpenAI from 'openai';
import dotenv from 'dotenv';
import { CONFIG } from '../config';
import { getSystemPrompt } from '../prompts';
import { Message } from '@prisma/client';

import { KnowledgeService } from './knowledge.service';

dotenv.config();

export class OpenAIService {
    private openai: OpenAI;
    private knowledgeService: KnowledgeService;

    constructor() {
        this.openai = new OpenAI({
            apiKey: process.env.OPENAI_API_KEY,
        });
        this.knowledgeService = new KnowledgeService();
    }

    async generateResponse(userName: string, contextMessages: Message[], newMessage: string): Promise<string> {
        let systemPrompt = getSystemPrompt();

        // Optional: RAG Injection
        const knowledge = await this.knowledgeService.search(newMessage);
        if (knowledge) systemPrompt += `\n\nCONTEXTO ADICIONAL:\n${knowledge}`;

        // Convert Prisma history to OpenAI format
        const history = contextMessages.map(msg => ({
            role: msg.role as 'user' | 'assistant' | 'system',
            content: msg.content,
        }));

        // Add current user message
        history.push({ role: 'user', content: `Usuário: ${userName}\nMensagem: ${newMessage}` });

        const completion = await this.openai.chat.completions.create({
            model: 'gpt-4o', // Or gpt-3.5-turbo
            messages: [
                { role: 'system', content: systemPrompt },
                ...history
            ],
            temperature: 0.7,
        });

        return completion.choices[0]?.message?.content || "Desculpe, não consegui processar sua mensagem.";
    }
}
