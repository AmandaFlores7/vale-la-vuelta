/** Datos estructurados (schema.org). Los nombres vienen de la API: se escapa "<" para no cerrar la etiqueta. */
export function jsonLd(objeto: unknown): string {
  return JSON.stringify(objeto).replace(/</g, '\\u003c');
}

export function esquema(o: {
  url: string;
  titulo: string;
  descripcion: string;
  actualizado: string;
  sitio: { nombre: string; url: string };
  migas: { nombre: string; url: string }[];
}) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': `${o.sitio.url}#sitio`, url: o.sitio.url, name: o.sitio.nombre, inLanguage: 'es-CL' },
      {
        '@type': 'WebPage',
        url: o.url,
        name: o.titulo,
        description: o.descripcion,
        dateModified: o.actualizado,
        inLanguage: 'es-CL',
        isPartOf: { '@id': `${o.sitio.url}#sitio` },
      },
      ...(o.migas.length
        ? [
            {
              '@type': 'BreadcrumbList',
              itemListElement: [{ nombre: 'Inicio', url: o.sitio.url }, ...o.migas].map((m, i) => ({
                '@type': 'ListItem',
                position: i + 1,
                name: m.nombre,
                item: m.url,
              })),
            },
          ]
        : []),
    ],
  };
}
