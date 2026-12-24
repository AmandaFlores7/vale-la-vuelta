// useGrouping 'always': en es-CL el valor por defecto deja 1620 sin punto de miles.
const enteros = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0, useGrouping: 'always' });
const unDecimal = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1, useGrouping: 'always' });

export function entero(n: number): string {
  return enteros.format(n);
}

export function peso(monto: number): string {
  const redondo = Math.round(monto);
  return `${redondo < 0 ? '−' : ''}$${enteros.format(Math.abs(redondo))}`;
}

export function kilometros(km: number): string {
  return `${unDecimal.format(km)} km`;
}
