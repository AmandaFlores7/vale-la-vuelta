/** Lee la estimación de ENAP y el historial por estación al construir. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Enap } from '../enap';
import type { Historial } from '../semana';
import { leer } from './leer';

export function enap(): Enap {
  const archivo = join(process.cwd(), process.env.ENAP_JSON || 'datos/enap.json');
  const e = JSON.parse(readFileSync(archivo, 'utf8')) as Enap;
  const fecha = /^\d{4}-\d{2}-\d{2}$/;
  if (!fecha.test(e.desde) || !fecha.test(e.publicado) || !e.fuente?.startsWith('https://')) {
    throw new Error(`${archivo}: faltan "publicado", "desde" o "fuente"`);
  }
  return e;
}

export const historialEstaciones = () => leer('historial/estaciones.json') as Historial;
