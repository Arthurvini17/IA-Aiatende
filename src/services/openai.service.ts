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

    async validateMessageRelevance(message: string): Promise<boolean> {
        try {
            const completion = await this.openai.chat.completions.create({
                model: 'gpt-4o-mini', // Fast and cheap for validation
                messages: [
                    {
                        role: 'system',
                        content: `Você é um filtro de mensagens para um assistente virtual em um grupo de WhatsApp.
                        Analise a mensagem e determine se ela é direcionada ao assistente/empresa ou se é relevante para o contexto de atendimento.
                        Mensagens internas entre outros participantes, bom dia/boa tarde soltos sem contexto, ou conversas aleatórias devem ser ignoradas.
                        
                        Retorne APENAS um JSON no formato: { "relevant": boolean }`
                    },
                    { role: 'user', content: message }
                ],
                response_format: { type: "json_object" },
                temperature: 0.1,
            });

            const content = completion.choices[0]?.message?.content;
            if (!content) return false;

            const result = JSON.parse(content);
            return result.relevant === true;

        } catch (error) {
            console.error('Error validating message relevance:', error);
            // In case of error, maybe default to false to be safe, or true to not miss messages.
            // Defaulting to false to avoid spamming.
            return false;
        }
    }
}
