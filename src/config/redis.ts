import { Redis, RedisOptions } from 'ioredis';
import dotenv from 'dotenv';

dotenv.config();

export const redisConfig: RedisOptions = {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    maxRetriesPerRequest: null,
    family: 4, // Force IPv4
    retryStrategy: (times) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
    }
};

export const connection = new Redis(redisConfig);
connection.on('error', (err: any) => {
    console.error('[Redis] Connection Error:', err.message);
});
connection.on('connect', () => {
    console.log('[Redis] Connected successfully');
});
