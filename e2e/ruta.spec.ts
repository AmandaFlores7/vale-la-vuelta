/** Datos de e2e/datos: recorte de la muestra guardada. Nunca la API real. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const veredicto = (page: Page) => page.getByRole('region', { name: /Quédate|Da casi lo mismo|Desvíate/ });

async function mapaDePrueba(page: Page) {
  await page.route('https://tiles.openfreemap.org/**', (r) =>
    r.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'f', type: 'background' }] } }),
  );
}

async function viaje(page: Page) {
  await page.getByLabel('Sales de').fill('Ñuñoa');
  await page.getByLabel('Vas a').fill('Providencia');
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-23T20:00:00Z'));
  await mapaDePrueba(page);
});

test('con origen y destino dice dónde cargar, sin guardar el viaje', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Ruta' }).click();
  await expect(page.getByText('Es una aproximación.')).toBeVisible();
  await expect(page.getByRole('heading', { name: '¿De dónde a dónde?' })).toBeVisible();
  await viaje(page);
  await expect(veredicto(page).getByText('De Ñuñoa a Providencia')).toBeVisible();
  const filas = page.getByRole('region', { name: 'De la que más conviene en adelante' }).getByRole('listitem');
  await expect(filas).toHaveCount(5);
  await expect(filas.filter({ hasText: 'De paso' })).toHaveCount(1);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('Providencia');

  await page.getByRole('button', { name: 'Invertir' }).click();
  await expect(veredicto(page).getByText('De Providencia a Ñuñoa')).toBeVisible();
});

test('se puede marcar origen y destino en el mapa', async ({ page }) => {
  await page.goto('./ruta/');
  await page.locator('.zona-mapa').scrollIntoViewIfNeeded();
  await expect(page.getByText('Cargando mapa…')).toHaveCount(0);
  const mapa = page.locator('.lienzo');
  await mapa.click({ position: { x: 90, y: 90 } });
  await expect(page.getByText('Elegido: el destino que marcaste.')).toBeVisible();
  await page.getByText(/Mapa y franja/).click();
  await page.getByRole('radio', { name: 'Origen' }).check();
  await mapa.click({ position: { x: 240, y: 300 } });
  await expect(page.getByText('Elegido: el origen que marcaste.')).toBeVisible();
  await expect(page.locator('.marca-mapa').filter({ hasText: 'Destino' })).toBeVisible();
});

test('lo escrito antes de que lleguen los precios no se pierde', async ({ page }) => {
  let soltar = () => {};
  const espera = new Promise<void>((r) => (soltar = r));
  await page.route('**/datos/estaciones.json', async (r) => {
    await espera;
    await r.continue();
  });
  await page.goto('./ruta/');
  await expect(page.getByRole('heading', { name: 'Cargando precios…' })).toBeVisible();
  // El botón se habilita recién con datos: que esté deshabilitado confirma que la isla ya corre.
  await expect(page.getByRole('button', { name: 'Salir desde aquí' })).toBeDisabled();
  await page.getByLabel('Sales de').fill('Ñuño');
  await page.getByLabel('Vas a').fill('Providencia');
  soltar();
  await expect(veredicto(page).getByText('De Ñuñoa a Providencia')).toBeVisible();
});

test('mismo origen y destino', async ({ page }) => {
  await page.goto('./ruta/');
  await page.getByLabel('Sales de').fill('Ñuñoa');
  await page.getByLabel('Vas a').fill('Ñuñoa');
  await expect(page.getByRole('heading', { name: 'Están muy cerca' })).toBeVisible();
});

test('el mapa dibuja el viaje y marca la recomendada', async ({ page }) => {
  await page.goto('./ruta/');
  await viaje(page);
  await page.locator('.zona-mapa').scrollIntoViewIfNeeded();
  await expect(page.locator('.marca-mapa.mejor')).toBeVisible();
});

for (const tema of ['light', 'dark'] as const) {
  test(`sin problemas de accesibilidad ni desborde (${tema})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: tema });
    await page.goto('./ruta/');
    await viaje(page);
    await expect(veredicto(page)).toBeVisible();
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(r.violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}

test('un campo ya elegido se vacía al entrar, para ver todas las comunas', async ({ page }) => {
  await page.goto('./ruta/');
  await viaje(page);
  await expect(veredicto(page)).toBeVisible();
  const campo = page.getByLabel('Sales de');
  await campo.click();
  await expect(campo).toHaveValue('');
  await expect(veredicto(page).getByText('De Ñuñoa a Providencia')).toBeVisible();
  await page.getByLabel('Vas a').click();
  await expect(campo).toHaveValue('Ñuñoa');
});
