import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('antes del jueves dice si cargar hoy o esperar', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-23T20:00:00Z'));
  await page.goto('semana/');
  const caja = page.getByRole('region', { name: '¿Cargo hoy o espero al jueves?' });
  await expect(caja.getByText('Carga hoy', { exact: true })).toBeVisible();
  await expect(caja.getByText('En tu carga serían $284 más si esperas.')).toBeVisible();
  await caja.getByRole('radio', { name: 'Diésel' }).check();
  await expect(caja.getByText('Espera al jueves', { exact: true })).toBeVisible();
});

test('con el cambio vigente o vencido no inventa una respuesta', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-25T15:00:00Z'));
  await page.goto('semana/');
  await expect(page.getByText('El cambio ya entró en vigencia', { exact: true })).toBeVisible();
  await page.clock.setFixedTime(new Date('2027-01-15T15:00:00Z'));
  await page.reload();
  await expect(page.getByText('Sin estimación vigente', { exact: true })).toBeVisible();
});

test('muestra quién informó primero', async ({ page }) => {
  await page.goto('semana/');
  await expect(page.getByRole('heading', { name: /Desde el jueves 17/ })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'jue 07:30' }).first()).toBeAttached();
});

test('la metodología permite descargar los CSV', async ({ page, request }) => {
  await page.goto('metodologia/');
  await expect(page.getByText('no pertenece a la CNE ni a ENAP').first()).toBeVisible();
  for (const nombre of ['estaciones', 'medianas', 'cambios']) {
    const r = await request.get(`descargas/${nombre}.csv`);
    expect(r.headers()['content-type']).toContain('text/csv');
    expect((await r.text()).split('\r\n').length).toBeGreaterThan(2);
  }
});

for (const camino of ['semana/', 'metodologia/']) {
  for (const tema of ['light', 'dark'] as const) {
    test(`accesible y sin desborde: ${camino} (${tema})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: tema });
      await page.clock.setFixedTime(new Date('2026-12-23T20:00:00Z'));
      await page.goto(camino);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      for (const d of await page.locator('details > summary').all()) await d.click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(r.violations).toEqual([]);
    });
  }
}
