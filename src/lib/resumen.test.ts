import { describe, expect, it } from 'vitest';
import { comparar, kmQueCubre } from './calculo';
import { mediana, porPrecio, resumir, serie, slug, textosComuna, type Fila } from './resumen';

const fila = (id: string, precio: number): Fila => ({
  id, lat: -33, lon: -70, marca: 'Copec', dir: id, comuna: 'Uno', cc: '1', region: 'R', rc: '13',
  p: { '93': [precio, '2026-12-20T08:00', 0] },
});
const filas = [1500, 1520, 1540, 1560, 1580].map((p, i) => fila(String(i), p));

describe('resúmenes', () => {
  it('calcula mediana y rango, y solo concluye con 5 o más', () => {
    expect(mediana([1, 2, 3, 10])).toBe(2.5);
    expect(resumir(filas)['93']).toMatchObject({ n: 5, mediana: 1540, min: 1500, max: 1580, concluye: true });
    expect(resumir(filas.slice(0, 4))['93']!.concluye).toBe(false);
    expect(resumir(filas).DI).toBeUndefined();
    expect(porPrecio([...filas].reverse(), '93')[0]!.id).toBe('0');
  });

  it('hace direcciones sin tildes ni símbolos', () => {
    expect(slug('O’Higgins')).toBe('o-higgins');
    expect(slug('Ñuñoa')).toBe('nunoa');
  });

  it('no rellena días y omite los de pocas bencineras', () => {
    const dias = [
      { fecha: '2026-12-20', valores: { '93': [1500, 8] as [number, number] } },
      { fecha: '2026-12-22', valores: { '93': [1510, 3] as [number, number] } },
      { fecha: '2026-12-23', valores: {} },
    ];
    expect(serie(dias, '93')).toEqual([{ fecha: '2026-12-20', valor: 1500 }]);
  });

  it('no concluye nada en una comuna con pocas bencineras', () => {
    const pocas = filas.slice(0, 2);
    const texto = textosComuna({
      nombre: 'Uno', region: 'R', total: 2, resumen: resumir(pocas), resumenRegion: resumir(filas), vecinas: [],
    }).join(' ');
    expect(texto).toContain('no sacamos conclusiones');
    expect(texto).not.toContain('típico (mediana)');
  });

  it('saca las cifras del texto de los datos', () => {
    const texto = textosComuna({
      nombre: 'Uno', region: 'R', total: 5, resumen: resumir(filas), resumenRegion: resumir(filas),
      vecinas: [{ nombre: 'Dos', resumen: resumir(filas.map((f) => fila(f.id, f.p['93']![0] - 10))) }],
    }).join(' ');
    expect(texto).toContain('$1.540');
    expect(texto).toContain('$80 por litro');
    expect(texto).toContain('Dos tiene el precio típico más bajo: $1.530');
  });

  it('el alcance del viaje es coherente con el cálculo principal', () => {
    const o = { litros: 40, rendimiento: 12, precio: 1500, precioCercana: 1580 };
    const km = kmQueCubre(o);
    const r = comparar(
      [{ marca: '', precio: 1580, km: 0 }, { marca: '', precio: 1500, km }],
      { litros: 40, rendimiento: 12 },
    )!;
    expect(r.todas[0]!.costo).toBeCloseTo(r.todas[1]!.costo);
  });
});
