/**
 * Carga en ruta. Primera versión: un corredor alrededor de la línea recta entre origen y destino.
 * No conoce calles, así que todo lo que sale de aquí es una estimación.
 */
import { comparar, veredicto, type Comparacion, type Opciones } from './calculo';
import type { Cercana, Estacion } from './datos';
import { FACTOR_CALLE, lineaRecta, type Punto } from './distancia';

/** Anchos del corredor, a cada lado de la línea. */
export const ANCHOS_KM = [2, 5, 15] as const;
/** "De paso": las que agregan a lo más estos km sobre la que menos te desvía. */
export const DE_PASO_KM = 2;
/** Con origen y destino más cerca que esto no hay ruta que revisar. */
export const TRAMO_MINIMO_KM = 1;

const KM_POR_GRADO = (6371 * Math.PI) / 180;

/** Distancia de un punto al tramo a–b, y en qué fracción del tramo queda (0 = en a, 1 = en b). */
export function distanciaAlTramo(p: Punto, a: Punto, b: Punto): { km: number; avance: number } {
  // Proyección plana centrada en el punto: buena a las distancias de un corredor.
  const escala = Math.cos((p.lat * Math.PI) / 180);
  const ax = (a.lon - p.lon) * escala * KM_POR_GRADO;
  const ay = (a.lat - p.lat) * KM_POR_GRADO;
  const dx = (b.lon - a.lon) * escala * KM_POR_GRADO;
  const dy = (b.lat - a.lat) * KM_POR_GRADO;
  const largo = dx * dx + dy * dy;
  const avance = largo === 0 ? 0 : Math.min(1, Math.max(0, -(ax * dx + ay * dy) / largo));
  return { km: Math.hypot(ax + avance * dx, ay + avance * dy), avance };
}

/**
 * `km` es la ida desde la línea hasta la bencinera (por calle, estimada), de modo que el desvío es
 * `km × 2`: salir y volver. Así sirve la misma función de costo que en el inicio.
 */
export interface EnRuta extends Cercana {
  /** Km por calle estimados desde el origen hasta la altura de la bencinera. */
  alKm: number;
}

export function enElCorredor(
  estaciones: readonly Estacion[],
  origen: Punto,
  destino: Punto,
  combustible: number,
  anchoKm: number,
): EnRuta[] {
  const largo = lineaRecta(origen, destino) * FACTOR_CALLE;
  const salida: EnRuta[] = [];
  for (const e of estaciones) {
    const p = e.precios[combustible];
    if (!p) continue;
    const { km, avance } = distanciaAlTramo(e, origen, destino);
    if (km > anchoKm) continue;
    salida.push({ ...e, precio: p[0], informado: p[1], autoservicio: p[2] === 1, km: km * FACTOR_CALLE, alKm: avance * largo });
  }
  return salida;
}

/**
 * Como `comparar`, pero la referencia (`cercana`) es la más barata entre las que quedan de paso:
 * el ahorro es lo que se gana por desviarse en vez de cargar sin salirse del camino.
 */
export function compararRuta(candidatas: readonly EnRuta[], opciones: Opciones): Comparacion<EnRuta> | null {
  const base = comparar(candidatas, opciones);
  if (!base) return null;
  const minimo = base.cercana.estacion.km;
  // `todas` viene ordenada por costo, así que la primera de paso es la de menor costo.
  const referencia = base.todas.find((e) => (e.estacion.km - minimo) * 2 <= DE_PASO_KM)!;
  for (const e of base.todas) e.ahorro = referencia.costo - e.costo;
  return { ...base, cercana: referencia, veredicto: veredicto(base.mejor.ahorro) };
}
