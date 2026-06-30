import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

/** Carpeta temporal donde se guardan los audios mientras se procesan. */
export const TMP_DIR = path.resolve('tmp');

/**
 * Descarga un archivo desde una URL de Telegram y lo guarda en ./tmp.
 * Las notas de voz son pequeñas, así que las bajamos enteras a memoria.
 */
export async function downloadToTmp(url: string, fileId: string): Promise<string> {
  await mkdir(TMP_DIR, { recursive: true });
  const dest = path.join(TMP_DIR, `${fileId}.ogg`);

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`No se pudo descargar el audio (HTTP ${res.status})`);
  }

  const buffer = Buffer.from(await res.arrayBuffer());
  await writeFile(dest, buffer);
  return dest;
}
