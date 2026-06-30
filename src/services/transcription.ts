import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import ffmpegPath from 'ffmpeg-static';
import wavefile from 'wavefile';
import { pipeline } from '@huggingface/transformers';
import { config } from '../config/env';

// wavefile es CommonJS (export = wavefile): importamos por defecto y sacamos la clase.
const { WaveFile } = wavefile;

const execFileAsync = promisify(execFile);

// El modelo de Whisper es pesado: lo cargamos una sola vez y lo reutilizamos.
let transcriberPromise: Promise<any> | null = null;

function getTranscriber(): Promise<any> {
  if (!transcriberPromise) {
    console.log(
      `[whisper] cargando modelo "${config.whisperModel}" (la 1ª vez se descarga, puede tardar)...`,
    );
    transcriberPromise = pipeline('automatic-speech-recognition', config.whisperModel);
  }
  return transcriberPromise;
}

/** Convierte cualquier audio (p. ej. .ogg/Opus de Telegram) a WAV PCM 16kHz mono. */
async function toWav16k(inputPath: string): Promise<string> {
  if (!ffmpegPath) {
    throw new Error('No se encontró el binario de ffmpeg (ffmpeg-static).');
  }
  const outPath = inputPath.replace(/\.[^.]+$/, '') + '.wav';
  await execFileAsync(ffmpegPath, [
    '-y', // sobrescribir si existe
    '-i', inputPath,
    '-ar', '16000', // 16 kHz (lo que espera Whisper)
    '-ac', '1', // mono
    '-f', 'wav',
    outPath,
  ]);
  return outPath;
}

/** Lee un WAV y devuelve las muestras como Float32Array en el rango [-1, 1]. */
function readWavSamples(wavPath: string): Float32Array {
  const wav = new WaveFile(readFileSync(wavPath));
  wav.toBitDepth('32f');
  // wavefile tipa el retorno como Float64Array, pero al pasar Float32Array
  // como constructor devuelve realmente un Float32Array.
  const samples = wav.getSamples(false, Float32Array) as unknown as
    | Float32Array
    | Float32Array[];
  // Mono → typed array directo; multicanal → array de canales (tomamos el primero).
  return Array.isArray(samples) ? samples[0] : samples;
}

/**
 * Transcribe un archivo de audio a texto usando Whisper local.
 * Limpia el WAV intermedio al terminar.
 */
export async function transcribeAudio(inputPath: string): Promise<string> {
  const wavPath = await toWav16k(inputPath);
  try {
    const samples = readWavSamples(wavPath);
    const transcriber = await getTranscriber();
    const result = await transcriber(samples, {
      language: 'spanish',
      task: 'transcribe',
      chunk_length_s: 30,
      stride_length_s: 5,
    });
    const text: string = Array.isArray(result) ? result[0]?.text : result?.text;
    return (text ?? '').trim();
  } finally {
    await rm(wavPath, { force: true });
  }
}
