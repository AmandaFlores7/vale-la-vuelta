/** Resúmenes por comuna y región. Funciones puras: toda cifra sale de los datos. */
import { MIN_PARA_CONCLUIR } from '../config';
import { kmQueCubre } from './calculo';
import { COMBUSTIBLES } from './datos';
import { kilometros, peso } from './formato';

export type Combustible = (typeof COMBUSTIBLES)[number];
export const ETIQUETA: Record<Combustible, string> = { '93': '93', '95': '95', '97': '97', DI: 'Diésel' };

export interface Fila {
  id: string;
  lat: number;
  lon: number;
  marca: string;
  dir: string;
  comuna: string;
  cc: string;
  region: string;
  rc: string;
  p: Partial<Record<Combustible, [number, string, number]>>;
}

export interface Resumen {
  n: number;
  mediana: number;
  /** 8 de cada 10 bencineras están entre p10 y p90. */
  p10: number;
  p90: number;
  min: number;
  max: number;
  concluye: boolean;
}

export type Resumenes = Partial<Record<Combustible, Resumen>>;

export function mediana(valores: readonly number[]): number {
  const o = [...valores].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m]! : (o[m - 1]! + o[m]!) / 2;
}

export function resumir(filas: readonly Fila[]): Resumenes {
  const salida: Resumenes = {};
  for (const c of COMBUSTIBLES) {
    const v = filas.flatMap((f) => (f.p[c] ? [f.p[c][0]] : [])).sort((a, b) => a - b);
    if (!v.length) continue;
    const en = (q: number) => v[Math.min(v.length - 1, Math.floor(v.length * q))]!;
    salida[c] = {
      n: v.length,
      mediana: Math.round(mediana(v)),
      p10: en(0.1),
      p90: en(0.9),
      min: v[0]!,
      max: v.at(-1)!,
      concluye: v.length >= MIN_PARA_CONCLUIR,
    };
  }
  return salida;
}

/** Estaciones con ese combustible, de la más barata a la más cara. */
export function porPrecio(filas: readonly Fila[], c: Combustible): Fila[] {
  return filas.filter((f) => f.p[c]).sort((a, b) => a.p[c]![0] - b.p[c]![0] || a.dir.localeCompare(b.dir, 'es'));
}

export function slug(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export interface Dia {
  fecha: string;
  /** Solo si ese día hubo datos: [mediana, cantidad]. */
  valores: Partial<Record<Combustible, [number, number]>>;
}

/** Serie diaria de un combustible. Los días sin dato o con pocas bencineras quedan fuera: no se rellenan. */
export function serie(dias: readonly Dia[], c: Combustible): { fecha: string; valor: number }[] {
  return dias.flatMap((d) => {
    const v = d.valores[c];
    return v && v[1] >= MIN_PARA_CONCLUIR ? [{ fecha: d.fecha, valor: v[0] }] : [];
  });
}

export function diferencia(a: number, b: number): string {
  if (a === b) return 'igual que';
  return `${peso(Math.abs(a - b))} ${a > b ? 'más' : 'menos'} que`;
}

interface DatosTexto {
  nombre: string;
  region: string;
  total: number;
  resumen: Resumenes;
  resumenRegion: Resumenes;
  vecinas: readonly { nombre: string; resumen: Resumenes }[];
}

/** Párrafos de la página de una comuna. Con menos de 5 bencineras no se concluye nada. */
export function textosComuna({ nombre, region, total, resumen, resumenRegion, vecinas }: DatosTexto): string[] {
  const c = COMBUSTIBLES.find((x) => resumen[x]);
  const r = c && resumen[c];
  const cuantas = `${nombre} tiene ${total} ${total === 1 ? 'bencinera' : 'bencineras'} con precios vigentes.`;
  if (!c || !r) return [cuantas];
  const combustible = c === 'DI' ? 'diésel' : `bencina ${c}`;
  if (!r.concluye) {
    return [
      cuantas,
      `Con menos de ${MIN_PARA_CONCLUIR} precios de ${combustible} no sacamos conclusiones sobre la comuna: abajo está cada precio informado.`,
    ];
  }
  const parrafos = [cuantas];
  const enRegion = resumenRegion[c];
  parrafos.push(
    `El precio típico (mediana) de la ${combustible} es ${peso(r.mediana)} por litro` +
      (enRegion ? `, ${diferencia(r.mediana, enRegion.mediana)} el típico de la región ${region} (${peso(enRegion.mediana)}).` : '.'),
  );
  if (r.max > r.min) {
    const km = kmQueCubre({ litros: 40, rendimiento: 12, precio: r.min, precioCercana: r.max });
    parrafos.push(
      `Entre la más barata y la más cara hay ${peso(r.max - r.min)} por litro: ${peso((r.max - r.min) * 40)} en una carga de 40 litros. ` +
        `Con un auto que rinde 12 km por litro, esa diferencia alcanza para un viaje de hasta ${kilometros(km)} de ida.`,
    );
  } else {
    parrafos.push(`Todas informan el mismo precio, así que aquí no hay motivo para elegir por precio.`);
  }
  const comparables = vecinas.filter((v) => v.resumen[c]?.concluye);
  if (comparables.length) {
    const barata = comparables.reduce((a, b) => (b.resumen[c]!.mediana < a.resumen[c]!.mediana ? b : a));
    const m = barata.resumen[c]!.mediana;
    parrafos.push(
      m < r.mediana
        ? `Entre las comunas vecinas con al menos ${MIN_PARA_CONCLUIR} bencineras, ${barata.nombre} tiene el precio típico más bajo: ${peso(m)}, ${diferencia(m, r.mediana)} en ${nombre}.`
        : `Ninguna comuna vecina con al menos ${MIN_PARA_CONCLUIR} bencineras tiene un precio típico más bajo que ${nombre}.`,
    );
  }
  return parrafos;
}
