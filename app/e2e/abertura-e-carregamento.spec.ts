import { expect, type Page, test } from '@playwright/test';

import { blocosDeCanto, TEMPO, TEXTOS, VARIACOES_DE_ABERTURA, VARIACOES_DE_CARREGAMENTO } from '../src/abertura/medidas';
import { erroApi, simularApi } from './api-falsa';

/**
 * Abertura e carregamento da web (plano `docs/planos/carregamento-e-abertura-21-12.md`): a camada `#abertura` do
 * `public/index.html`, fora do `#root`, com o `abertura-inicial.js`. Só dados fictícios; a API é simulada.
 */
// O playwright.config grava `treinos:semAbertura` para os outros specs; aqui o aparelho começa limpo.
test.use({ storageState: { cookies: [], origins: [] } });

const LARGURAS = [390, 1280] as const;
const camada = (page: Page) => page.locator('#abertura');
const estadoDaAbertura = (page: Page) => page.evaluate(() => document.documentElement.getAttribute('data-abertura'));

/** Guarda cada troca de `data-abertura` com o instante (ms desde o início da navegação). */
async function gravarFases(page: Page) {
  await page.addInitScript(() => {
    const fases: [string | null, number][] = [];
    (window as unknown as { __fases: typeof fases }).__fases = fases;
    // No script de início o <html> pode ainda não existir: observa o documento inteiro.
    new MutationObserver(() => fases.push([document.documentElement.getAttribute('data-abertura'), performance.now()])).observe(document, {
      attributes: true,
      attributeFilter: ['data-abertura'],
      subtree: true,
    });
  });
}
const fasesGravadas = (page: Page) => page.evaluate(() => (window as unknown as { __fases: [string | null, number][] }).__fases);

/**
 * O bundle do app não chega (app lento): a camada fica sozinha, como antes de o JS do app rodar. Devolve quem solta. O
 * bundle é `defer`, então o `DOMContentLoaded` espera por ele: quem segura navega com `waitUntil: 'commit'`.
 */
async function segurarOApp(page: Page): Promise<() => Promise<void>> {
  let soltar: () => void = () => undefined;
  const solto = new Promise<void>((resolver) => (soltar = resolver));
  await page.route('**/_expo/static/js/**', async (route) => {
    await solto;
    await route.continue().catch(() => undefined);
  });
  return async () => {
    soltar();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  };
}

async function semRede(page: Page) {
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }));
}

for (const largura of LARGURAS) {
  test.describe(`${largura} px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: largura, height: largura === 390 ? 844 : 800 });
    });

    test('abertura a frio: roda uma variação sorteada em ~1 s, sai quando o app fica pronto e não volta ao navegar', async ({ page }) => {
      // As telas públicas seguem o tema do aparelho: claro numa largura e escuro na outra, para ver a troca nos dois.
      await page.emulateMedia({ colorScheme: largura === 390 ? 'light' : 'dark' });
      const { errosDaPagina } = await simularApi(page);
      await gravarFases(page);
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await expect(camada(page)).toHaveCount(0, { timeout: 15_000 });
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

      const variacao = Number(await page.evaluate(() => document.documentElement.getAttribute('data-abertura-variacao')));
      expect(variacao).toBeGreaterThanOrEqual(0);
      expect(variacao).toBeLessThan(VARIACOES_DE_ABERTURA.length);
      expect(await page.evaluate(() => localStorage.getItem('treinos:abertura:ultima'))).toBe(String(variacao));

      const fases = await fasesGravadas(page);
      const i = fases.findIndex(([f]) => f === 'animando');
      const fim = fases.find(([f]) => f === 'fim')?.[1];
      expect(fim).toBeDefined();
      if (i >= 0 && i + 1 < fases.length) {
        // Mede só a animação: a troca seguinte (`carregando`, se o app ainda não estava pronto, ou `fim`, com a saída de
        // 220 ms) chega em ~0,93 s, com folga para a máquina da CI. Quanto o app leva para ficar pronto não entra aqui.
        const [seguinte, quando] = fases[i + 1];
        expect(quando - fases[i][1]).toBeLessThan(930 + (seguinte === 'fim' ? TEMPO.saidaMs : 0) + 600);
        test.info().annotations.push({
          type: 'tempo',
          description: `${largura} px: animação ${Math.round(quando - fases[i][1])} ms até "${seguinte}"; camada saiu aos ${Math.round(fim ?? 0)} ms da navegação`,
        });
      }
      // O fundo escuro do HTML só existe antes do app; depois vale o tema (claro em 390, escuro em 1280), e o
      // `color-scheme` que o app põe no <html> fica intacto.
      expect(await page.evaluate(() => [document.documentElement.style.background, document.body.style.background])).toEqual(['', '']);
      expect(await page.evaluate(() => document.documentElement.style.colorScheme)).not.toBe('');

      // Voltar do segundo plano não repete a abertura: a camada saiu do DOM e só um carregamento novo da página a traz.
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await expect(camada(page)).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });

    test('sorteio não repete a anterior, na abertura e no carregamento', async ({ page }) => {
      await simularApi(page);
      const aberturas: string[] = [];
      const carregamentos: string[] = [];
      for (let i = 0; i < 6; i++) {
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        const [a, c] = await page.evaluate(() => [
          document.documentElement.getAttribute('data-abertura-variacao') ?? '',
          document.documentElement.getAttribute('data-carregamento') ?? '',
        ]);
        aberturas.push(a);
        carregamentos.push(c);
      }
      for (let i = 1; i < 6; i++) {
        expect(aberturas[i]).not.toBe(aberturas[i - 1]);
        expect(carregamentos[i]).not.toBe(carregamentos[i - 1]);
      }
      for (const c of carregamentos) expect(Number(c)).toBeLessThan(VARIACOES_DE_CARREGAMENTO.length);
    });

    test('app lento depois da abertura: entra o carregamento sorteado e sai quando a sessão responde', async ({ page }) => {
      let responder: () => void = () => undefined;
      const respondeu = new Promise<void>((r) => (responder = r));
      await simularApi(page, {
        'POST /auth/refresh': async (_pedido, route) => {
          await respondeu;
          const e = erroApi(401, 'Sessão expirada.');
          await route.fulfill({ status: e.status, contentType: 'application/json', body: JSON.stringify(e.corpo) });
        },
      });
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      // `carregando`: a abertura animou e acabou antes do app; `carregamento`: o bundle passou de 1,5 s e o CSS trocou sozinho.
      await expect.poll(() => estadoDaAbertura(page), { timeout: 10_000 }).toMatch(/^(carregando|carregamento)$/);
      const v = await page.evaluate(() => document.documentElement.getAttribute('data-carregamento'));
      await expect(page.locator(`#abertura .carga > [data-v="${v}"]`).first()).toBeVisible();
      if (v !== '3') await expect(camada(page).getByText(TEXTOS.carregando)).toBeVisible();
      responder();
      await expect(camada(page)).toHaveCount(0, { timeout: 10_000 });
    });

    test('sem JS: barras paradas, aos 1,5 s o carregamento, aos 8 s a mensagem de demora', async ({ browser }) => {
      const contexto = await browser.newContext({ javaScriptEnabled: false, viewport: { width: largura, height: largura === 390 ? 844 : 800 } });
      const page = await contexto.newPage();
      try {
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('#abertura .simbolo')).toBeVisible();
        expect(await page.locator('#abertura .carga').evaluate((e) => getComputedStyle(e).opacity)).toBe('0');
        // Sem quadro branco antes do app: o fundo já é o escuro da abertura.
        expect(await page.locator('html').evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(10, 10, 10)');
        await expect(page.locator('#abertura .carga')).toHaveCSS('opacity', '1', { timeout: 4_000 });
        await expect(page.getByText(TEXTOS.demora)).toBeVisible({ timeout: TEMPO.demoraMs + 4_000 });
        await expect(page.getByText(TEXTOS.demoraAjuda)).toBeVisible();
        await expect(page.getByRole('link', { name: TEXTOS.tentarDeNovo })).toBeVisible();
      } finally {
        await contexto.close();
      }
    });

    test('sem conexão: "Sem conexão." e "Tentar de novo" na hora, sem esperar as 8 s', async ({ page }) => {
      await simularApi(page);
      await semRede(page);
      const soltar = await segurarOApp(page);
      await page.goto('/', { waitUntil: 'commit' });
      await expect(page.getByText(TEXTOS.semConexao)).toBeVisible({ timeout: 3_000 });
      await expect(page.getByText(TEXTOS.demora)).toBeHidden();
      await expect(page.getByRole('link', { name: TEXTOS.tentarDeNovo })).toBeVisible();
      await soltar();
    });

    test('movimento reduzido: vai direto ao logo, sem animação, e sai com o app pronto', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await simularApi(page);
      await gravarFases(page);
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await expect(camada(page)).toHaveCount(0, { timeout: 15_000 });
      const fases = (await fasesGravadas(page)).map(([f]) => f);
      expect(fases).not.toContain('animando');
      expect(fases.at(-1)).toBe('fim');
    });
  });
}

// Pior caso de espaço: a mensagem (aqui pela falta de rede) com o botão. Os blocos visíveis não encostam no conteúdo e são
// os mesmos que o porte do celular desenha (`blocosDeCanto`).
const JANELAS = [
  [360, 640],
  [390, 844],
  [430, 932],
  [1280, 720],
  [1920, 1080],
  [2560, 1440],
  [3440, 1440],
  [390, 480],
] as const;

test('blocos do fundo não encostam no conteúdo em 7 larguras e numa janela baixa', async ({ page }) => {
  await simularApi(page);
  await semRede(page);
  const soltar = await segurarOApp(page);
  for (const [largura, altura] of JANELAS) {
    await page.setViewportSize({ width: largura, height: altura });
    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.getByText(TEXTOS.semConexao)).toBeVisible();
    const caixas = await page.evaluate(() => {
      const caixa = (e: Element) => {
        const r = e.getBoundingClientRect();
        return { x: r.x, y: r.y, largura: r.width, altura: r.height };
      };
      const visiveis = (seletor: string) => [...document.querySelectorAll(seletor)].filter((e) => getComputedStyle(e).display !== 'none').map(caixa);
      return {
        blocos: visiveis('#abertura .bloco'),
        // O `.nome` ocupa a janela inteira (centraliza o texto): mede as letras, não a caixa.
        conteudo: visiveis('#abertura .simbolo, #abertura .nome > span, #abertura .aviso p, #abertura .btn'),
      };
    });
    expect(caixas.blocos, `${largura}×${altura}`).toHaveLength(blocosDeCanto(largura, altura).length);
    for (const b of caixas.blocos) {
      for (const c of caixas.conteudo) {
        const separados = b.x + b.largura <= c.x || c.x + c.largura <= b.x || b.y + b.altura <= c.y || c.y + c.altura <= b.y;
        expect(separados, `${largura}×${altura}: bloco em ${Math.round(b.x)},${Math.round(b.y)}`).toBe(true);
      }
    }
  }
  await soltar();
});
