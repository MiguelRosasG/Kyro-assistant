import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { tuyaConfigured, setLight } from './tuya';

const execFileAsync = promisify(execFile);

// Script de control de volumen (Core Audio API de Windows).
const VOLUME_SCRIPT = fileURLToPath(new URL('../../scripts/volume.ps1', import.meta.url));

// ===== Estado de la luz (SIMULADO por ahora) =====
// Cuando conectes una bombilla real (Tapo/Hue/Home Assistant), solo hay que
// cambiar el ejecutor del case 'luz' por la llamada HTTP a tu dispositivo.
const lightState = new Map<string, 'on' | 'off'>();

// ===== Lista blanca: apps/webs que Kyro PUEDE abrir =====
// Por seguridad, Kyro solo puede abrir lo que esté aquí. Añade lo que quieras.
// `search` (opcional) permite buscar DENTRO del sitio sin salir de la lista blanca.
interface OpenTarget {
  url: string;
  search?: (q: string) => string;
}
const OPEN_TARGETS: Record<string, OpenTarget> = {
  navegador: { url: 'https://www.google.com', search: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
  google: { url: 'https://www.google.com', search: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
  youtube: { url: 'https://www.youtube.com', search: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}` },
  gmail: { url: 'https://mail.google.com' },
  whatsapp: { url: 'https://web.whatsapp.com' },
  spotify: { url: 'spotify:', search: (q) => `https://open.spotify.com/search/${encodeURIComponent(q)}` },
};

export type ActionName =
  | 'ninguna'
  | 'luz'
  | 'volumen'
  | 'energia'
  | 'bloquear'
  | 'abrir';

export interface ActionArgs {
  lugar?: string;
  estado?: string;
  operacion?: string;
  objetivo?: string;
  nivel?: number;
  busqueda?: string;
}

/** Texto que se inyecta en el system prompt para que el modelo sepa qué puede hacer. */
export const ACTIONS_DOC = `
Acciones disponibles (campo "action") y sus "args":
- "luz": enciende/apaga una luz. args: { "lugar": "<sitio, ej: cuarto>", "estado": "on" | "off" }
- "volumen": volumen del PC. args: { "operacion": "subir" | "bajar" | "fijar" | "silenciar" | "activar", "nivel": <número 0-100, opcional> }. Para un valor exacto usa "fijar" con "nivel" (ej: "ponlo al 50%" -> operacion "fijar", nivel 50). "subir"/"bajar" cambian de forma relativa (si dicen cuánto, ponlo en "nivel").
- "energia": energía del PC. args: { "operacion": "apagar" | "reiniciar" | "suspender" | "cancelar" }
- "bloquear": bloquea la sesión de Windows. args: {}
- "abrir": abre una app o web permitida. args: { "objetivo": "<ej: spotify, youtube, navegador>", "busqueda": "<opcional: qué buscar dentro, ej: un canal, tema o canción>" }. Ej: "pon gatos en youtube" -> objetivo "youtube", busqueda "gatos".
- "ninguna": solo conversación, sin acción. args: {}
Si el usuario dice "cancela"/"para" tras un apagado, usa energia/cancelar.
`.trim();

/** JSON Schema para forzar la salida estructurada de Ollama. */
export const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string' },
    action: {
      type: 'string',
      enum: ['ninguna', 'luz', 'volumen', 'energia', 'bloquear', 'abrir'],
    },
    args: {
      type: 'object',
      properties: {
        lugar: { type: 'string' },
        estado: { type: 'string' },
        operacion: { type: 'string' },
        objetivo: { type: 'string' },
        nivel: { type: 'number' },
        busqueda: { type: 'string' },
      },
    },
  },
  required: ['reply', 'action', 'args'],
};

/** Ejecuta un binario del sistema sin abrir ventana. */
async function run(file: string, args: string[]): Promise<void> {
  await execFileAsync(file, args, { windowsHide: true });
}

/** Igual que run pero devuelve la salida (stdout) del comando. */
async function runOut(file: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync(file, args, { windowsHide: true });
  return stdout.trim();
}

/**
 * Ejecuta una acción y devuelve un texto de confirmación para el usuario.
 * Nunca ejecuta comandos arbitrarios: solo el conjunto fijo definido aquí.
 */
export async function executeAction(action: ActionName, args: ActionArgs): Promise<string> {
  switch (action) {
    case 'luz': {
      const lugar = (args.lugar ?? 'cuarto').toLowerCase();
      const estado = args.estado === 'off' ? 'off' : 'on';
      const on = estado === 'on';

      // Si Tuya está configurado, controlamos la bombilla real.
      if (tuyaConfigured()) {
        try {
          await setLight(on);
          return on ? `💡 Luz de ${lugar} encendida.` : `🌙 Luz de ${lugar} apagada.`;
        } catch (err) {
          return `⚠️ No pude controlar la luz: ${(err as Error).message}`;
        }
      }

      // Modo simulado (mientras no haya credenciales de Tuya en el .env).
      lightState.set(lugar, estado);
      return on
        ? `💡 Luz de ${lugar} encendida. _(simulado: configura Tuya en .env)_`
        : `🌙 Luz de ${lugar} apagada. _(simulado: configura Tuya en .env)_`;
    }

    case 'volumen': {
      const op = args.operacion ?? 'subir';
      let psOp = 'up';
      let value = args.nivel ?? 10;
      if (op === 'silenciar') psOp = 'mute';
      else if (op === 'activar') psOp = 'unmute';
      else if (op === 'fijar') { psOp = 'set'; value = args.nivel ?? 50; }
      else if (op === 'bajar') { psOp = 'down'; value = args.nivel ?? 10; }
      else { psOp = 'up'; value = args.nivel ?? 10; }

      const out = await runOut('powershell', [
        '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', VOLUME_SCRIPT,
        '-Op', psOp, '-Value', String(Math.round(value)),
      ]);
      const icon = psOp === 'mute' ? '🔇' : psOp === 'down' ? '🔉' : '🔊';
      return `${icon} ${out}`;
    }

    case 'energia': {
      const op = args.operacion;
      if (op === 'cancelar') {
        try {
          await run('shutdown', ['/a']);
          return '✋ Apagado/reinicio cancelado.';
        } catch {
          return 'No había ningún apagado pendiente que cancelar.';
        }
      }
      if (op === 'reiniciar') {
        await run('shutdown', ['/r', '/t', '20']);
        return '🔄 Reiniciaré en 20s. Di "cancela" para abortar.';
      }
      if (op === 'suspender') {
        await run('rundll32.exe', ['powrprof.dll,SetSuspendState', '0,1,0']);
        return '😴 Suspendiendo el equipo...';
      }
      await run('shutdown', ['/s', '/t', '20']);
      return '⏻ Apagaré en 20s. Di "cancela" para abortar.';
    }

    case 'bloquear': {
      await run('rundll32.exe', ['user32.dll,LockWorkStation']);
      return '🔒 Sesión bloqueada.';
    }

    case 'abrir': {
      const objetivo = (args.objetivo ?? '').toLowerCase().trim();
      const t = OPEN_TARGETS[objetivo];
      if (!t) {
        const permitidos = Object.keys(OPEN_TARGETS).join(', ');
        return `🚫 "${objetivo}" no está permitido. Solo puedo abrir: ${permitidos}.`;
      }
      const query = (args.busqueda ?? '').trim();
      const url = query && t.search ? t.search(query) : t.url;
      await run('cmd', ['/c', 'start', '', url]);
      return query ? `🚀 Abriendo ${objetivo}: "${query}".` : `🚀 Abriendo ${objetivo}.`;
    }

    default:
      return '';
  }
}
