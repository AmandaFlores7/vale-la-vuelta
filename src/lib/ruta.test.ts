import { describe, expect, it } from 'vitest';
import type { Estacion } from './datos';
import { compararRuta, distanciaAlTramo, enElCorredor } from './ruta';

const origen = { lat: -33, lon: -71 };
const destino = { lat: -34, lon: -71 };
// A esta latitud, 0,01° de longitud son unos 0,93 km.
const estacion = (id: number, lat: number, lon: number, precio: number): Estacion => ({
  id,
  lat,
  lon,
  marca: 'X',
  direccion: '',
  comuna: '',
  precios: [[precio, '2026-12-23', 0], 0, 0, 0],
});
const opciones = { litros: 40, rendimiento: 12 };

describe('distanciaAlTramo', () => {
  it('mide en perpendicular e indica el avance', () => {
    const r = distanciaAlTramo({ lat: -33.5, lon: -70.9 }, origen, destino);
    expect(r.km).toBeCloseTo(9.27, 1);
    expect(r.avance).toBeCloseTo(0.5, 3);
  });

  it('fuera de los extremos mide hasta el extremo', () => {
    const r = distanciaAlTramo({ lat: -32.9, lon: -71 }, origen, destino);
    expect(r.km).toBeCloseTo(11.12, 1);
    expect(r.avance).toBe(0);
  });

  it('un tramo de largo cero es un punto', () => {
    expect(distanciaAlTramo(destino, origen, origen).km).toBeCloseTo(111.2, 0);
  });
});

describe('en ruta', () => {
  const estaciones = [
    estacion(0, -33.2, -71, 1500), // sobre la línea
    estacion(1, -33.5, -71.005, 1480), // de paso y más barata
    estacion(2, -33.6, -70.95, 1300), // a unos 4,6 km, mucho más barata
    estacion(3, -33.7, -70.7, 1000), // a unos 28 km: fuera
  ];

  it('deja fuera lo que no está en el corredor', () => {
    expect(enElCorredor(estaciones, origen, destino, 0, 5).map((e) => e.id)).toEqual([0, 1, 2]);
  });

  it('el desvío cuenta salir del camino y volver, también a mitad de un viaje largo', () => {
    const [e] = enElCorredor([estaciones[2]!], origen, destino, 0, 5);
    expect(e!.km * 2).toBeCloseTo(4.66 * 1.3 * 2, 0);
    expect(e!.alKm).toBeGreaterThan(80);
  });

  it('compara contra la más barata de las que quedan de paso', () => {
    const r = compararRuta(enElCorredor(estaciones, origen, destino, 0, 5), opciones)!;
    expect(r.cercana.estacion.id).toBe(1);
    expect(r.mejor.estacion.id).toBe(2);
    expect(r.mejor.ahorro).toBeCloseTo(r.cercana.costo - r.mejor.costo);
    expect(r.veredicto).toBe('desviate');
  });

  it('si lo más barato ya queda de paso, no hay que desviarse', () => {
    const r = compararRuta(enElCorredor(estaciones.slice(0, 2), origen, destino, 0, 5), opciones)!;
    expect(r.veredicto).toBe('quedate');
    expect(r.mejor).toBe(r.cercana);
  });

  it('sin candidatas no hay resultado', () => {
    expect(compararRuta([], opciones)).toBeNull();
  });
});
