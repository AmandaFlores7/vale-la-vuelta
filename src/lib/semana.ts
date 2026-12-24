/**
 * Quién informó primero un precio nuevo en la ronda semanal. Los precios cambian los jueves;
 * se usa la fecha y hora que declara cada bencinera, y no se atribuyen causas.
 */
import { MIN_PARA_CONCLUIR } from '../config';
import { mediana, type Combustible, type Fila } from './resumen';

/** {id de estación: {código: [informado, precio, visto][]}} */
export type Historial = Record<string, Record<string, [string, number, string][]>>;

export const HORA = 36e5;
/** Se cuentan los cambios informados desde el miércoles a las 18:00. */
const ADELANTO_H = 6;
const local = (t: string) => Date.parse(`${t}Z`);

/** Jueves igual o anterior a una fecha "AAAA-MM-DD". */
export function juevesDe(fecha: string): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 3) % 7));
  return d.toISOString().slice(0, 10);
}

export function restarSemana(jueves: string): string {
  return new Date(local(`${jueves}T12:00`) - 7 * 864e5).toISOString().slice(0, 10);
}

export interface Ajuste {
  marca: string;
  cc: string;
  comuna: string;
  /** Horas desde las 00:00 del jueves hasta el precio informado. Sin definir: no ha informado cambio. */
  horas?: number;
  variacion?: number;
}

/** Una entrada por estación que ya tenía precio antes de la ronda. */
export function ajustes(filas: readonly Fila[], historial: Historial, c: Combustible, jueves: string): Ajuste[] {
  const cero = local(`${jueves}T00:00`);
  const desde = cero - ADELANTO_H * HORA;
  const hasta = desde + 7 * 24 * HORA;
  return filas.flatMap((f) => {
    if (!f.p[c]) return [];
    const serie = historial[f.id]?.[c] ?? historial[f.id]?.[`A${c}`];
    const antes = serie?.filter(([t]) => local(t) < desde).at(-1);
    if (!serie || !antes) return [];
    const cambio = serie.find(([t, precio]) => local(t) >= desde && local(t) < hasta && precio !== antes[1]);
    return [
      {
        marca: f.marca,
        cc: f.cc,
        comuna: f.comuna,
        ...(cambio ? { horas: (local(cambio[0]) - cero) / HORA, variacion: cambio[1] - antes[1] } : {}),
      },
    ];
  });
}

export interface Grupo {
  nombre: string;
  n: number;
  ajustadas: number;
  /** Horas hasta que informó el primero, la mitad y 9 de cada 10 del grupo. */
  primera?: number;
  mitad?: number;
  casiTodas?: number;
}

export function medirGrupo(nombre: string, lista: readonly Ajuste[]): Grupo {
  const horas = lista.flatMap((a) => (a.horas === undefined ? [] : [a.horas])).sort((a, b) => a - b);
  const en = (parte: number) => horas[Math.ceil(lista.length * parte) - 1];
  const primera = horas[0];
  const mitad = en(0.5);
  const casiTodas = en(0.9);
  return {
    nombre,
    n: lista.length,
    ajustadas: horas.length,
    ...(primera === undefined ? {} : { primera }),
    ...(mitad === undefined ? {} : { mitad }),
    ...(casiTodas === undefined ? {} : { casiTodas }),
  };
}

/** Grupos con al menos `minimo` estaciones, ordenados por quién llegó antes a la mitad. */
export function agrupar(lista: readonly Ajuste[], clave: 'marca' | 'comuna', minimo = MIN_PARA_CONCLUIR): Grupo[] {
  const grupos = new Map<string, Ajuste[]>();
  for (const a of lista) {
    const k = clave === 'marca' ? a.marca : a.cc;
    grupos.set(k, [...(grupos.get(k) ?? []), a]);
  }
  return [...grupos.values()]
    .filter((g) => g.length >= minimo)
    .map((g) => medirGrupo(clave === 'marca' ? g[0]!.marca : g[0]!.comuna, g))
    .sort(
      (a, b) =>
        (a.mitad ?? Infinity) - (b.mitad ?? Infinity) ||
        b.ajustadas / b.n - a.ajustadas / a.n ||
        a.nombre.localeCompare(b.nombre, 'es'),
    );
}

export function cambios(lista: readonly Ajuste[]) {
  const v = lista.flatMap((a) => (a.variacion === undefined ? [] : [a.variacion]));
  return {
    total: lista.length,
    ajustadas: v.length,
    suben: v.filter((x) => x > 0).length,
    bajan: v.filter((x) => x < 0).length,
    tipico: v.length >= MIN_PARA_CONCLUIR ? Math.round(mediana(v)) : undefined,
  };
}

/** "jue 08:00", a partir de las horas desde las 00:00 del jueves. */
export function cuando(horas: number | undefined): string {
  if (horas === undefined) return 'aún no';
  const d = new Date(Date.UTC(2026, 0, 1) + horas * HORA); // el 1 de enero de 2026 fue jueves
  const dia = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][d.getUTCDay()]!;
  return `${dia} ${d.toISOString().slice(11, 16)}`;
}
