import { describe, expect, it } from 'vitest';
import { comparar, costo, precioConDescuento, veredicto, type Candidata } from './calculo';

describe('costo', () => {
  const base = { litros: 40, precio: 1500, kmIdaVuelta: 6, rendimiento: 12 };

  it('suma la carga y el combustible del viaje', () => {
    expect(costo(base)).toBe(40 * 1500 + 0.5 * 1500);
  });

  it('cuenta el tiempo solo si se le pone valor', () => {
    expect(costo({ ...base, valorHora: 6000 }) - costo(base)).toBeCloseTo((6 / 30) * 6000);
  });

  it.each([
    { litros: 0 },
    { precio: Number.NaN },
    { rendimiento: 0 },
    { kmIdaVuelta: -1 },
    { valorHora: -1 },
  ])('rechaza %o', (malo) => {
    expect(() => costo({ ...base, ...malo })).toThrow(RangeError);
  });
});

describe('veredicto', () => {
  it.each([
    [-300, 'quedate'],
    [0, 'quedate'],
    [0.99, 'quedate'],
    [1, 'casi-lo-mismo'],
    [499.99, 'casi-lo-mismo'],
    [500, 'desviate'],
  ] as const)('%d → %s', (ahorro, esperado) => {
    expect(veredicto(ahorro)).toBe(esperado);
  });
});

describe('comparar', () => {
  const cerca: Candidata = { marca: 'Copec', precio: 1600, km: 0.5 };
  const lejos: Candidata = { marca: 'Shell', precio: 1550, km: 4 };
  const opciones = { litros: 40, rendimiento: 12 };

  it('descuenta el viaje del ahorro', () => {
    const r = comparar([lejos, cerca], opciones)!;
    expect(r.cercana.estacion).toBe(cerca);
    expect(r.mejor.estacion).toBe(lejos);
    expect(r.mejor.ahorro).toBeCloseTo(costo({ ...opciones, precio: 1600, kmIdaVuelta: 1 }) -
      costo({ ...opciones, precio: 1550, kmIdaVuelta: 8 }));
    expect(r.veredicto).toBe('desviate');
  });

  it('dice quédate cuando el viaje se come la diferencia', () => {
    const r = comparar([cerca, { ...lejos, precio: 1590, km: 8 }], opciones)!;
    expect(r.mejor).toBe(r.cercana);
    expect(r.veredicto).toBe('quedate');
  });

  it('el descuento de marca cambia el resultado y el precio del viaje', () => {
    const descuento = { marca: 'Copec', pesos: 100 };
    expect(precioConDescuento(1600, 'Copec', descuento)).toBe(1500);
    expect(precioConDescuento(1600, 'Shell', descuento)).toBe(1600);
    const r = comparar([cerca, lejos], { ...opciones, descuento })!;
    expect(r.mejor.estacion).toBe(cerca);
    expect(r.mejor.costo).toBeCloseTo(40 * 1500 + (1 / 12) * 1500);
  });

  it('sin candidatas devuelve null', () => {
    expect(comparar([], opciones)).toBeNull();
  });
});
