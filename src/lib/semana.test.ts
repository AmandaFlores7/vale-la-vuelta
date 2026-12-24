import { describe, expect, it } from 'vitest';
import { consejo, hoyEnChile, momento, type Enap } from './enap';
import type { Fila } from './resumen';
import { agrupar, ajustes, cambios, cuando, juevesDe, medirGrupo, type Historial } from './semana';

const fila = (id: string, marca = 'Copec'): Fila => ({
  id, lat: -33, lon: -70, marca, dir: id, comuna: 'Uno', cc: '1', region: 'R', rc: '13',
  p: { '93': [1500, '2026-12-17T08:00', 0] },
});
const antes: [string, number, string] = ['2026-12-10T08:00', 1500, ''];

describe('semana', () => {
  it('encuentra el jueves de la ronda', () => {
    expect(juevesDe('2026-12-24')).toBe('2026-12-24');
    expect(juevesDe('2026-12-23')).toBe('2026-12-17');
    expect(cuando(8.5)).toBe('jue 08:30');
    expect(cuando(-2)).toBe('mié 22:00');
    expect(cuando(undefined)).toBe('aún no');
  });

  it('cuenta solo cambios de la ronda y a quienes tenían precio antes', () => {
    const h: Historial = {
      a: { '93': [antes, ['2026-12-17T06:00', 1510, '']] },
      b: { A93: [antes] },
      c: { '93': [['2026-12-18T06:00', 1510, '']] },
      d: { '93': [antes, ['2026-12-24T06:00', 1520, '']] },
    };
    const r = ajustes(['a', 'b', 'c', 'd'].map((id) => fila(id)), h, '93', '2026-12-17');
    expect(r.map((x) => x.horas)).toEqual([6, undefined, undefined]);
    expect(cambios(r)).toMatchObject({ total: 3, ajustadas: 1, suben: 1, bajan: 0, tipico: undefined });
  });

  it('dice cuándo llegó la mitad y ordena por eso', () => {
    const de = (marca: string, horas: (number | undefined)[]) =>
      horas.map((h) => ({ marca, cc: '1', comuna: 'Uno', ...(h === undefined ? {} : { horas: h }) }));
    expect(medirGrupo('x', de('x', [1, 2, undefined, undefined]))).toMatchObject({ mitad: 2, primera: 1 });
    expect(medirGrupo('x', de('x', [1, undefined, undefined]))).not.toHaveProperty('mitad');
    const orden = agrupar([...de('Lenta', [9, 9, 9, 9, 9]), ...de('Rápida', [1, 1, 1, 1, 1]), ...de('Chica', [0])], 'marca');
    expect(orden.map((g) => g.nombre)).toEqual(['Rápida', 'Lenta']);
  });
});

describe('enap', () => {
  const e: Enap = { publicado: '2026-12-23', desde: '2026-12-24', fuente: '', '93': 7.1 };

  it('sabe si la estimación todavía sirve', () => {
    expect(momento(e, '2026-12-23')).toBe('antes');
    expect(momento(e, '2026-12-24')).toBe('vigente');
    expect(momento(e, '2026-12-31')).toBe('vencida');
    expect(hoyEnChile(new Date('2026-12-24T02:00:00Z'))).toBe('2026-12-23');
  });

  it('aconseja según el signo y los litros', () => {
    expect(consejo(7.1, 40)).toEqual({ accion: 'carga-hoy', monto: 284 });
    expect(consejo(-32.9, 40)).toMatchObject({ accion: 'espera' });
    expect(consejo(0, 40).accion).toBe('da-igual');
    expect(consejo(5, Number.NaN).accion).toBe('da-igual');
  });
});
