import { expect, test, type Page } from '@playwright/test';

import type { PainelTreinador } from '../src/api/tipos';
import { fixarHoje, sessaoDeAluno } from './aluno';
import { ALUNO, erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * "Instalar o app" (plano de 14/12, D8 / W1-A): cartão no Início do treinador (abaixo do Próximo passo), item fixo no rodapé
 * do menu lateral, Início do aluno e convite; "Agora não" por 30 dias; passos do Safari no iPhone e no Mac; aluno no Android
 * com `androidApkUrl` levado ao APK; "App instalado ✓" no `appinstalled`. O Playwright não instala PWA: o
 * `beforeinstallprompt` e o `appinstalled` são disparados à mão. API simulada, só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const captura = (nome: string) => (process.env.CAPTURAS ? `${process.env.CAPTURAS}/${nome}` : test.info().outputPath(nome));
const CHAVE = 'treinos:instalarApp:dispensadoEm';
const DIA = 24 * 60 * 60 * 1000;
const APK = 'https://overtraining.app/apk/overtraining-ficticio.apk';
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const UA_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

const PAINEL: PainelTreinador = {
  atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 1,
  alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [],
  pastasARenovar: 0, pastasParaRenovar: [], alunosSemPastaComPeriodo: 0, alunosSemRegistroTotal: 0, alunosSemAcesso: 0, alunosInativos: 0,
  sessoesConcluidas7Dias: 0,
};

const cartao = (page: Page) => page.getByTestId('cartao-instalar-pwa');

/** O navegador oferece a instalação (Chrome/Edge): o evento com `prompt` e a escolha aceita. */
async function oferecerInstalacao(page: Page) {
  await page.evaluate(() => {
    const evento = new Event('beforeinstallprompt', { cancelable: true });
    Object.assign(evento, { prompt: () => Promise.resolve(), userChoice: Promise.resolve({ outcome: 'accepted' }) });
    window.dispatchEvent(evento);
  });
}

async function inicioDoTreinador(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES_TREINADOR })),
    'GET /painel': { corpo: PAINEL },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
  });
  await page.goto('/treinador');
  await expect(page.getByRole('heading', { name: 'Início', level: 1 })).toBeVisible();
  return api;
}

async function inicioDoAluno(page: Page, largura: number, configuracao?: object) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    ...(await sessao(page, ALUNO)),
    ...(configuracao ? { 'GET /publico/configuracao': { corpo: { verificacaoHumana: false, siteKey: '', cadastroAberto: false, ...configuracao } } } : {}),
  });
  await page.goto('/aluno');
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  return api;
}

for (const largura of [390, 1280]) {
  test(`Início do treinador: cartão abaixo do Próximo passo, instalar e "App instalado ✓" (${largura} px)`, async ({ page }) => {
    const { errosDaPagina } = await inicioDoTreinador(page, largura);
    // Sem o evento do navegador (Chromium headless) não há como instalar: nada aparece.
    await expect(cartao(page)).toHaveCount(0);

    await oferecerInstalacao(page);
    await expect(cartao(page)).toBeVisible();
    await expect(cartao(page).getByRole('heading', { name: 'Instalar o app', exact: true })).toBeVisible();
    // O cartão fica depois do Próximo passo (ou dos Primeiros passos, que ocupam o lugar dele no primeiro acesso).
    const passo = await caixaParada(page.getByTestId('proximo-passo'));
    if (passo) expect((await caixaParada(cartao(page)))!.y).toBeGreaterThan(passo.y);
    // "Instalar app" é secundário: o único primário da área segue sendo o do Próximo passo.
    await expect(cartao(page).getByRole('button', { name: 'Instalar app', exact: true })).toBeVisible();
    await page.screenshot({ path: captura(`instalar-inicio-treinador-${largura}.png`), fullPage: true });

    await cartao(page).getByRole('button', { name: 'Instalar app', exact: true }).click();
    await expect(cartao(page)).toHaveCount(0);
    await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    await expect(page.getByText('App instalado ✓')).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`"Agora não" esconde o cartão por 30 dias; depois de 31 ele volta (${largura} px)`, async ({ page }) => {
    await inicioDoTreinador(page, largura);
    await oferecerInstalacao(page);
    await cartao(page).getByRole('button', { name: 'Agora não instalar o app' }).click();
    await expect(cartao(page)).toHaveCount(0);
    expect(await page.evaluate((k) => localStorage.getItem(k), CHAVE)).toMatch(/^\d+$/);

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Início', level: 1 })).toBeVisible();
    await oferecerInstalacao(page);
    await expect(cartao(page)).toHaveCount(0);
    // No PC o item fixo do menu continua lá: é o caminho de volta.
    if (largura >= 768) await expect(page.getByRole('button', { name: 'Instalar o app', exact: true })).toBeVisible();

    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [CHAVE, String(Date.now() - 31 * DIA)] as const);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Início', level: 1 })).toBeVisible();
    await oferecerInstalacao(page);
    await expect(cartao(page)).toBeVisible();
  });

  test(`Início do aluno na web: cartão depois do corpo, com o Hoje na primeira tela (${largura} px)`, async ({ page }) => {
    const { errosDaPagina } = await inicioDoAluno(page, largura);
    await oferecerInstalacao(page);
    await expect(cartao(page)).toBeVisible();
    await expect(page.getByText('Hoje', { exact: true }).first()).toBeInViewport();
    await page.screenshot({ path: captura(`instalar-inicio-aluno-${largura}.png`), fullPage: true });
    expect(errosDaPagina).toEqual([]);
  });

  test(`convite do aluno: cartão abaixo do formulário (${largura} px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await simularApi(page);
    await page.goto('/convite');
    await expect(page.getByRole('heading', { name: 'Convite de aluno', level: 1 })).toBeVisible();
    await oferecerInstalacao(page);
    await expect(cartao(page)).toBeVisible();
    await expect(cartao(page).getByRole('button', { name: 'Agora não instalar o app' })).toBeVisible();
    await page.screenshot({ path: captura(`instalar-convite-${largura}.png`), fullPage: true });
  });
}

test('menu lateral do treinador (1280): item fixo no rodapé, aberto e minimizado; some depois de instalado', async ({ page }) => {
  await inicioDoTreinador(page, 1280);
  await expect(page.getByRole('button', { name: 'Instalar o app', exact: true })).toHaveCount(0);
  await oferecerInstalacao(page);
  const item = page.getByRole('button', { name: 'Instalar o app', exact: true });
  await expect(item).toBeVisible();
  // Acima da conta, no rodapé fixo.
  const conta = await caixaParada(page.getByRole('button', { name: /^Conta de / }));
  expect((await caixaParada(item))!.y).toBeLessThan(conta!.y);
  await page.screenshot({ path: captura('instalar-menu-1280-aberto.png') });

  await page.getByRole('button', { name: 'Recolher barra lateral' }).click();
  await expect(item).toBeVisible();
  await item.focus();
  await page.screenshot({ path: captura('instalar-menu-1280-minimizado.png') });
  await page.getByRole('button', { name: 'Expandir barra lateral' }).click();

  await item.click();
  await expect(item).toHaveCount(0);
});

test.describe('Safari no iPhone', () => {
  test.use({ userAgent: UA_IPHONE, hasTouch: true });

  test('Início do aluno (390): os passos do Compartilhar no cartão, sem botão de instalar', async ({ page }) => {
    await inicioDoAluno(page, 390);
    await expect(cartao(page).getByRole('heading', { name: 'Instalar no iPhone ou iPad' })).toBeVisible();
    await expect(cartao(page).getByText('Escolha "Adicionar à Tela de Início".')).toBeVisible();
    await expect(cartao(page).getByRole('button', { name: 'Instalar app', exact: true })).toHaveCount(0);
    await page.screenshot({ path: captura('instalar-iphone-390.png'), fullPage: true });
  });
});

test.describe('Safari no Mac', () => {
  test.use({ userAgent: UA_MAC });

  test('treinador (1280): o item do menu abre os passos do "Adicionar ao Dock" numa folha', async ({ page }) => {
    await inicioDoTreinador(page, 1280);
    await expect(cartao(page).getByRole('heading', { name: 'Instalar no Mac' })).toBeVisible();
    await page.getByRole('button', { name: 'Instalar o app', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Instalar no Mac' });
    await expect(folha).toBeVisible();
    await expect(folha.getByText('Escolha "Adicionar ao Dock".')).toBeVisible();
    await page.screenshot({ path: captura('instalar-mac-1280-folha.png') });
    await folha.getByRole('button', { name: 'Entendi' }).click();
    await expect(folha).toBeHidden();
  });
});

test.describe('aluno no Android', () => {
  test.use({ userAgent: UA_ANDROID, hasTouch: true, isMobile: true });

  test('com androidApkUrl: Início e convite levam ao APK e não oferecem o PWA (390)', async ({ page }) => {
    await inicioDoAluno(page, 390, { androidApkUrl: APK });
    await oferecerInstalacao(page);
    await expect(cartao(page).getByRole('heading', { name: 'App para Android' })).toBeVisible();
    await expect(cartao(page).getByRole('button', { name: 'Baixar app Android' })).toBeVisible();
    await expect(cartao(page).getByRole('button', { name: 'Instalar app', exact: true })).toHaveCount(0);
    await page.screenshot({ path: captura('instalar-android-apk-390.png'), fullPage: true });
  });

  test('convite com androidApkUrl: download do APK (390)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await simularApi(page, { 'GET /publico/configuracao': { corpo: { verificacaoHumana: false, siteKey: '', cadastroAberto: false, androidApkUrl: APK } } });
    await page.goto('/convite');
    await expect(cartao(page).getByRole('button', { name: 'Baixar app Android' })).toBeVisible();
  });

  test('sem androidApkUrl (a API ainda não manda) ou com a configuração em erro: o PWA de sempre (390)', async ({ page }) => {
    await inicioDoAluno(page, 390, {});
    await oferecerInstalacao(page);
    await expect(cartao(page).getByRole('button', { name: 'Instalar app', exact: true })).toBeVisible();
  });

  test('configuração pública em erro: segue o PWA, sem travar o Início (390)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await fixarHoje(page);
    await simularApi(page, { ...(await sessaoDeAluno(page)), ...(await sessao(page, ALUNO)), 'GET /publico/configuracao': erroApi(500, 'Falha.') });
    await page.goto('/aluno');
    await expect(page.getByText('Hoje', { exact: true }).first()).toBeVisible();
    await oferecerInstalacao(page);
    await expect(cartao(page).getByRole('button', { name: 'Instalar app', exact: true })).toBeVisible();
  });
});

for (const tema of ['ESCURO', 'AREIA'] as const) {
  test(`tema ${tema}: cartão no Início do treinador (1280)`, async ({ page }) => {
    await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
    await inicioDoTreinador(page, 1280);
    await oferecerInstalacao(page);
    await expect(cartao(page)).toBeVisible();
    await page.screenshot({ path: captura(`instalar-inicio-treinador-1280-${tema.toLowerCase()}.png`) });
  });
}
