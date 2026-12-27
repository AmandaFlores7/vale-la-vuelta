import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('de la lista se llega a la comuna, a su región y a la calculadora', async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
  await page.goto('./');
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Comunas' }).click();
  await page.getByRole('link', { name: /^Ñuñoa/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Bencina en Ñuñoa' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'La más barata en Ñuñoa' })).toBeVisible();
  await page.getByText('Historial del precio típico').click();
  await expect(page.getByText('todavía es muy poco para hablar de tendencia')).toBeVisible();
  await page.getByRole('link', { name: 'Calcúlalo con tu auto' }).click();
  await expect(page.getByLabel('Tu comuna')).toHaveValue('Ñuñoa');
  await page.goBack();
  await page.getByRole('navigation', { name: 'Ruta de navegación' }).getByRole('link', { name: 'Metropolitana' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Metropolitana');
});

test('con menos de 5 bencineras no hay ranking ni precio típico', async ({ page }) => {
  await page.goto('comuna/arica/');
  await expect(page.getByRole('heading', { name: 'Cada precio' })).toBeVisible();
  await expect(page.getByText('no sacamos conclusiones').first()).toBeVisible();
  await page.getByText('Todas las cifras de Arica').click();
  await expect(page.getByRole('heading', { name: 'Precios informados' })).toBeVisible();
});

test('canónica, imagen para compartir, datos estructurados y sitemap', async ({ page, request, baseURL }) => {
  await page.goto('comuna/providencia/');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/vale-la-vuelta\/comuna\/providencia\/$/);
  const imagen = await page.locator('meta[property="og:image"]').getAttribute('content');
  const png = await request.get(new URL(new URL(imagen!).pathname, baseURL).href);
  expect(png.headers()['content-type']).toContain('image/png');
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(ld['@graph'].map((n: { '@type': string }) => n['@type'])).toEqual(['WebSite', 'WebPage', 'BreadcrumbList']);
  const mapa = await (await request.get('sitemap.xml')).text();
  expect(mapa).toContain('/vale-la-vuelta/comuna/providencia/');
  expect(mapa).toContain('/vale-la-vuelta/region/metropolitana/');
});

for (const camino of ['comunas/', 'comuna/nunoa/', 'region/metropolitana/']) {
  for (const tema of ['light', 'dark'] as const) {
    test(`accesible y sin desborde: ${camino} (${tema})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: tema });
      await page.goto(camino);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(r.violations).toEqual([]);
    });
  }
}

test('el menú permite volver a la portada', async ({ page }) => {
  await page.goto('./comunas/');
  const menu = page.getByRole('navigation', { name: 'Principal' });
  await menu.getByRole('link', { name: 'Inicio' }).click();
  await expect(page).toHaveURL(/\/vale-la-vuelta\/$/);
  await expect(menu.getByRole('link', { name: 'Inicio' })).toHaveAttribute('aria-current', 'page');
});

test('la lista se filtra al buscar y el combustible cambia la página de la comuna', async ({ page }) => {
  await page.goto('comunas/');
  await page.getByRole('searchbox', { name: 'Busca tu comuna' }).fill('nunoa');
  await expect(page.getByRole('link', { name: /^Ñuñoa/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Providencia/ })).toBeHidden();
  await page.getByRole('link', { name: /^Ñuñoa/ }).click();
  const diesel = page.getByRole('radio', { name: 'Diésel' });
  await diesel.check();
  await expect(page.getByText(/^Diésel · informado/)).toBeVisible();
  await expect(page.getByText(/^Bencina 93 · informado/)).toBeHidden();
});
