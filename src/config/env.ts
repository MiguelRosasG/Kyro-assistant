import 'dotenv/config';

/**
 * Lee una variable de entorno obligatoria.
 * Si falta, corta el arranque con un mensaje claro en vez de fallar a medias.
 */
function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(
      `❌ Falta la variable de entorno ${name}. ` +
        `Copia ".env.example" a ".env" y rellénala.`,
    );
  }
  return value.trim();
}

/** Lee una variable opcional con valor por defecto. */
function optional(name: string, fallback: string): string {
  const value = process.env[name];
  return value && value.trim() !== '' ? value.trim() : fallback;
}

export const config = {
  // Fase 1
  telegramToken: required('TELEGRAM_TOKEN'),

  // Fase 2
  whisperModel: optional('WHISPER_MODEL', 'Xenova/whisper-base'),

  // Fase 3
  ollamaUrl: optional('OLLAMA_URL', 'http://127.0.0.1:11434'),
  ollamaModel: optional('OLLAMA_MODEL', 'qwen2.5:7b'),
  // Carpeta donde Ollama guarda los modelos (la usamos al arrancar Ollama)
  ollamaModelsDir: optional('OLLAMA_MODELS', 'D:\\OllamaModels'),

  // Fase 4 · Luz real (Tuya / Smart Life). Si están vacíos, la luz va "simulada".
  tuyaAccessId: optional('TUYA_ACCESS_ID', ''),
  tuyaAccessSecret: optional('TUYA_ACCESS_SECRET', ''),
  tuyaDeviceId: optional('TUYA_DEVICE_ID', ''),
  tuyaBaseUrl: optional('TUYA_BASE_URL', 'https://openapi.tuyaeu.com'),
  tuyaSwitchCode: optional('TUYA_SWITCH_CODE', 'switch_led'),
} as const;
