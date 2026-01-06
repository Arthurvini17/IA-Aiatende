import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { webhookController } from './controllers/webhook.controller';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));

// Health Check
app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok', timestamp: new Date() });
});

// Webhook Endpoint
app.post('/webhook', webhookController);

const server = app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`   Evolution Middleware - ${process.env.COMPANY_NAME}`);
});

export default app;
