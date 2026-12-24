import { describe, expect, it } from 'vitest';
import { esquema, jsonLd } from './estructurados';

describe('datos estructurados', () => {
  it('no deja que un nombre cierre la etiqueta script', () => {
    const texto = jsonLd({ n: '</script><script>alert(1)</script>' });
    expect(texto).not.toContain('<');
    expect(JSON.parse(texto).n).toContain('</script>');
  });

  it('numera las migas partiendo por el inicio', () => {
    const e = esquema({
      url: 'u', titulo: 't', descripcion: 'd', actualizado: 'a',
      sitio: { nombre: 'S', url: 's/' }, migas: [{ nombre: 'Comunas', url: 'c' }],
    });
    expect(e['@graph'][2]).toMatchObject({ itemListElement: [{ position: 1, name: 'Inicio' }, { position: 2, name: 'Comunas' }] });
  });
});
