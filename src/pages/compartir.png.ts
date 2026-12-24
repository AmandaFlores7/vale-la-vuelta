import type { APIRoute } from 'astro';
import { imagen, pieDeImagen } from '../lib/servidor/imagen';
import { sitio } from '../lib/servidor/sitio';

export const GET: APIRoute = () =>
  imagen({
    titulo: '¿Vale la pena desviarse por bencina más barata?',
    cifra: `${sitio().comunas.length} comunas`,
    detalle: 'sacando la cuenta con el viaje incluido',
    pie: pieDeImagen(sitio().actualizado),
  });
