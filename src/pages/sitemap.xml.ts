import type { APIRoute } from 'astro';
import { ruta } from '../config';
import { sitio } from '../lib/servidor/sitio';

export const GET: APIRoute = ({ site }) => {
  const { comunas, regiones, actualizado } = sitio();
  const caminos = ['', 'ruta/', 'semana/', 'metodologia/', 'comunas/', ...regiones.map((r) => `region/${r.slug}/`), ...comunas.map((c) => `comuna/${c.slug}/`)];
  // Las direcciones solo llevan letras, números, guiones y barras: no hay nada que escapar.
  const urls = caminos.map((c) => `<url><loc>${new URL(ruta(c), site)}</loc><lastmod>${actualizado.slice(0, 10)}</lastmod></url>`);
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml' } },
  );
};
