import { defineConfig } from 'vitest/config';

// Las pruebas de e2e/ son de Playwright.
export default defineConfig({ test: { include: ['src/**/*.test.ts'] } });
