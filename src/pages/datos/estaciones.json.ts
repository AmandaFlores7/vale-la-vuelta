import type { APIRoute } from 'astro';
import { datosSitio } from '../../lib/servidor/leer';

export const GET: APIRoute = () =>
  new Response(JSON.stringify(datosSitio()), { headers: { 'Content-Type': 'application/json' } });
