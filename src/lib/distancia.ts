export interface Punto {
  lat: number;
  lon: number;
}

/**
 * Kilómetros por calle desde un origen a varios destinos.
 * Es asíncrona y por lotes para poder cambiarla después por un servicio de rutas.
 */
export interface Distancia {
  kilometros(origen: Punto, destinos: readonly Punto[]): Promise<number[]>;
}

/** Cuánto más larga es la calle que la línea recta (supuesto). */
export const FACTOR_CALLE = 1.3;
const RADIO_TIERRA_KM = 6371;

/** Distancia en línea recta (haversine). */
export function lineaRecta(a: Punto, b: Punto): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * RADIO_TIERRA_KM * Math.asin(Math.sqrt(h));
}

export const distanciaAproximada: Distancia = {
  async kilometros(origen, destinos) {
    return destinos.map((d) => lineaRecta(origen, d) * FACTOR_CALLE);
  },
};
