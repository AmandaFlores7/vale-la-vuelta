/** Preferencias de la calculadora, guardadas solo en el navegador. Nunca la ubicación exacta. */
import type { Opciones } from './calculo';

const CLAVE = 'vale-la-vuelta';

export const PREFERENCIAS = {
  combustible: 0,
  litros: 40,
  rendimiento: 12,
  marca: '',
  descuento: 0,
  tiempo: false,
  valorHora: 5000,
};
export type Preferencias = typeof PREFERENCIAS;

export const positivo = (n: unknown, porDefecto: number): number =>
  typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : porDefecto;

export function leerGuardado(): Record<string, unknown> {
  try {
    const g: unknown = JSON.parse(localStorage.getItem(CLAVE) ?? '{}');
    return g && typeof g === 'object' ? (g as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function leerPreferencias(g: Record<string, unknown>): Preferencias {
  const p = PREFERENCIAS;
  return {
    combustible: [0, 1, 2, 3].includes(g.combustible as number) ? (g.combustible as number) : p.combustible,
    litros: positivo(g.litros, p.litros),
    rendimiento: positivo(g.rendimiento, p.rendimiento),
    marca: typeof g.marca === 'string' ? g.marca : p.marca,
    descuento: positivo(g.descuento, p.descuento),
    tiempo: g.tiempo === true,
    valorHora: positivo(g.valorHora, p.valorHora),
  };
}

/** Actualiza solo las claves que se pasan; el resto se conserva. */
export function guardar(cambios: Record<string, unknown>): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ ...leerGuardado(), ...cambios }));
  } catch {
    /* sin almacenamiento disponible: no se recuerdan las preferencias */
  }
}

/** Lo que el cálculo necesita, con los campos vacíos o inválidos reemplazados. */
export function opcionesDe(p: Preferencias): Opciones {
  const pesos = positivo(p.descuento, 0);
  return {
    litros: positivo(p.litros, PREFERENCIAS.litros),
    rendimiento: positivo(p.rendimiento, PREFERENCIAS.rendimiento),
    valorHora: p.tiempo ? positivo(p.valorHora, 0) : 0,
    ...(p.marca && pesos ? { descuento: { marca: p.marca, pesos: Math.min(pesos, 500) } } : {}),
  };
}
