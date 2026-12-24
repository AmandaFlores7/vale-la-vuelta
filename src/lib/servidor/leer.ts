/** Lee la carpeta de datos al construir el sitio. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ComunaCompacta, DatosSitio, EstacionCompacta, Precio } from '../datos';
import { COMBUSTIBLES } from '../datos';

interface Fila {
  lat: number;
  lon: number;
  marca: string;
  dir: string;
  comuna: string;
  cc: string;
  p: Partial<Record<(typeof COMBUSTIBLES)[number], [number, string, number]>>;
}

export function carpetaDatos(): string {
  return join(process.cwd(), process.env.DATOS_DIR || '.datos');
}

export function leer(archivo: string): unknown {
  const carpeta = carpetaDatos();
  try {
    return JSON.parse(readFileSync(join(carpeta, archivo), 'utf8'));
  } catch (causa) {
    throw new Error(`No se pudo leer ${carpeta}/${archivo}. Ver "Datos" en el README.`, { cause: causa });
  }
}

function mediana(valores: number[]): number {
  const orden = [...valores].sort((a, b) => a - b);
  return orden[Math.floor(orden.length / 2)] ?? 0;
}

export function datosSitio(): DatosSitio {
  const filas = leer('estaciones.json') as Fila[];
  const { actualizado } = leer('meta.json') as { actualizado: string };
  const porComuna = new Map<string, Fila[]>();
  for (const f of filas) porComuna.set(f.cc, [...(porComuna.get(f.cc) ?? []), f]);

  const comunas: ComunaCompacta[] = [...porComuna]
    // El punto de una comuna es el centro (mediana) de sus bencineras.
    .map(([cc, g]): ComunaCompacta => [cc, g[0]!.comuna, mediana(g.map((f) => f.lat)), mediana(g.map((f) => f.lon))])
    .sort((a, b) => a[1].localeCompare(b[1], 'es'));
  const indice = new Map(comunas.map((c, i) => [c[0], i]));

  const e = filas.map((f): EstacionCompacta => {
    const [p93, p95, p97, di] = COMBUSTIBLES.map((c): Precio => {
      const p = f.p[c];
      return p ? [p[0], p[1].slice(0, 10), p[2]] : 0;
    }) as [Precio, Precio, Precio, Precio];
    return [f.lat, f.lon, f.marca, f.dir, indice.get(f.cc)!, p93, p95, p97, di];
  });
  return { actualizado, comunas, e };
}
