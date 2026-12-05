import path from 'node:path';

import { defineConfig, devices } from '@playwright/test';

/**
 * Capturas para vídeos. Uso (de `app/`, sempre porta própria e TEMP próprio):
 *   E2E_PORTA=8301 E2E_GRUPO=treino CI=1 npx playwright test -c e2e/marketing/playwright.videos.config.ts
 * O build web NÃO é refeito aqui: `E2E_DIST` (padrão `dist-e2e-videos`) já exportado pela sessão principal.
 */
const PORTA = Number(process.env.E2E_PORTA ?? 8301);
const GRUPO = process.env.E2E_GRUPO ?? '';
const PASTA_APP = path.resolve(__dirname, '../..');
const DIST = process.env.E2E_DIST ?? 'dist-e2e-videos';

export default defineConfig({
  testDir: './videos',
  testMatch: GRUPO ? new RegExp(`(^|[\\/])${GRUPO}\.marketing\.ts$`) : /\.marketing\.ts$/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  timeout: 180_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: `http://localhost:${PORTA}`,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'off',
    screenshot: 'off',
  },
  outputDir: path.join(PASTA_APP, `test-results-videos-${PORTA}`),
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
      },
    },
  ],
  webServer: {
    command: `node e2e/servidor.mjs ${DIST} ${PORTA}`,
    cwd: PASTA_APP,
    url: `http://localhost:${PORTA}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
