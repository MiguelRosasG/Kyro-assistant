import { rm } from 'node:fs/promises';
import { Telegraf, Context } from 'telegraf';
import { message } from 'telegraf/filters';
import { config } from '../config/env';
import { downloadToTmp } from '../services/voice';
import { transcribeAudio } from '../services/transcription';
import { askKyro, resetHistory } from '../services/ollama';

/**
 * Pasa un texto por el cerebro (Ollama) y responde en Telegram.
 * Centraliza el "typing..." y el manejo de errores para texto y voz.
 */
async function replyWithKyro(ctx: Context, chatId: number, text: string): Promise<void> {
  try {
    await ctx.sendChatAction('typing');
    const answer = await askKyro(chatId, text);
    await ctx.reply(answer || '🤔 No se me ocurre nada que responder.');
  } catch (err) {
    console.error('[ollama] error:', err);
    await ctx.reply(`🧠❌ ${(err as Error).message}`);
  }
}

/**
 * Crea y configura la instancia de Kyro.
 * Handlers por fase:
 *  - Fase 1: texto  (hecho)
 *  - Fase 2: voz    (hecho)
 *  - Fase 3: Ollama (hecho)
 *  - Fase 4: domótica
 */
export function createBot(): Telegraf {
  const bot = new Telegraf(config.telegramToken);

  // Comando /start
  bot.start((ctx) =>
    ctx.reply(
      '👋 Hola, soy *Kyro*, tu asistente personal.\n' +
        'Escríbeme o mándame una nota de voz y te respondo. /help para más.',
      { parse_mode: 'Markdown' },
    ),
  );

  // Comando /help
  bot.help((ctx) =>
    ctx.reply(
      'Soy Kyro 🤖\n' +
        '• Escríbeme o mándame una nota de voz y te respondo con IA local.\n' +
        '• /reset → olvido nuestra conversación y empezamos de cero.',
    ),
  );

  // Comando /reset: borra la memoria de la conversación
  bot.command('reset', async (ctx) => {
    resetHistory(ctx.message.chat.id);
    await ctx.reply('🧹 Listo, he olvidado lo anterior. Empezamos de cero.');
  });

  // Handler de mensajes de texto (Fase 3): texto → Ollama → respuesta
  bot.on(message('text'), async (ctx) => {
    const text = ctx.message.text;
    const who = ctx.from.username ?? ctx.from.first_name ?? String(ctx.from.id);
    console.log(`[texto] ${who}: ${text}`);

    await replyWithKyro(ctx, ctx.message.chat.id, text);
  });

  // Handler de notas de voz (Fase 2): descarga → ffmpeg → Whisper local → texto
  bot.on(message('voice'), async (ctx) => {
    const who = ctx.from.username ?? ctx.from.first_name ?? String(ctx.from.id);
    const { file_id, duration } = ctx.message.voice;
    console.log(`[voz] ${who}: nota de voz de ${duration}s`);

    await ctx.reply('🎧 Escuchando tu nota de voz...');

    let oggPath: string | null = null;
    try {
      const link = await ctx.telegram.getFileLink(file_id);
      oggPath = await downloadToTmp(link.href, file_id);

      const text = await transcribeAudio(oggPath);
      if (!text) {
        await ctx.reply('🤔 No conseguí entender el audio. ¿Puedes repetirlo?');
        return;
      }

      // Muestro lo que entendí y luego respondo con el cerebro
      await ctx.reply(`🗣️ "${text}"`);
      await replyWithKyro(ctx, ctx.message.chat.id, text);
    } catch (err) {
      console.error('[voz] error procesando el audio:', err);
      await ctx.reply('❌ Ups, hubo un problema procesando el audio.');
    } finally {
      if (oggPath) await rm(oggPath, { force: true }).catch(() => {});
    }
  });

  // Captura de errores para que un fallo no tumbe el bot entero
  bot.catch((err, ctx) => {
    console.error(`[error] en update ${ctx.updateType}:`, err);
  });

  return bot;
}
