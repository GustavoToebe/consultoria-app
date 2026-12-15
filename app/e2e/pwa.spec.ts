import { expect, test } from '@playwright/test';

import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Verificação E2E do PWA (09/12):
 * 1. Manifesto (/manifest.json) e os 4 ícones PNG (any + maskable, 192 e 512).
 * 2. Service Worker ativo com versão carimbada (12 hex chars), zero cache de /api/* e boot offline real.
 * 3. Instalação em 1 clique via beforeinstallprompt e sincronização de <meta name="theme-color"> com o tema.
 */
// O playwright.config bloqueia service workers (os mocks usam page.route); este spec precisa do real.
test.use({ serviceWorkers: 'allow', contextOptions: { reducedMotion: 'reduce' } });

test('Manifesto e ícones: /manifest.json com display standalone, orientation any e 4 ícones PNG válidos', async ({ request }) => {
  const resposta = await request.get('/manifest.json');
  expect(resposta.status()).toBe(200);

  const manifesto = (await resposta.json()) as {
    display: string;
    orientation: string;
    icons: { src: string; sizes: string; type: string; purpose: string }[];
  };

  expect(manifesto.display).toBe('standalone');
  expect(manifesto.orientation).toBe('any');
  expect(manifesto.icons).toHaveLength(4);

  const esperados = [
    { sizes: '192x192', purpose: 'any' },
    { sizes: '512x512', purpose: 'any' },
    { sizes: '192x192', purpose: 'maskable' },
    { sizes: '512x512', purpose: 'maskable' },
  ];

  for (const esperado of esperados) {
    const icone = manifesto.icons.find((i) => i.sizes === esperado.sizes && i.purpose === esperado.purpose);
    expect(icone, `ícone ${esperado.sizes} ${esperado.purpose}`).toBeTruthy();
    const resIcone = await request.get(icone!.src);
    expect(resIcone.status(), icone!.src).toBe(200);
    expect(resIcone.headers()['content-type'], icone!.src).toContain('image/png');
  }
});

test('Service Worker ativo, exclusão de /api/* e boot offline real', async ({ page, context }) => {
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      unidadeDeCargaHabilitada: true,
      regrasAtencaoHabilitada: true,
      permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER'],
    })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /eu/preferencias-de-push': { corpo: { atencao: true } },
  });

  await page.goto('/treinador/ajustes');
  await expect(page.getByRole('heading', { name: 'Aparência e preferências', level: 1 })).toBeVisible();

  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 10_000 })
    .toBe(true);

  const chaves = await page.evaluate(() => caches.keys());
  expect(chaves.some((c) => /^overtraining-shell-[0-9a-f]{12}$/.test(c))).toBe(true);
  expect(chaves.some((c) => c.includes('__OVERTRAINING_SW_VERSION__'))).toBe(false);

  const urlsEmCache = await page.evaluate(async () => {
    const nomes = await caches.keys();
    const todas: string[] = [];
    for (const nome of nomes) {
      const cache = await caches.open(nome);
      const reqs = await cache.keys();
      for (const req of reqs) {
        todas.push(req.url);
      }
    }
    return todas;
  });
  expect(urlsEmCache.length).toBeGreaterThan(0);
  expect(urlsEmCache.some((u) => new URL(u).pathname === '/api' || new URL(u).pathname.startsWith('/api/'))).toBe(false);

  // Boot offline real em rota SPA: o App Shell deve carregar do cache sem erro de rede.
  await context.setOffline(true);
  try {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#root')).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => (document.getElementById('root')?.innerHTML.length ?? 0) > 0), { timeout: 15_000 })
      .toBe(true);
  } finally {
    await context.setOffline(false);
  }

  expect(errosDaPagina).toEqual([]);
});

test('Instalação em 1 clique e theme-color em Aparência e preferências', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(
    ([id]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })),
    [TREINADOR.id] as const,
  );

  const { errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      unidadeDeCargaHabilitada: true,
      regrasAtencaoHabilitada: true,
      permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER'],
    })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /eu/preferencias-de-push': { corpo: { atencao: true } },
  });

  await page.goto('/treinador/ajustes');
  await expect(page.getByRole('heading', { name: 'Aparência e preferências', level: 1 })).toBeVisible();

  // Confere <meta name="theme-color"> acompanhando a troca entre tema escuro e tema claro.
  const lerThemeColor = () =>
    page.evaluate(() => document.querySelector('meta[name="theme-color"]')?.getAttribute('content') ?? '');

  await expect.poll(lerThemeColor).toMatch(/^#[0-9a-f]{6}$/i);
  const corEscuro = await lerThemeColor();

  const grupoTema = page.getByRole('radiogroup', { name: 'Tema' });
  await grupoTema.getByRole('radio', { name: 'Claro', exact: true }).click();
  await expect.poll(lerThemeColor).not.toBe(corEscuro);
  const corClaro = await lerThemeColor();
  expect(corClaro).toMatch(/^#[0-9a-f]{6}$/i);

  await grupoTema.getByRole('radio', { name: 'Escuro', exact: true }).click();
  await expect.poll(lerThemeColor).toBe(corEscuro);

  // Dispara evento sintético beforeinstallprompt e valida o cartão e o clique em "Instalar aplicativo".
  await page.evaluate(() => {
    const win = window as Window & { __pwaPromptChamado?: boolean };
    win.__pwaPromptChamado = false;
    const ev = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
    };
    ev.prompt = async () => {
      win.__pwaPromptChamado = true;
    };
    ev.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });
    window.dispatchEvent(ev);
  });

  // 15/12: em Aparência e preferências o "Instalar o app" é uma seção do cartão "Navegador e app" (`SecaoInstalarApp`).
  const cartao = page.getByTestId('secao-instalar-app');
  await expect(cartao).toBeVisible();
  await expect(cartao.getByText('Instalar o app', { exact: true })).toBeVisible();
  const botaoInstalar = cartao.getByRole('button', { name: 'Instalar app' });
  await expect(botaoInstalar).toBeVisible();

  if (process.env.PWA_SCREENSHOT) {
    await cartao.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: process.env.PWA_SCREENSHOT });
  }

  await botaoInstalar.click();
  await expect.poll(() => page.evaluate(() => (window as Window & { __pwaPromptChamado?: boolean }).__pwaPromptChamado)).toBe(true);
  // Aceito: a seção fica, com "App instalado neste aparelho" no lugar do botão.
  await expect(cartao.getByText('App instalado neste aparelho', { exact: true })).toBeVisible();
  await expect(botaoInstalar).toHaveCount(0);

  expect(errosDaPagina).toEqual([]);
});
