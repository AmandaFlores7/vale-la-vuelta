import type { APIRoute, GetStaticPaths } from 'astro';
import { COMBUSTIBLES } from '../../lib/datos';
import { peso } from '../../lib/formato';
import { imagen, pieDeImagen } from '../../lib/servidor/imagen';
import { sitio, type Comuna } from '../../lib/servidor/sitio';

export const getStaticPaths: GetStaticPaths = () =>
  sitio().comunas.map((comuna) => ({ params: { slug: comuna.slug }, props: { comuna } }));

export const GET: APIRoute<{ comuna: Comuna }> = ({ props: { comuna } }) => {
  const c = COMBUSTIBLES.find((x) => comuna.resumen[x]?.concluye);
  const n = comuna.filas.length;
  return imagen({
    titulo: `Bencina en ${comuna.nombre}`,
    cifra: c ? peso(comuna.resumen[c]!.mediana) : `${n} ${n === 1 ? 'bencinera' : 'bencineras'}`,
    detalle: c ? `precio típico por litro de ${c === 'DI' ? 'diésel' : c}` : 'mira cada precio informado',
    pie: pieDeImagen(sitio().actualizado),
  });
};
