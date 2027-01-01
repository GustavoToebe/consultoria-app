import { expect, type Page, test } from '@playwright/test';

import { FUNDO_CLARO, textosDaFesta } from '../src/abertura/festas';
import { TEXTOS } from '../src/abertura/medidas';
import { abrir, botao, capturar, painel } from './agente-treinador.dados';
import { simularApi } from './api-falsa';

/**
 * Natal, Ano Novo e modo claro (plano `docs/planos/carregamento-natal-ano-novo-23-12.md`): a tela de carregamento, as telas de
 * entrada e o ícone da aba. O relógio é do teste, nunca o da máquina. API simulada, só dados fictícios.
 */
test.use({ storageState: { cookies: [], origins: [] } });

const DIAS = { natal: '2026-12-24T12:00:00-03:00', 'ano-novo': '2026-12-31T12:00:00-03:00', normal: '2027-01-05T00:00:00-03:00' } as const;
const FESTAS = ['natal', 'ano-novo'] as const;
const ICONES_DE_SEMPRE = ['/favicon.ico', '/favicon.svg', '/icon-192.png'];
const iconesDaAba = (page: Page) => page.locator('link[rel="icon"]').evaluateAll((l) => l.map((e) => e.getAttribute('href')));
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

/** O bundle do app não chega: a camada do HTML fica sozinha na tela. */
const segurarOApp = (page: Page) => page.route('**/_expo/static/js/**', () => undefined);
const semRolagem = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

for (const festa of FESTAS) {
  for (const tema of ['light', 'dark'] as const) {
    test(`carregamento ${festa} no ${tema === 'light' ? 'claro' : 'escuro'}: enfeites e saudação com o ícone normal na aba, sem piscar a cor errada`, async ({ page }) => {
      await page.clock.setFixedTime(new Date(DIAS[festa]));
      await page.emulateMedia({ colorScheme: tema });
      await simularApi(page);
      await segurarOApp(page);
      await page.goto('/', { waitUntil: 'commit' });
      const fundo = rgb(tema === 'light' ? FUNDO_CLARO[festa] : '#0A0A0A');
      await expect(page.locator('#abertura .tudo')).toHaveCSS('background-color', fundo);
      expect(await page.locator('html').evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(fundo);
      await expect(page.locator(`#abertura .festa.${festa === 'natal' ? 'natal' : 'ano'}`)).toBeVisible();
      await expect(page.locator(`#abertura .gorro.${festa === 'natal' ? 'fn' : 'fa'}`)).toBeVisible();
      await expect(page.locator('#abertura .carga')).toHaveCSS('opacity', '1', { timeout: 4_000 });
      // A variação é sorteada: a das frases troca a saudação pelas frases da festa.
      const frases = await page.evaluate(() => document.documentElement.getAttribute('data-carregamento') === '3');
      if (!frases) await expect(page.locator('#abertura').getByText(textosDaFesta(2027)[festa].saudacao)).toBeVisible();
      // Sem login o ícone é o de sempre (é o que o Google lê); o da festa só entra depois de entrar.
      expect(await page.locator('link[rel="icon"]').evaluateAll((l) => l.map((e) => e.getAttribute('href')))).toEqual(ICONES_DE_SEMPRE);
      expect((await page.request.get(`/favicon-${festa}.svg`)).headers()['content-type']).toContain('image/svg+xml');
      expect(await semRolagem(page)).toBe(true);
      await expect(page.getByText(textosDaFesta(2027)[festa].demora)).toBeVisible({ timeout: 12_000 });
    });

    for (const largura of [390, 1920]) {
      test(`entrada ${festa} em ${largura} px, ${tema === 'light' ? 'claro' : 'escuro'}: enfeites atrás do formulário e dentro da janela`, async ({ page }) => {
        await page.clock.setFixedTime(new Date(DIAS[festa]));
        await page.setViewportSize({ width: largura, height: 900 });
        await page.emulateMedia({ colorScheme: tema });
        const { errosDaPagina } = await simularApi(page);
        for (const caminho of ['/treinador/entrar', '/aluno/entrar']) {
          await page.goto(caminho);
          await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
          await expect(page.locator('#abertura')).toHaveCount(0, { timeout: 15_000 });
          const enfeites = page.getByTestId(`enfeites-${festa}`);
          await expect(enfeites).toBeVisible();
          await expect(enfeites).toHaveAttribute('aria-hidden', 'true');
          expect(await enfeites.locator('[focusable]').count()).toBe(0);
          expect(await semRolagem(page)).toBe(true);
          // O campo de e-mail recebe o clique: nada da festa fica na frente dele.
          const email = page.getByRole('textbox').first();
          await email.click();
          await expect(email).toBeFocused();
        }
        expect(errosDaPagina).toEqual([]);
      });
    }
  }
}

test('no dia 05/01 volta ao normal, com o modo claro do carregamento', async ({ page }) => {
  await page.clock.setFixedTime(new Date(DIAS.normal));
  await page.emulateMedia({ colorScheme: 'light' });
  await simularApi(page);
  await segurarOApp(page);
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('#abertura .tudo')).toHaveCSS('background-color', rgb(FUNDO_CLARO.normal));
  await expect(page.locator('#abertura .festa.natal')).toBeHidden();
  await expect(page.locator('#abertura .festa.ano')).toBeHidden();
  await expect(page.locator('#abertura .gorro.fn')).toBeHidden();
  expect(await page.locator('link[rel="icon"][type="image/svg+xml"]').getAttribute('href')).toBe('/favicon.svg');
  await expect(page.getByText(TEXTOS.demora)).toBeVisible({ timeout: 12_000 });
});

test('o modo guardado pelo app vence o do aparelho', async ({ page }) => {
  await page.clock.setFixedTime(new Date(DIAS.normal));
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => localStorage.setItem('treinos:abertura:modo', 'ESCURO'));
  await simularApi(page);
  await segurarOApp(page);
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('#abertura .tudo')).toHaveCSS('background-color', 'rgb(10, 10, 10)');
});

test('movimento reduzido: os enfeites aparecem parados', async ({ page }) => {
  await page.clock.setFixedTime(new Date(DIAS.natal));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await simularApi(page);
  await segurarOApp(page);
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('#abertura .carga')).toHaveCSS('opacity', '1', { timeout: 4_000 });
  for (const peca of ['.queda i', '.varal.lz']) await expect(page.locator(`#abertura ${peca}`).first()).toHaveCSS('animation-name', 'none');
});

const NENHUM_CHAPEU = '[data-testid="over-natal"], [data-testid="over-ano-novo"]';

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    for (const festa of FESTAS) {
      test(`Over com o enfeite de ${festa} no balão, no topo e na saudação em ${largura} px, ${tema.toLowerCase()}`, async ({ page }) => {
        await page.clock.setFixedTime(new Date(DIAS[festa]));
        const api = await abrir(page, { largura, tema, caminho: '/treinador' });
        const chapeu = botao(page).getByTestId(`over-${festa}`);
        await expect(chapeu).toBeVisible();
        // Sobe além do disco, sem mudar o tamanho do balão nem sair da janela.
        const disco = (await botao(page).getByTestId('simbolo-do-over').boundingBox())!;
        const c = (await chapeu.boundingBox())!;
        expect([disco.width, disco.height]).toEqual([56, 56]);
        expect(c.y).toBeLessThan(disco.y);
        expect(c.x + c.width).toBeLessThanOrEqual(largura);
        await capturar(page, `over-${festa}-balao-${largura}-${tema}`);
        await botao(page).click();
        await expect(painel(page, largura).getByTestId(`over-${festa}`)).toHaveCount(2);
        expect(await semRolagem(page)).toBe(true);
        await capturar(page, `over-${festa}-conversa-${largura}-${tema}`);
        expect(api.errosDaPagina).toEqual([]);
      });
    }
  }
}

test('com o app aberto desde antes, o Over troca de enfeite no dia 28/12 e volta ao normal em 05/01 quando a pessoa volta à aba', async ({ page }) => {
  const voltarEm = async (dia: string) => {
    await page.clock.setFixedTime(new Date(dia));
    await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
  };
  await page.clock.setFixedTime(new Date('2026-12-27T23:59:00-03:00'));
  await abrir(page, { largura: 1280, caminho: '/treinador' });
  await expect(botao(page).getByTestId('over-natal')).toBeVisible();
  await expect.poll(() => iconesDaAba(page)).toEqual(['/favicon-natal.svg']);
  await voltarEm('2026-12-28T00:00:00-03:00');
  await expect(botao(page).getByTestId('over-ano-novo')).toBeVisible();
  await expect(botao(page).getByTestId('over-natal')).toHaveCount(0);
  await voltarEm('2027-01-04T23:59:00-03:00');
  await expect(botao(page).getByTestId('over-ano-novo')).toBeVisible();
  await voltarEm(DIAS.normal);
  await expect(botao(page).locator(NENHUM_CHAPEU)).toHaveCount(0);
  await expect(botao(page).getByTestId('simbolo-do-over')).toBeVisible();
  await expect.poll(() => iconesDaAba(page)).toEqual(ICONES_DE_SEMPRE);
});

// A regra vale todo ano (01/01/2027): os textos escritos no index.html acompanham a virada seguinte.
test('na virada para 2028 a abertura diz 2028 antes e depois de o app montar', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-12-31T12:00:00-03:00'));
  await page.route('**/_expo/**', (rota) => rota.abort());
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-festa', 'ano-novo');
  const abertura = page.locator('#abertura');
  await expect(abertura.getByText(textosDaFesta(2028)['ano-novo'].saudacao)).toBeAttached();
  await expect(abertura).not.toContainText('2027!');
});
