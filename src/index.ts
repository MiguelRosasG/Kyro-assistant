import { createBot } from './bot/bot';
import { ensureOllama } from './services/ollamaServer';

// Antes de arrancar el bot, nos aseguramos de que Ollama esté en marcha.
// (Así Ollama no necesita arrancar con Windows: se levanta al iniciar Kyro.)
await ensureOllama();

const bot = createBot();

bot.launch(() => {
  console.log('🤖 Kyro está en marcha. Esperando mensajes...');
});

// Apagado limpio (Ctrl+C / kill)
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
