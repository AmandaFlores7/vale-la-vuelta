/** Formato compacto que el sitio descarga, y las consultas sobre él. */
import { FACTOR_CALLE, lineaRecta, type Punto } from './distancia';

export const COMBUSTIBLES = ['93', '95', '97', 'DI'] as const;
export const NOMBRE_COMBUSTIBLE = ['93', '95', '97', 'Diésel'] as const;

/** [precio, informado "AAAA-MM-DD", autoservicio 0|1] o 0 si no hay precio vigente. */
export type Precio = [number, string, number] | 0;
/** [código, nombre, lat, lon] */
export type ComunaCompacta = [string, string, number, number];
/** [lat, lon, marca, dirección, índice de comuna, 93, 95, 97, diésel] */
export type EstacionCompacta = [number, number, string, string, number, Precio, Precio, Precio, Precio];

export interface DatosSitio {
  actualizado: string;
  comunas: ComunaCompacta[];
  e: EstacionCompacta[];
}

export interface Comuna extends Punto {
  codigo: string;
  nombre: string;
}

export interface Estacion extends Punto {
  id: number;
  marca: string;
  direccion: string;
  comuna: string;
  precios: Precio[];
}

export function decodificar(datos: DatosSitio): { estaciones: Estacion[]; comunas: Comuna[] } {
  const comunas = datos.comunas.map(([codigo, nombre, lat, lon]) => ({ codigo, nombre, lat, lon }));
  const estaciones = datos.e.map(([lat, lon, marca, direccion, comuna, ...precios], id) => ({
    id,
    lat,
    lon,
    marca,
    direccion,
    comuna: comunas[comuna]?.nombre ?? '',
    precios,
  }));
  return { estaciones, comunas };
}

export interface Cercana extends Estacion {
  precio: number;
  informado: string;
  autoservicio: boolean;
  /** Kilómetros por calle estimados, solo ida. */
  km: number;
}

/** Estaciones con precio de ese combustible dentro del radio (en línea recta). */
export function cercanas(estaciones: readonly Estacion[], punto: Punto, combustible: number, radioKm: number): Cercana[] {
  const salida: Cercana[] = [];
  for (const e of estaciones) {
    const p = e.precios[combustible];
    if (!p) continue;
    const recta = lineaRecta(punto, e);
    if (recta > radioKm) continue;
    salida.push({ ...e, precio: p[0], informado: p[1], autoservicio: p[2] === 1, km: recta * FACTOR_CALLE });
  }
  return salida;
}

/** Marcas con presencia suficiente para ofrecer descuento. */
export function marcasFrecuentes(estaciones: readonly Estacion[]): string[] {
  const n = new Map<string, number>();
  for (const e of estaciones) n.set(e.marca, (n.get(e.marca) ?? 0) + 1);
  return [...n].filter(([m, c]) => c >= 50 && m !== 'Sin bandera').map(([m]) => m).sort();
}

export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** Coincidencia exacta; con `aproximada`, también por comienzo o contenido. */
export function buscarComuna(comunas: readonly Comuna[], texto: string, aproximada = false): Comuna | undefined {
  const q = normalizar(texto);
  if (!q) return undefined;
  const exacta = comunas.find((c) => normalizar(c.nombre) === q);
  if (exacta || !aproximada) return exacta;
  return (
    comunas.find((c) => normalizar(c.nombre).startsWith(q)) ?? comunas.find((c) => normalizar(c.nombre).includes(q))
  );
}

/** Cortes por quintiles para pintar precios. */
export function cortes(precios: readonly number[]): number[] {
  const orden = [...precios].sort((a, b) => a - b);
  return [0.2, 0.4, 0.6, 0.8].map((p) => orden[Math.floor(orden.length * p)] ?? Infinity);
}

export function nivel(precio: number, limites: readonly number[]): number {
  let i = 0;
  while (i < limites.length && precio > limites[i]!) i++;
  return i;
}

export function horasDesde(iso: string, ahora: number): number {
  return (ahora - Date.parse(iso)) / 36e5;
}
