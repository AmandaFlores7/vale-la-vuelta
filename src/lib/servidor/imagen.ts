/** Imagen para compartir (1200×630), generada al construir. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';

const require = createRequire(import.meta.url);
const fuente = (peso: 400 | 700) => ({
  name: 'Source Sans 3',
  weight: peso,
  style: 'normal' as const,
  data: readFileSync(require.resolve(`@fontsource/source-sans-3/files/source-sans-3-latin-${peso}-normal.woff`)),
});
let fuentes: ReturnType<typeof fuente>[] | undefined;

const caja = (style: Record<string, unknown>, children: unknown) => ({
  type: 'div',
  props: { style: { display: 'flex', ...style }, children },
});

export async function imagen(o: { titulo: string; cifra: string; detalle: string; pie: string }): Promise<Response> {
  fuentes ??= [fuente(400), fuente(700)];
  const arbol = caja(
    { width: 1200, height: 630, boxSizing: 'border-box', flexDirection: 'column', justifyContent: 'space-between', padding: 64, background: '#09071b', color: '#f7f3ff', fontFamily: 'Source Sans 3' },
    [
      caja({ flexDirection: 'column' }, [
        caja({ fontSize: 34, fontWeight: 700, color: '#83e9eb' }, 'Vale la Vuelta'),
        caja({ fontSize: o.titulo.length > 30 ? 60 : 76, fontWeight: 700, lineHeight: 1.1, marginTop: 12 }, o.titulo),
      ]),
      caja({ flexDirection: 'column', alignSelf: 'flex-start', background: 'linear-gradient(135deg, #362596, #4330ca 55%, #4550c4)', color: '#ffffff', borderRadius: 16, padding: '20px 36px' }, [
        caja({ fontSize: 96, fontWeight: 700, lineHeight: 1.1 }, o.cifra),
        caja({ fontSize: 34 }, o.detalle),
      ]),
      caja({ fontSize: 28, color: '#b9b1d6' }, o.pie),
    ],
  );
  const svg = await satori(arbol as Parameters<typeof satori>[0], { width: 1200, height: 630, fonts: fuentes });
  return new Response(new Uint8Array(new Resvg(svg).render().asPng()), { headers: { 'Content-Type': 'image/png' } });
}

export function pieDeImagen(actualizado: string): string {
  const fecha = new Intl.DateTimeFormat('es-CL', { dateStyle: 'long', timeZone: 'America/Santiago' }).format(new Date(actualizado));
  return `Precios informados a la CNE, descargados el ${fecha}. Sitio no oficial.`;
}
