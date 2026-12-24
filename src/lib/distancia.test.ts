import { describe, expect, it } from 'vitest';
import { distanciaAproximada, FACTOR_CALLE, lineaRecta } from './distancia';
import { kilometros, peso } from './formato';

const santiago = { lat: -33.4372, lon: -70.6506 };
const valparaiso = { lat: -33.0472, lon: -71.6127 };

describe('distancia', () => {
  it('mide en línea recta', () => {
    expect(lineaRecta(santiago, santiago)).toBe(0);
    expect(lineaRecta(santiago, valparaiso)).toBeCloseTo(99.5, 0);
  });

  it('aplica el factor de calle a cada destino', async () => {
    const [d] = await distanciaAproximada.kilometros(santiago, [valparaiso]);
    expect(d).toBeCloseTo(lineaRecta(santiago, valparaiso) * FACTOR_CALLE);
  });
});

describe('formato', () => {
  it('pone punto de miles, también con cuatro cifras', () => {
    expect(peso(1620)).toBe('$1.620');
    expect(peso(64800.4)).toBe('$64.800');
    expect(peso(-1200)).toBe('−$1.200');
    expect(peso(-0.2)).toBe('$0');
  });

  it('usa coma decimal en los kilómetros', () => {
    expect(kilometros(2.345)).toBe('2,3 km');
  });
});
