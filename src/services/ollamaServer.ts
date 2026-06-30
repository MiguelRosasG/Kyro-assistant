import { spawn } from 'node:child_process';
import path from 'node:path';
import { config } from '../config/env';

// Ruta estándar del ejecutable de Ollama en Windows (instalación por usuario).
const OLLAMA_EXE = path.join(
  process.env.LOCALAPPDATA ?? '',
  'Programs',
  'Ollama',
  'ollama.exe',
);

/** ¿Está Ollama respondiendo? */
async function isUp(): Promise<boolean> {
  try {
    const res = await fetch(`${config.ollamaUrl}/api/tags`, {
      signal: AbortSignal.timeout(2000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Se asegura de que Ollama esté en marcha (apuntando a la carpeta de modelos
 * correcta). Si ya está, no hace nada. Si no, lo arranca como proceso
 * independiente y espera a que responda.
 *
 * Así Ollama NO necesita arrancar con Windows: se levanta solo al iniciar Kyro.
 */
export async function ensureOllama(): Promise<void> {
  if (await isUp()) {
    console.log('🧠 Ollama ya estaba en marcha.');
    return;
  }

  console.log(`🧠 Arrancando Ollama (modelos en ${config.ollamaModelsDir})...`);
  const child = spawn(OLLAMA_EXE, ['serve'], {
    detached: true, // vida propia: sobrevive aunque se reinicie el watcher de tsx
    stdio: 'ignore',
    windowsHide: true,
    env: { ...process.env, OLLAMA_MODELS: config.ollamaModelsDir },
  });
  child.on('error', (err) => {
    console.error(`⚠️ No pude lanzar Ollama en "${OLLAMA_EXE}":`, err.message);
  });
  child.unref();

  // Esperar a que levante (máx ~25s; la 1ª vez tarda un poco más).
  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    if (await isUp()) {
      console.log('🧠 Ollama listo.');
      return;
    }
  }
  console.warn(
    '⚠️ Ollama no respondió tras arrancarlo. ¿Está instalado en la ruta esperada?',
  );
}
