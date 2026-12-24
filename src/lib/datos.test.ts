import { describe, expect, it } from 'vitest';
import { buscarComuna, cercanas, cortes, decodificar, horasDesde, nivel, type DatosSitio } from './datos';

const datos: DatosSitio = {
  actualizado: '2026-12-23T12:00:00+00:00',
  comunas: [['13120', 'Ñuñoa', -33.456, -70.598], ['13123', 'Providencia', -33.43, -70.61]],
  e: [
    [-33.456, -70.598, 'Copec', 'Uno', 0, [1550, '2026-12-20', 0], 0, 0, 0],
    [-33.43, -70.61, 'Shell', 'Dos', 1, [1540, '2026-12-20', 1], 0, 0, 0],
    [-36.8, -73.05, 'Shell', 'Lejos', 1, [1500, '2026-12-20', 0], 0, 0, 0],
  ],
};
const { estaciones, comunas } = decodificar(datos);

describe('datos del sitio', () => {
  it('filtra por combustible y radio, y estima la distancia por calle', () => {
    const r = cercanas(estaciones, comunas[0]!, 0, 30);
    expect(r.map((e) => e.direccion)).toEqual(['Uno', 'Dos']);
    expect(r[0]).toMatchObject({ precio: 1550, km: 0, comuna: 'Ñuñoa', autoservicio: false });
    expect(r[1]!.km).toBeGreaterThan(3);
    expect(cercanas(estaciones, comunas[0]!, 1, 30)).toEqual([]);
  });

  it('busca comunas sin tildes', () => {
    expect(buscarComuna(comunas, 'nunoa')?.nombre).toBe('Ñuñoa');
    expect(buscarComuna(comunas, 'provi')).toBeUndefined();
    expect(buscarComuna(comunas, 'provi', true)?.nombre).toBe('Providencia');
    expect(buscarComuna(comunas, '  ', true)).toBeUndefined();
  });

  it('reparte precios en cinco niveles', () => {
    const limites = cortes([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(nivel(1, limites)).toBe(0);
    expect(nivel(10, limites)).toBe(4);
  });

  it('mide la antigüedad en horas', () => {
    expect(horasDesde(datos.actualizado, Date.parse('2026-12-24T13:00:00Z'))).toBe(25);
  });
});
