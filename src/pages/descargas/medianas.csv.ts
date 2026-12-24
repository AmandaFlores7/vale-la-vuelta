import type { APIRoute } from 'astro';
import { csv, respuestaCsv } from '../../lib/csv';
import { COMBUSTIBLES } from '../../lib/datos';
import { sitio } from '../../lib/servidor/sitio';

export const GET: APIRoute = () => {
  const filas = sitio().comunas.flatMap((c) =>
    c.historial.flatMap((d) =>
      COMBUSTIBLES.flatMap((x) => {
        const v = d.valores[x];
        return v ? [[d.fecha, c.region.nombre, c.nombre, x, v[0], v[1]]] : [];
      }),
    ),
  );
  return respuestaCsv(csv(['fecha', 'region', 'comuna', 'combustible', 'mediana', 'bencineras'], filas));
};
