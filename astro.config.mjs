// @ts-check
import svelte from '@astrojs/svelte';
import { defineConfig } from 'astro/config';

// En GitHub Pages: SITIO=https://usuario.github.io BASE=/vale-la-vuelta
// Con dominio propio: SITIO=https://ejemplo.cl y sin BASE.
export default defineConfig({
  site: process.env.SITIO || 'http://localhost:4321',
  base: process.env.BASE || '/',
  output: 'static',
  integrations: [svelte()],
  devToolbar: { enabled: false },
});
