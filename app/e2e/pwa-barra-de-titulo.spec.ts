import { expect, test, type Page } from '@playwright/test';

import { fixarHoje, sessaoDeAluno } from './aluno';
import { ALUNO, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { COBRANCA_ATRASADA, estadoFinanceiro, PERMISSOES_FINANCEIRO, rotasDoFinanceiro } from './financeiro-falso';
import { caixaParada } from './layoutEstavel';

/**
 * Barra de título do PWA instalado no PC (Window Controls Overlay, `pwa/BarraDeTituloPwa`). O Playwright não instala
 * PWA nem emula `display-mode`: a API `navigator.windowControlsOverlay` é simulada (visível, 33 px de altura, botões da
 * janela nos 138 px da direita, como no Windows). Fora dela (a aba comum) nada pode mudar, em 390 e 1280 px.
 * Financeiro › Cobranças, API simulada, só dados fictícios. Capturas na pasta de resultados do teste.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ALTURA = 33;
const LARGURA_DOS_BOTOES_DA_JANELA = 138;

async function simularBarraDeTitulo(page: Page, largura: number) {
  await page.addInitScript(([altura, util]) => {
    const barra = Object.assign(new EventTarget(), {
      visible: true,
      getTitlebarAreaRect: () => new DOMRect(0, 0, util, altura),
    });
    Object.defineProperty(navigator, 'windowControlsOverlay', { value: barra, configurable: true });
    (window as unknown as { barraDeTitulo: typeof barra }).barraDeTitulo = barra;
  }, [ALTURA, largura - LARGURA_DOS_BOTOES_DA_JANELA] as const);
}

async function abrirCobrancas(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 });
  await fixarHoje(page);
  const base = await sessao(page, TREINADOR, { marca: MARCA, pagamentosHabilitados: true, recebimentoOnlineHabilitado: false, permissoes: [...PERMISSOES_TREINADOR, ...PERMISSOES_FINANCEIRO] });
  const login = base['POST /auth/refresh'] as { corpo: object };
  const api = await simularApi(page, {
    ...base,
    'POST /auth/refresh': (_p, route) => json(route, { ...login.corpo, marca: MARCA }),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...rotasDoFinanceiro(estadoFinanceiro({ cobrancas: [{ ...COBRANCA_ATRASADA, alunoNome: 'Bruna Teste' }] })),
  });
  await page.goto('/treinador/financeiro?aba=cobrancas');
  await expect(page.getByText('Bruna Teste').first()).toBeVisible();
  return api;
}

const faixa = (page: Page) => page.locator('#faixa-da-janela');
const topoDo = async (page: Page, nome: string) => (await caixaParada(page.getByRole('heading', { name: nome, level: 1 })))!.y;
const topoDoMenu = async (page: Page) => (await caixaParada(page.getByRole('menubar')))!;

test('1280px com a barra de título: faixa arrastável no topo, conteúdo, menu e painel lateral abaixo dela', async ({ page }, info) => {
  await simularBarraDeTitulo(page, 1280);
  const { errosDaPagina } = await abrirCobrancas(page, 1280);

  const caixa = await caixaParada(faixa(page));
  expect(caixa).toEqual({ x: 0, y: 0, width: 1280, height: ALTURA });
  expect(await faixa(page).evaluate((no) => getComputedStyle(no).getPropertyValue('-webkit-app-region'))).toBe('drag');
  expect(await faixa(page).getAttribute('aria-hidden')).toBe('true');
  // A faixa tem a cor do fundo, a mesma do theme-color (que o Chrome usa nos botões da janela).
  const [corDaFaixa, themeColor] = await faixa(page).evaluate((no) => [
    getComputedStyle(no).backgroundColor,
    document.querySelector('meta[name="theme-color"]')!.getAttribute('content'),
  ]);
  const hex = themeColor!.replace('#', '');
  const rgb = `rgb(${[0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
  expect(corDaFaixa).toBe(rgb);

  // O menu continua no topo (o fundo dele passa por baixo da faixa) e ganha a altura dela de margem; o primeiro controle
  // do menu e o título descem para baixo da faixa.
  expect((await topoDoMenu(page)).y).toBe(0);
  expect(await page.getByRole('menubar').evaluate((no) => getComputedStyle(no).paddingTop)).toBe(`${ALTURA}px`);
  const recolher = await caixaParada(page.getByRole('button', { name: 'Recolher barra lateral' }));
  expect(recolher!.y).toBeGreaterThanOrEqual(ALTURA);
  const tituloComFaixa = await topoDo(page, 'Financeiro');
  expect(tituloComFaixa).toBeGreaterThanOrEqual(ALTURA);
  await page.screenshot({ path: info.outputPath('barra-de-titulo-1280-claro.png') });

  // Painel lateral (colado à direita, na altura da janela): o X não pode ficar sob os botões da janela.
  await page.getByRole('button', { name: /^Filtros, / }).click();
  const painel = page.getByRole('dialog', { name: 'Filtros de cobranças' });
  await expect(painel).toBeVisible();
  expect((await caixaParada(painel))!.y).toBeGreaterThanOrEqual(ALTURA);
  const fechar = await caixaParada(painel.getByRole('button', { name: 'Fechar', exact: true }));
  expect(fechar!.y).toBeGreaterThanOrEqual(ALTURA);
  await page.screenshot({ path: info.outputPath('barra-de-titulo-1280-painel.png') });
  await painel.getByRole('button', { name: 'Fechar', exact: true }).click();
  await expect(painel).toBeHidden();

  // A pessoa recolhe a barra (botão do Chrome): a faixa some, o app volta ao topo da janela e nada se perde.
  const busca = page.getByRole('textbox', { name: 'Buscar' });
  await busca.fill('Bru');
  const alternarBarra = (visivel: boolean) => page.evaluate((v) => {
    const barra = (window as unknown as { barraDeTitulo: EventTarget & { visible: boolean } }).barraDeTitulo;
    barra.visible = v;
    barra.dispatchEvent(new Event('geometrychange'));
  }, visivel);
  await alternarBarra(false);
  await expect(faixa(page)).toHaveCount(0);
  // Sobe exatamente a altura da faixa: nada mais mudou de lugar.
  await expect.poll(() => topoDo(page, 'Financeiro')).toBe(tituloComFaixa - ALTURA);
  expect(await page.getByRole('menubar').evaluate((no) => getComputedStyle(no).paddingTop)).toBe('0px');
  await expect(busca).toHaveValue('Bru');
  await alternarBarra(true);
  await expect(faixa(page)).toHaveCount(1);
  await expect(busca).toHaveValue('Bru');
  expect(errosDaPagina).toEqual([]);
});

test('1280px com a barra de título: entrada (start_url) e início do aluno começam abaixo da faixa', async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await simularBarraDeTitulo(page, 1280);
  await simularApi(page, { 'GET /publico/configuracao': { corpo: { verificacaoHumana: false, siteKey: '', cadastroAberto: true } } });
  await page.goto('/entrar');
  const titulo = page.getByRole('heading', { level: 1 }).first();
  await expect(titulo).toBeVisible();
  await expect(faixa(page)).toHaveCount(1);
  expect((await caixaParada(titulo))!.y).toBeGreaterThanOrEqual(ALTURA);
  await page.screenshot({ path: info.outputPath('barra-de-titulo-1280-entrar.png') });
});

test('1280px com a barra de título: app do aluno no PC abaixo da faixa', async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await fixarHoje(page);
  await simularBarraDeTitulo(page, 1280);
  const { errosDaPagina } = await simularApi(page, { ...(await sessaoDeAluno(page)), ...(await sessao(page, ALUNO)) });
  await page.goto('/aluno');
  const titulo = page.getByRole('heading', { level: 1 }).first();
  await expect(titulo).toBeVisible();
  expect((await caixaParada(titulo))!.y).toBeGreaterThanOrEqual(ALTURA);
  const menu = page.getByRole('menubar');
  if (await menu.count()) expect(await menu.evaluate((no) => getComputedStyle(no).paddingTop)).toBe(`${ALTURA}px`);
  await page.screenshot({ path: info.outputPath('barra-de-titulo-1280-aluno.png') });
  expect(errosDaPagina).toEqual([]);
});

test('1280px escuro com a barra de título: a faixa acompanha o tema', async ({ page }, info) => {
  await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO', contraste: 'PADRAO' })), TREINADOR.id);
  await simularBarraDeTitulo(page, 1280);
  await abrirCobrancas(page, 1280);
  const [corDaFaixa, corDoMenu] = await page.evaluate(() => [
    getComputedStyle(document.querySelector('#faixa-da-janela')!).backgroundColor,
    getComputedStyle(document.querySelector('[role="menubar"]')!).backgroundColor,
  ]);
  expect(corDaFaixa).toBe(corDoMenu);
  await page.screenshot({ path: info.outputPath('barra-de-titulo-1280-escuro.png') });
});

for (const largura of [390, 1280]) {
  test(`${largura}px na aba comum do navegador: sem faixa e nada sai do lugar`, async ({ page }) => {
    const { errosDaPagina } = await abrirCobrancas(page, largura);
    await expect(faixa(page)).toHaveCount(0);
    // O Chromium tem a API, mas fora do PWA instalado a barra nunca está visível.
    expect(await page.evaluate(() => (navigator as Navigator & { windowControlsOverlay?: { visible: boolean } }).windowControlsOverlay?.visible ?? false)).toBe(false);
    // Sem margem de barra de título no menu (PC) nem no conteúdo.
    if (largura >= 768) expect(await page.getByRole('menubar').evaluate((no) => getComputedStyle(no).paddingTop)).toBe('0px');
    expect(await page.getByRole('heading', { level: 1 }).first().evaluate((no) => {
      for (let el = no.parentElement; el; el = el.parentElement) if (parseFloat(getComputedStyle(el).paddingTop) >= 33) return true;
      return false;
    })).toBe(false);
    expect(errosDaPagina).toEqual([]);
  });
}
