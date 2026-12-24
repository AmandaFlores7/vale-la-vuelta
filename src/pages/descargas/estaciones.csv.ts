import type { APIRoute } from 'astro';
import { csv, respuestaCsv } from '../../lib/csv';
import { COMBUSTIBLES } from '../../lib/datos';
import { sitio } from '../../lib/servidor/sitio';

export const GET: APIRoute = () => {
  const filas = sitio()
    .comunas.flatMap((c) => c.filas)
    .flatMap((f) =>
      COMBUSTIBLES.flatMap((c) => {
        const p = f.p[c];
        return p ? [[f.id, f.region, f.comuna, f.marca, f.dir, f.lat, f.lon, c, p[0], p[1], p[2] ? 'autoservicio' : 'asistido']] : [];
      }),
    );
  return respuestaCsv(
    csv(['id', 'region', 'comuna', 'marca', 'direccion', 'latitud', 'longitud', 'combustible', 'precio', 'informado', 'atencion'], filas),
  );
};
