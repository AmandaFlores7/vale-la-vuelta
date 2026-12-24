/** La estimación semanal de ENAP, cargada a mano en datos/enap.json. Es una estimación, no un precio. */
export interface Enap {
  publicado: string;
  /** Jueves desde el que rige, "AAAA-MM-DD". */
  desde: string;
  fuente: string;
  '93'?: number;
  '95'?: number;
  '97'?: number;
  DI?: number;
}

export type Momento = 'antes' | 'vigente' | 'vencida';

const dias = (a: string, b: string) => (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5;

export function momento(enap: Enap, hoy: string): Momento {
  if (hoy < enap.desde) return 'antes';
  return dias(enap.desde, hoy) < 7 ? 'vigente' : 'vencida';
}

export function hoyEnChile(ahora: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(ahora);
}

export interface Consejo {
  accion: 'carga-hoy' | 'espera' | 'da-igual';
  /** Pesos en juego en la carga, siempre positivo. */
  monto: number;
}

export function consejo(variacion: number, litros: number): Consejo {
  const monto = Math.abs(variacion * litros);
  if (!(monto >= 1)) return { accion: 'da-igual', monto: 0 };
  return { accion: variacion > 0 ? 'carga-hoy' : 'espera', monto };
}
