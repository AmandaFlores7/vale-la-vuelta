import { defineConfig, devices } from '@playwright/test';

const PUERTO = 4329;
// En CI se usa el Chromium de Playwright; en un PC, el Edge ya instalado.
const navegador = process.env.CI ? {} : { channel: 'msedge' };

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    // Se prueba en un subdirectorio, como en GitHub Pages.
    baseURL: `http://localhost:${PUERTO}/vale-la-vuelta/`,
    locale: 'es-CL',
    timezoneId: 'America/Santiago',
    ...navegador,
  },
  projects: [
    { name: 'celular', use: { ...devices['Pixel 7'], viewport: { width: 360, height: 740 }, ...navegador } },
    { name: 'escritorio', use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: `npx astro build --outDir dist-e2e && npx astro preview --outDir dist-e2e --port ${PUERTO}`,
    url: `http://localhost:${PUERTO}/vale-la-vuelta/`,
    env: { DATOS_DIR: 'e2e/datos', ENAP_JSON: 'e2e/enap.json', BASE: '/vale-la-vuelta', ASTRO_TELEMETRY_DISABLED: '1' },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
