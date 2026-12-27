/** Datos de e2e/datos: recorte de la muestra guardada. Nunca la API real. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const HORA_DE_LOS_DATOS = new Date('2026-12-23T18:00:00Z');
const veredicto = (page: Page) => page.getByRole('region', { name: /Quédate|Da casi lo mismo|Desvíate/ });

/** Mapa de mentira: un estilo vacío, sin salir a internet. */
async function mapaDePrueba(page: Page) {
  await page.route('https://tiles.openfreemap.org/**', (r) =>
    r.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'f', type: 'background' }] } }),
  );
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(HORA_DE_LOS_DATOS.getTime() + 2 * 36e5));
});

test('sin ubicación pregunta dónde estás y responde al elegir comuna', async ({ page }) => {
  await mapaDePrueba(page);
  await page.goto('./');
  await expect(page.getByRole('heading', { name: '¿Dónde estás?' })).toBeVisible();
  await expect(page.getByText('No pudimos ubicarte')).toBeVisible();
  await expect(veredicto(page)).toHaveCount(0);
  await expect(page.getByText('Precios descargados hace 2 h.')).toBeVisible();

  await page.getByLabel('Tu comuna').fill('providencia');
  await expect(veredicto(page).getByText('Desde Providencia')).toBeVisible();
  await page.getByRole('radio', { name: 'Diésel' }).check();
  await expect(page.getByRole('radio', { name: 'Diésel' })).toBeChecked();
  await expect(veredicto(page)).toBeVisible();

  // Las preferencias quedan en el navegador.
  await page.reload();
  await expect(page.getByLabel('Tu comuna')).toHaveValue('Providencia');
  await expect(page.getByRole('radio', { name: 'Diésel' })).toBeChecked();
});

test('al entrar pide la ubicación y responde sin tocar nada', async ({ page, context }) => {
  await mapaDePrueba(page);
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: -33.4567, longitude: -70.5987 });
  await page.goto('./');
  await expect(veredicto(page).getByText('Desde tu ubicación')).toBeVisible();
});

test('la lista tiene precios con punto de miles y se puede ver completa', async ({ page }) => {
  await mapaDePrueba(page);
  await page.goto('./?comuna=nunoa');
  const filas = page.getByRole('region', { name: 'De la que más conviene en adelante' }).getByRole('listitem');
  await expect(filas).toHaveCount(5);
  await expect(filas.first()).toContainText(/\$1\.\d{3}/);
  await page.getByRole('button', { name: /Ver más/ }).click();
  expect(await filas.count()).toBeGreaterThan(5);
  expect(await filas.count()).toBeLessThanOrEqual(20);
  await page.getByRole('button', { name: 'Ver menos' }).click();
  await expect(filas).toHaveCount(5);
});

test('comparte la comuna y el combustible, nunca la ubicación', async ({ page, context }) => {
  await mapaDePrueba(page);
  await page.goto('./?comuna=providencia&combustible=3');
  await expect(page.getByLabel('Tu comuna')).toHaveValue('Providencia');
  await expect(page.getByRole('radio', { name: 'Diésel' })).toBeChecked();
  const enlace = page.getByRole('link', { name: 'Compartir por WhatsApp' });
  const texto = new URL((await enlace.getAttribute('href'))!).searchParams.get('text');
  expect(texto).toContain('desde Providencia (Diésel)');
  expect(texto).toContain('/vale-la-vuelta/?comuna=providencia&combustible=3');

  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: -33.4567, longitude: -70.5987 });
  await page.getByRole('button', { name: 'Usar mi ubicación' }).click();
  await expect(veredicto(page).getByText('Desde tu ubicación')).toBeVisible();
  await expect(enlace).toHaveCount(0);
});

test('usa la ubicación del navegador sin enviarla', async ({ page, context }) => {
  await mapaDePrueba(page);
  const pedidos: string[] = [];
  page.on('request', (r) => pedidos.push(r.url()));
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: -33.4567, longitude: -70.5987 });
  await page.goto('./');
  await page.getByRole('button', { name: 'Usar mi ubicación' }).click();
  await expect(veredicto(page).getByText('Desde tu ubicación')).toBeVisible();
  expect(pedidos.filter((u) => u.includes('33.45') || u.includes('70.59'))).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('33.45');
});

test('con pocas bencineras muestra precios sin veredicto', async ({ page }) => {
  await mapaDePrueba(page);
  await page.goto('./');
  await page.getByLabel('Tu comuna').fill('Arica');
  await expect(page.getByRole('heading', { name: 'Muy pocas para concluir' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Precios cerca' }).getByRole('listitem').first()).toBeVisible();
});

test('avisa si los datos tienen más de 24 horas', async ({ page }) => {
  await page.clock.setFixedTime(new Date(HORA_DE_LOS_DATOS.getTime() + 30 * 36e5));
  await mapaDePrueba(page);
  await page.goto('./');
  await expect(page.getByText(/Ojo: estos precios se descargaron hace 30 h/)).toBeVisible();
});

test('si el mapa falla, todo lo demás funciona', async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
  await page.goto('./?comuna=nunoa');
  await expect(veredicto(page)).toBeVisible();
  await page.locator('.zona-mapa').scrollIntoViewIfNeeded();
  await expect(page.getByText('No pudimos cargar el mapa')).toBeVisible();
  await page.getByLabel('Tu comuna').fill('Providencia');
  await expect(veredicto(page).getByText('Desde Providencia')).toBeVisible();
});

test('el mapa carga y marca la que conviene o la cercana', async ({ page }) => {
  await mapaDePrueba(page);
  await page.goto('./?comuna=nunoa');
  await page.locator('.zona-mapa').scrollIntoViewIfNeeded();
  await expect(page.locator('.marca-mapa.mejor')).toBeVisible();
});

test('no se desborda hacia los lados', async ({ page }) => {
  await mapaDePrueba(page);
  await page.goto('./?comuna=nunoa');
  await expect(veredicto(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

for (const tema of ['light', 'dark'] as const) {
  test(`sin problemas de accesibilidad detectables (${tema})`, async ({ page }) => {
    await mapaDePrueba(page);
    await page.emulateMedia({ colorScheme: tema });
    await page.goto('./?comuna=nunoa');
    await expect(veredicto(page)).toBeVisible();
    await page.getByText('Descuentos y tu tiempo').click();
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(r.violations).toEqual([]);
  });
}

test('una dirección que no existe tiene su propia página', async ({ page }) => {
  const r = await page.goto('./no-existe/');
  expect(r?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Esta página no existe' })).toBeVisible();
});
