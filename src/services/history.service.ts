import { PrismaClient, Contact, Message } from '@prisma/client';

const prisma = new PrismaClient();

export class HistoryService {
    async getContact(remoteJid: string): Promise<Contact | null> {
        return prisma.contact.findUnique({
            where: { remoteJid },
        });
    }

    async createContact(remoteJid: string, pushName: string): Promise<Contact> {
        return prisma.contact.upsert({
            where: { remoteJid },
            update: { pushName },
            create: { remoteJid, pushName },
        });
    }

    async saveMessage(contactId: string, role: 'user' | 'assistant' | 'system', content: string): Promise<Message> {
        return prisma.message.create({
            data: {
                contactId,
                role,
                content,
            },
        });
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
