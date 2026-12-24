import { randomBytes } from 'node:crypto';

import { defineConfig, devices } from '@playwright/test';

/**
 * Regressão rápida com a API REAL (P6 de `docs/planos/produtividade-23-12.md`): web exportada + API Spring + PostgreSQL.
 * O resto da suíte (`playwright.config.ts`) simula a API; aqui se prova que tela e back conversam.
 *
 * Antes de rodar: o jar (`mvn -Dmaven.test.skip=true package` em `api/`), a web (`node scripts/e2e-exportar.mjs
 * dist-e2e-api`) e um PostgreSQL 18 VAZIO, com a senha em `DB_SENHA` (o seed de demonstração só cria as duas consultorias
 * num banco sem nenhuma).
 * Depois: `npx playwright test -c playwright.api.config.ts`. Segredos e senhas das contas são sorteados a cada execução.
 */
const PORTA = Number(process.env.E2E_PORTA ?? 8097);
const PORTA_DA_API = Number(process.env.E2E_API_PORTA ?? 8096);
const ORIGEM = `http://localhost:${PORTA}`;
const sorteio = () => randomBytes(36).toString('base64');
// `??=`: os processos dos testes recarregam este arquivo e precisam da mesma senha que a API recebeu.
const SENHA = (process.env.E2E_API_SENHA ??= sorteio());

export default defineConfig({
  testDir: './e2e-api',
  // Um banco só e um fluxo encadeado: em ordem, num processo.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: ORIGEM,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    serviceWorkers: 'block',
  },
  outputDir: 'test-results-e2e-api',
  projects: [{
    name: 'chromium',
    use: {
      ...devices['Desktop Chrome'],
      viewport: { width: 1280, height: 900 },
      launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
    },
  }],
  webServer: [
    {
      command: `java -jar "${process.env.E2E_API_JAR ?? '../api/target/treinos-api-0.1.0-SNAPSHOT.jar'}"`,
      url: `http://localhost:${PORTA_DA_API}/actuator/health`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        SPRING_PROFILES_ACTIVE: 'demo',
        PORT: String(PORTA_DA_API),
        DB_URL: process.env.DB_URL ?? 'jdbc:postgresql://localhost:5432/treinos',
        DB_USUARIO: process.env.DB_USUARIO ?? 'treinos',
        DB_SENHA: process.env.DB_SENHA ?? '',
        TREINOS_JWT_SEGREDO: sorteio(),
        TREINOS_LOGIN_SAL: sorteio(),
        DEMO_SENHA: SENHA,
        APP_URL: ORIGEM,
        CORS_ALLOWED_ORIGINS: ORIGEM,
        REFRESH_COOKIE_PATH: '/api/auth',
        REFRESH_COOKIE_SECURE: 'false',
        // Nada sai da máquina: integrações externas desligadas, mesmo que o ambiente de quem roda as ligue.
        TREINOS_TURNSTILE_HABILITADO: 'false',
        TREINOS_EMAIL_HABILITADO: 'false',
        TREINOS_PUSH_HABILITADO: 'false',
        TREINOS_CEP_HABILITADO: 'false',
        TREINOS_IA_PROVEDOR: 'regras',
        TREINOS_INTEGRACAO_ATIVA: 'false',
      },
    },
    {
      command: `node e2e-api/servidor.mjs ${process.env.E2E_API_DIST ?? 'dist-e2e-api'} ${PORTA} ${PORTA_DA_API}`,
      url: ORIGEM,
      reuseExistingServer: false,
    },
  ],
});
