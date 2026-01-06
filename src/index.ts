import { getSystemPrompt, createPromptWithContext } from './prompts';
import { CONFIG } from './config';

async function main() {
    console.log("--- System Prompt ---");
    const systemPrompt = getSystemPrompt();
    console.log(systemPrompt);
    console.log("\n---------------------\n");

    const sampleIntent = "DUVIDA_TECNICA";
    const sampleUser = "Maria";
    const sampleMessage = "Como configuro o webhook?";

    console.log("--- User Context Prompt ---");
    const contextPrompt = createPromptWithContext(sampleIntent, sampleUser, sampleMessage);
    console.log(contextPrompt);

    console.log("\n--- Integration Note ---");
    console.log(`When calling Antigravity API, use 'systemPrompt' as the system instruction.`);
    console.log(`Use 'contextPrompt' as the user message.`);
    console.log(`Session ID (Thread ID): ${CONFIG.WHATSAPP_GROUP_JID}`);
}

main().catch(console.error);
