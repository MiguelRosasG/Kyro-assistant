import { TuyaContext } from '@tuya/tuya-connector-nodejs';
import { config } from '../config/env';

let ctx: TuyaContext | null = null;

/** ¿Están configuradas las credenciales de Tuya en el .env? */
export function tuyaConfigured(): boolean {
  return Boolean(
    config.tuyaAccessId && config.tuyaAccessSecret && config.tuyaDeviceId,
  );
}

function getCtx(): TuyaContext {
  if (!ctx) {
    ctx = new TuyaContext({
      baseUrl: config.tuyaBaseUrl,
      accessKey: config.tuyaAccessId,
      secretKey: config.tuyaAccessSecret,
    });
  }
  return ctx;
}

/**
 * Enciende o apaga la bombilla Tuya vía la API en la nube.
 * Lanza un Error con el motivo si Tuya responde con fallo.
 */
export async function setLight(on: boolean): Promise<void> {
  const res = await getCtx().request({
    method: 'POST',
    path: `/v1.0/devices/${config.tuyaDeviceId}/commands`,
    body: { commands: [{ code: config.tuyaSwitchCode, value: on }] },
  });

  if (!res.success) {
    throw new Error(
      `Tuya rechazó la orden: ${res.msg ?? 'desconocido'} (code ${res.code ?? '?'})`,
    );
  }
}
