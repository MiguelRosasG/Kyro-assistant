import { config } from '../config/env';
import {
  ACTIONS_DOC,
  RESPONSE_SCHEMA,
  executeAction,
  type ActionName,
  type ActionArgs,
} from './actions';

/** Personalidad de Kyro + reglas de salida estructurada. */
const SYSTEM_PROMPT = `Eres Kyro, el asistente personal de Miguel. Hablas español, directo y conciso.

Respondes SIEMPRE en JSON con esta forma exacta:
{ "reply": "<lo que le dices al usuario>", "action": "<acción o 'ninguna'>", "args": { ... } }

- Si el usuario solo conversa o pregunta algo, usa action "ninguna" y pon tu respuesta en "reply".
- Si pide una de las acciones disponibles, elige la "action" correcta, rellena "args", y en "reply" confirma de forma breve y natural.
- No inventes acciones fuera de la lista. Si te piden algo imposible, usa "ninguna" y explícalo en "reply".

${ACTIONS_DOC}`;

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface OllamaChatResponse {
  message?: { role: string; content: string };
  error?: string;
}

// Memoria de conversación por chat (en RAM). Se pierde al reiniciar el bot.
const histories = new Map<number, ChatMessage[]>();
const MAX_TURNS = 10; // nº de pares user/assistant que recordamos

function getHistory(chatId: number): ChatMessage[] {
  let history = histories.get(chatId);
  if (!history) {
    history = [];
    histories.set(chatId, history);
  }
  return history;
}

/** Borra la memoria de un chat (útil para un futuro comando /reset). */
export function resetHistory(chatId: number): void {
  histories.delete(chatId);
}

/**
 * Envía el texto del usuario a Ollama (con el contexto del chat) y devuelve
 * la respuesta del modelo. Lanza un Error claro si Ollama no está disponible.
 */
export async function askKyro(chatId: number, userText: string): Promise<string> {
  const history = getHistory(chatId);
  history.push({ role: 'user', content: userText });

  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...history,
  ];

  let res: Response;
  try {
    res = await fetch(`${config.ollamaUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.ollamaModel,
        messages,
        stream: false,
        format: RESPONSE_SCHEMA, // fuerza salida JSON { reply, action, args }
      }),
    });
  } catch (err) {
    history.pop(); // no dejamos el turno a medias si falla la conexión
    throw new Error(
      `No puedo conectar con mi cerebro (Ollama) en ${config.ollamaUrl}. ` +
        `¿Está arrancado? Detalle: ${(err as Error).message}`,
    );
  }

  if (!res.ok) {
    history.pop();
    const detail = await res.text().catch(() => '');
    throw new Error(`Ollama respondió ${res.status}. ${detail}`);
  }

  const data = (await res.json()) as OllamaChatResponse;
  if (data.error) {
    history.pop();
    throw new Error(`Ollama: ${data.error}`);
  }

  const content = data.message?.content?.trim() ?? '';

  // El modelo responde en JSON: { reply, action, args }
  let parsed: { reply?: string; action?: ActionName; args?: ActionArgs };
  try {
    parsed = JSON.parse(content);
  } catch {
    // Si por lo que sea no vino JSON válido, tratamos el texto como charla.
    parsed = { reply: content, action: 'ninguna', args: {} };
  }

  const reply = (parsed.reply ?? '').trim();
  const action = (parsed.action ?? 'ninguna') as ActionName;
  const args = (parsed.args ?? {}) as ActionArgs;

  // Guardamos en el historial solo la parte conversacional.
  history.push({ role: 'assistant', content: reply || '(acción)' });
  const maxMessages = MAX_TURNS * 2;
  if (history.length > maxMessages) {
    history.splice(0, history.length - maxMessages);
  }

  // Si hay acción, la ejecutamos y añadimos su confirmación.
  let finalMsg = reply;
  if (action && action !== 'ninguna') {
    console.log(`[acción] ${action}`, args);
    let execMsg: string;
    try {
      execMsg = await executeAction(action, args);
    } catch (err) {
      execMsg = `⚠️ No pude ejecutar la acción "${action}": ${(err as Error).message}`;
    }
    finalMsg = finalMsg ? `${finalMsg}\n${execMsg}` : execMsg;
  }

  return finalMsg || '🤔 No supe qué responder.';
}
