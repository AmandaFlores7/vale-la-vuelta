/** Arma, una sola vez por construcción, lo que usan las páginas de comunas y regiones. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import vecindad from '../../data/vecinas.json';
import { mediana, resumir, slug, type Dia, type Fila, type Resumenes } from '../resumen';
import { carpetaDatos, leer } from './leer';

export interface Comuna {
  codigo: string;
  nombre: string;
  slug: string;
  region: Region;
  filas: Fila[];
  resumen: Resumenes;
  historial: Dia[];
  vecinas: Comuna[];
}

export interface Region {
  codigo: string;
  nombre: string;
  slug: string;
  lat: number;
  comunas: Comuna[];
  resumen: Resumenes;
}

interface Linea {
  fecha: string;
  comuna: Record<string, Dia['valores']>;
}

function historial(): Linea[] {
  const carpeta = join(carpetaDatos(), 'historial');
  let archivos: string[];
  try {
    archivos = readdirSync(carpeta).filter((a) => /^diario-\d{4}\.jsonl$/.test(a)).sort();
  } catch {
    return [];
  }
  return archivos.flatMap((a) =>
    readFileSync(join(carpeta, a), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Linea),
  );
}

function agrupar(filas: Fila[], clave: (f: Fila) => string): Map<string, Fila[]> {
  const grupos = new Map<string, Fila[]>();
  for (const f of filas) {
    const g = grupos.get(clave(f));
    if (g) g.push(f);
    else grupos.set(clave(f), [f]);
  }
  return grupos;
}

function armar() {
  const filas = leer('estaciones.json') as Fila[];
  const { actualizado } = leer('meta.json') as { actualizado: string };
  const dias = historial();

  const regiones: Region[] = [...agrupar(filas, (f) => f.rc)]
    .map(([codigo, g]) => ({
      codigo,
      nombre: g[0]!.region,
      slug: slug(g[0]!.region),
      lat: mediana(g.map((f) => f.lat)),
      comunas: [] as Comuna[],
      resumen: resumir(g),
    }))
    .sort((a, b) => b.lat - a.lat);
  const porRegion = new Map(regiones.map((r) => [r.codigo, r]));

  const comunas: Comuna[] = [...agrupar(filas, (f) => f.cc)]
    .map(([codigo, g]) => ({
      codigo,
      nombre: g[0]!.comuna,
      slug: slug(g[0]!.comuna),
      region: porRegion.get(g[0]!.rc)!,
      filas: g,
      resumen: resumir(g),
      historial: dias.flatMap((d) => (d.comuna[codigo] ? [{ fecha: d.fecha, valores: d.comuna[codigo] }] : [])),
      vecinas: [] as Comuna[],
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  if (new Set(comunas.map((c) => c.slug)).size !== comunas.length) throw new Error('Hay dos comunas con la misma dirección');
  const porCodigo = new Map(comunas.map((c) => [c.codigo, c]));
  for (const c of comunas) {
    c.region.comunas.push(c);
    c.vecinas = ((vecindad as Record<string, string[]>)[c.codigo] ?? []).flatMap((v) => porCodigo.get(v) ?? []);
  }
  return { actualizado, comunas, regiones };
}

let cache: ReturnType<typeof armar> | undefined;
export const sitio = () => (cache ??= armar());
