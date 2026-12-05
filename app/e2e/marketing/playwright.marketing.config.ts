import fs from 'node:fs';
import path from 'node:path';

import { defineConfig, devices } from '@playwright/test';

const PORTA = Number(process.env.E2E_PORTA ?? 8123);
const PASTA_APP = path.resolve(__dirname, '../..');
const DIST_DIR = `dist-e2e-${PORTA}`;
const JA_EXPORTADO =
  process.env.FORCE_EXPORT !== '1' && fs.existsSync(path.join(PASTA_APP, DIST_DIR, 'index.html'));

export default defineConfig({
  testDir: '.',
  testMatch: /capturas-marketing\.marketing\.ts/,
  fullyParallel: true,
  workers: 2,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: `http://localhost:${PORTA}`,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  outputDir: path.join(PASTA_APP, `test-results-marketing-${PORTA}`),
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
    command: JA_EXPORTADO
      ? `node e2e/servidor.mjs ${DIST_DIR} ${PORTA}`
      : `npx expo export --platform web --output-dir ${DIST_DIR} && node e2e/servidor.mjs ${DIST_DIR} ${PORTA}`,
    cwd: PASTA_APP,
    url: `http://localhost:${PORTA}`,
    env: { EXPO_PUBLIC_API_URL: '' },
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
