import { PrismaClient, Contact, Message } from '@prisma/client';

const prisma = new PrismaClient();

export class HistoryService {
    async getContact(remoteJid: string): Promise<Contact | null> {
        return prisma.contact.findUnique({
            where: { remoteJid },
        });
    }

    async createContact(remoteJid: string, pushName: string): Promise<Contact> {
        console.log(`[HistoryService] Creating/Updating contact: ${remoteJid}`);
        try {
            return await prisma.contact.upsert({
                where: { remoteJid },
                update: { pushName },
                create: { remoteJid, pushName },
            });
        } catch (error) {
            console.error('[HistoryService] Error creating contact:', error);
            throw error;
        }
    }

    async saveMessage(contactId: string, role: 'user' | 'assistant' | 'system', content: string): Promise<Message> {
        console.log(`[HistoryService] Saving message for contact ${contactId}: ${role}`);
        try {
            return await prisma.message.create({
                data: {
                    contactId,
                    role,
                    content,
                },
            });
        } catch (error) {
            console.error('[HistoryService] Error saving message:', error);
            throw error;
        }
    }

    async getLastMessages(contactId: string, limit: number = 10): Promise<Message[]> {
        const messages = await prisma.message.findMany({
            where: { contactId },
            orderBy: { createdAt: 'desc' },
            take: limit,
        });
        return messages.reverse(); // Return in chronological order
    }

    async setBotStatus(remoteJid: string, active: boolean): Promise<Contact> {
        return prisma.contact.update({
            where: { remoteJid },
            data: { isBotActive: active }
        });
    }
}
