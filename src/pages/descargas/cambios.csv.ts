import type { APIRoute } from 'astro';
import { csv, respuestaCsv } from '../../lib/csv';
import { historialEstaciones } from '../../lib/servidor/semana';

export const GET: APIRoute = () => {
  const filas = Object.entries(historialEstaciones()).flatMap(([id, codigos]) =>
    Object.entries(codigos).flatMap(([codigo, serie]) => serie.map(([informado, precio, visto]) => [id, codigo, informado, precio, visto])),
  );
  return respuestaCsv(csv(['id', 'codigo', 'informado', 'precio', 'visto_utc'], filas));
};
