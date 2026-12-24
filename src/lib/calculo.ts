/**
 * Cálculo compartido por todo el sitio.
 *
 *   costo = litros × precio + (km ida y vuelta ÷ rendimiento) × precio [+ horas × valor de tu hora]
 *   ahorro = costo en la más cercana − costo en la alternativa
 */

/** Supuesto para convertir kilómetros en tiempo cuando se valora la hora. */
export const VELOCIDAD_KMH = 30;
/** Bajo este ahorro, en pesos, no hay nada que ganar. */
export const UMBRAL_QUEDATE = 1;
/** Desde este ahorro, en pesos, conviene desviarse. */
export const UMBRAL_DESVIATE = 500;

export interface Viaje {
  litros: number;
  /** $/litro, ya con el descuento del usuario. */
  precio: number;
  /** Kilómetros que agrega ir a cargar (ida y vuelta, o el desvío en una ruta). */
  kmIdaVuelta: number;
  /** Kilómetros por litro. */
  rendimiento: number;
  /** $ por hora. 0 (por defecto) = el tiempo no se cuenta. */
  valorHora?: number;
  velocidadKmH?: number;
}

export function costo({
  litros,
  precio,
  kmIdaVuelta,
  rendimiento,
  valorHora = 0,
  velocidadKmH = VELOCIDAD_KMH,
}: Viaje): number {
  exigir(litros > 0, 'litros debe ser mayor que 0');
  exigir(precio > 0, 'precio debe ser mayor que 0');
  exigir(rendimiento > 0, 'rendimiento debe ser mayor que 0');
  exigir(kmIdaVuelta >= 0, 'kmIdaVuelta no puede ser negativo');
  exigir(valorHora >= 0, 'valorHora no puede ser negativo');
  exigir(velocidadKmH > 0, 'velocidadKmH debe ser mayor que 0');
  return litros * precio + (kmIdaVuelta / rendimiento) * precio + (kmIdaVuelta / velocidadKmH) * valorHora;
}

function exigir(condicion: boolean, mensaje: string): void {
  // Las comparaciones con NaN son falsas, así que también caen aquí.
  if (!condicion) throw new RangeError(mensaje);
}

export type Veredicto = 'quedate' | 'casi-lo-mismo' | 'desviate';

export const TEXTO_VEREDICTO: Record<Veredicto, string> = {
  quedate: 'Quédate',
  'casi-lo-mismo': 'Da casi lo mismo',
  desviate: 'Desvíate',
};

export function veredicto(ahorro: number): Veredicto {
  if (ahorro < UMBRAL_QUEDATE) return 'quedate';
  return ahorro < UMBRAL_DESVIATE ? 'casi-lo-mismo' : 'desviate';
}

export interface Descuento {
  marca: string;
  /** Pesos menos por litro. */
  pesos: number;
}

export function precioConDescuento(precio: number, marca: string, descuento?: Descuento): number {
  return descuento && descuento.marca === marca ? precio - descuento.pesos : precio;
}

export interface Candidata {
  marca: string;
  /** Precio publicado, sin descuento. */
  precio: number;
  /** Kilómetros desde el usuario, solo ida. */
  km: number;
}

export interface Opciones {
  litros: number;
  rendimiento: number;
  valorHora?: number;
  descuento?: Descuento;
}

export interface Evaluada<T extends Candidata> {
  estacion: T;
  precioFinal: number;
  costo: number;
  /** Respecto de la más cercana. Negativo = se pierde plata. */
  ahorro: number;
}

export interface Comparacion<T extends Candidata> {
  cercana: Evaluada<T>;
  mejor: Evaluada<T>;
  /** Ordenadas de menor a mayor costo total. */
  todas: Evaluada<T>[];
  veredicto: Veredicto;
}

/** Devuelve null si no hay candidatas. */
export function comparar<T extends Candidata>(candidatas: readonly T[], opciones: Opciones): Comparacion<T> | null {
  const { litros, rendimiento, valorHora = 0, descuento } = opciones;
  const evaluadas = candidatas.map((estacion) => {
    const precioFinal = precioConDescuento(estacion.precio, estacion.marca, descuento);
    const total = costo({ litros, precio: precioFinal, kmIdaVuelta: estacion.km * 2, rendimiento, valorHora });
    return { estacion, precioFinal, costo: total, ahorro: 0 };
  });
  // La más cercana; a igual distancia, la de menor costo.
  const cercana = [...evaluadas].sort((a, b) => a.estacion.km - b.estacion.km || a.costo - b.costo)[0];
  if (!cercana) return null;
  for (const e of evaluadas) e.ahorro = cercana.costo - e.costo;
  // A igual costo gana la que queda más cerca.
  const todas = evaluadas.sort((a, b) => a.costo - b.costo || a.estacion.km - b.estacion.km);
  const mejor = todas[0]!;
  return { cercana, mejor, todas, veredicto: veredicto(mejor.ahorro) };
}

/**
 * Hasta cuántos km (solo ida) se puede ir a una bencinera más barata sin perder plata,
 * comparado con cargar en una que está al lado. Sale de igualar los dos costos.
 */
export function kmQueCubre(o: { litros: number; rendimiento: number; precio: number; precioCercana: number }): number {
  return Math.max(0, (o.litros * o.rendimiento * (o.precioCercana - o.precio)) / (2 * o.precio));
}
