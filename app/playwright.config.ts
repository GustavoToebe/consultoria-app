import { defineConfig, devices } from '@playwright/test';

/**
 * Testes de tela da web (19/10): a web exportada (`expo export --platform web`, em `dist-e2e/`) servida por
 * `e2e/servidor.mjs` e a API simulada em cada teste (`e2e/api-falsa.ts`, `page.route` em `/api/**`). Conferem o fluxo
 * da tela de verdade (React Native Web, folhas, painéis) sem o back nem o banco. Rodam no PC (`npm run e2e`) ou na CI por
 * disparo manual (`.github/workflows/e2e.yml`, 4 partes; o repositório é público e o Actions não cobra minutos). `PW_CHROMIUM` aponta um Chromium já instalado, se for preciso.
 */
// `E2E_PORTA` deixa várias cópias (ou agentes) rodarem os testes de tela ao mesmo tempo: porta, exportação e resultados são por porta.
const PORTA = Number(process.env.E2E_PORTA ?? 8099);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Uma nova tentativa só na CI, contra instabilidade de máquina; o teste instável continua para consertar.
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${PORTA}`,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Os mocks da API são `page.route`, e um service worker ativo atenderia as requisições antes deles. O spec do PWA, que
    // precisa do SW de verdade, liga de novo com `test.use({ serviceWorkers: 'allow' })`.
    serviceWorkers: 'block',
    // A abertura animada (~1 s) não vale nas telas dos outros specs: o gancho `treinos:semAbertura` a pula. O spec
    // `abertura-e-carregamento.spec.ts` troca este estado por um vazio (`test.use({ storageState: ... })`).
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${PORTA}`, localStorage: [{ name: 'treinos:semAbertura', value: '1' }] }] },
  },
  outputDir: `test-results-e2e-${PORTA}`,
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
    // Sem `EXPO_PUBLIC_API_URL`, a web chama a API na mesma origem (`/api`), que os testes simulam.
    command: `npx expo export --platform web --output-dir dist-e2e-${PORTA} && node scripts/pos-export-pwa.mjs --dist dist-e2e-${PORTA} && node e2e/servidor.mjs dist-e2e-${PORTA} ${PORTA}`,
    url: `http://localhost:${PORTA}`,
    // As Novidades do e2e são as fictícias (`src/novidades/ficticias.ts`), nunca o conteúdo real de `app/novidades/`.
    env: { EXPO_PUBLIC_API_URL: '', EXPO_PUBLIC_NOVIDADES_FICTICIAS: '1' },
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
