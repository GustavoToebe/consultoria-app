import { expect, test, type Locator, type Page } from '@playwright/test';

import { simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';
import {
  CHAVE_PIX_FALSA, estadoFinanceiro, FORMAS_COM_PIX, RECEBIMENTO_CONFIGURADO, rotasDoFinanceiro, sessaoComFinanceiro, type EstadoFinanceiro,
} from './financeiro-falso';

/**
 * Aba Recebimento › cartão da InfinitePay (11/12, pedido do Gustavo): o cartão vai até a base da coluna junto com as laterais,
 * o estado num selo à direita do título, a configuração em três passos numerados e o "Como funciona" (a `ui/ListaComIcones` do
 * "Quem recebe e por onde") no fim. A API Key nunca é `type=password`. Nenhuma regra, campo ou valor salvo muda.
 * `E2E_CAPTURAS=<pasta>` grava as capturas (fora do repositório). Só dados fictícios; a chave é de mentira.
 */
const CHAVE_FICTICIA = 'chave-ficticia-0123456789';
const CAPTURAS = process.env.E2E_CAPTURAS;
const COMO_FUNCIONA = [
  'O aluno paga por Pix ou cartão num link da InfinitePay.',
  'O dinheiro cai direto na sua conta InfinitePay.',
  'O app não recebe nem guarda dinheiro.',
  'Enquanto não configurar, você segue registrando os pagamentos à mão.',
];

async function abrir(page: Page, estado: EstadoFinanceiro, tema: 'CLARO' | 'ESCURO' | 'AREIA' = 'CLARO') {
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  await fixarHoje(page);
  const api = await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estado) });
  await page.goto('/treinador/financeiro?aba=recebimento');
  await expect(page.getByRole('tab', { name: 'Recebimento', selected: true })).toBeVisible();
  await expect(page.getByRole('switch', { name: 'InfinitePay' })).toBeVisible();
  return api;
}

const cartaoCom = (page: Page, titulo: string) =>
  page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) });
const cartaoDaInfinitePay = (page: Page) => cartaoCom(page, 'Recebimento online pela InfinitePay');

async function caixa(alvo: Locator) {
  const c = await alvo.boundingBox();
  if (!c) throw new Error('elemento sem caixa');
  return c;
}

/** O fim (base) dos três cartões das colunas: formas, InfinitePay e "O que o aluno vê". */
async function fimDasColunas(page: Page) {
  return Promise.all(['Formas de recebimento', 'Recebimento online pela InfinitePay', 'O que o aluno vê'].map(async (t) => {
    const c = await caixa(cartaoCom(page, t));
    return { x: c.x, fim: c.y + c.height };
  }));
}

async function capturar(page: Page, nome: string) {
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/${nome}.png`, fullPage: true });
}

for (const [largura, altura] of [[1366, 768], [2560, 1080], [390, 844]] as const) {
  test(`${largura} px: selo "Ainda não configurado", os três passos, o "Como funciona" e a chave sem type=password`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    const { errosDaPagina } = await abrir(page, estadoFinanceiro());
    const cartao = cartaoDaInfinitePay(page);
    if (largura === 390) await page.getByRole('button', { name: /^Integrações externas/ }).click();

    // O estado num selo à direita do título, na linha dele.
    const selo = cartao.getByText('Ainda não configurado', { exact: true });
    await expect(selo).toBeVisible();
    const titulo = await caixa(cartao.getByRole('heading', { name: 'Recebimento online pela InfinitePay' }));
    const caixaDoSelo = await caixa(selo);
    if (largura > 390) {
      expect(caixaDoSelo.x).toBeGreaterThan(titulo.x + titulo.width);
      expect(Math.abs(caixaDoSelo.y + caixaDoSelo.height / 2 - (titulo.y + titulo.height / 2))).toBeLessThan(12);
    }

    // Três passos numerados, na ordem: InfiniteTag, API Key (opcional), Parcelamento no cartão.
    const passos = cartao.getByRole('heading', { level: 4 });
    await expect(passos).toHaveText(['InfiniteTag', 'API Key (opcional)', 'Parcelamento no cartão']);
    // A frase da chave logo embaixo do campo; o motivo do "Você" junto do parcelamento.
    const campoDaChave = page.getByLabel('API Key (opcional)', { exact: true });
    const frase = cartao.getByText('Sem a chave o link pode ser pago mais de uma vez e não vence; com a chave o link vale para um pagamento e 30 dias.');
    const doCampo = await caixa(campoDaChave);
    expect((await caixa(frase)).y - (doCampo.y + doCampo.height)).toBeLessThan(24);
    await expect(cartao.getByText('Precisa da chave de API para valer.')).toBeVisible();

    // "Como funciona" no fim do cartão, na lista com ícones (quatro itens).
    await expect(cartao.getByText('Como funciona', { exact: true })).toBeVisible();
    const lista = cartao.getByRole('list').filter({ hasText: COMO_FUNCIONA[0] });
    await expect(lista.getByRole('listitem')).toHaveText(COMO_FUNCIONA);
    const fimDaLista = await caixa(lista);
    const doCartao = await caixa(cartao);
    expect(doCartao.y + doCartao.height - (fimDaLista.y + fimDaLista.height)).toBeLessThanOrEqual(32);
    if (largura === 2560) {
      // Cartão largo: as quatro regras lado a lado.
      const ys = await Promise.all(COMO_FUNCIONA.map(async (t) => (await caixa(lista.getByText(t))).y));
      expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(2);
    }

    // A API Key é texto com máscara, nunca campo de senha (o navegador a confundia com a senha do login), também com o olho aberto.
    await expect(campoDaChave).not.toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: 'Mostrar API Key (opcional)' }).click();
    await expect(campoDaChave).not.toHaveAttribute('type', 'password');
    expect(await page.locator('input[type="password"]').count()).toBe(0);

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await capturar(page, `infinitepay-nao-configurado-${largura}`);
    expect(errosDaPagina).toEqual([]);
  });
}

test('selo "Configurado" em verde com a chave gravada; o passo 2 mostra a chave configurada e a frase dela', async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1080 });
  await abrir(page, estadoFinanceiro({ recebimento: { ...RECEBIMENTO_CONFIGURADO } }));
  const cartao = cartaoDaInfinitePay(page);
  await expect(cartao.getByText('Configurado', { exact: true })).toBeVisible();
  await expect(cartao.getByText('Ainda não configurado', { exact: true })).toHaveCount(0);
  await expect(cartao.getByRole('heading', { level: 4 })).toHaveText(['InfiniteTag', 'API Key', 'Parcelamento no cartão']);
  await expect(cartao.getByText('Chave configurada', { exact: true })).toBeVisible();
  await expect(cartao.getByText(/^Sem a chave o link pode ser pago/)).toBeVisible();
  // Com a chave, "Você" vale e não há motivo de desabilitado.
  await expect(cartao.getByRole('radio', { name: 'Você' })).toBeEnabled();
  await expect(cartao.getByText('Precisa da chave de API para valer.')).toHaveCount(0);
  await expect(cartao.getByText('Como funciona', { exact: true })).toBeVisible();
});

test('salvar InfiniteTag e API Key como hoje: o PUT leva as duas e o selo vira "Configurado"', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const estado = estadoFinanceiro();
  const { pedidos, errosDaPagina } = await abrir(page, estado);
  await page.getByLabel('InfiniteTag', { exact: true }).fill('$Treino.Exemplo');
  await page.getByLabel('API Key (opcional)', { exact: true }).pressSequentially(CHAVE_FICTICIA);
  await page.getByRole('button', { name: 'Salvar alterações do recebimento' }).click();
  await expect(page.getByText('Alterações salvas.')).toBeVisible();
  const salvar = pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/financeiro/recebimento-online');
  expect(salvar?.corpo).toEqual({ infiniteTag: 'treino.exemplo', versao: null, jurosDoParcelamento: 'ALUNO', apiKey: CHAVE_FICTICIA });
  await expect(cartaoDaInfinitePay(page).getByText('Configurado', { exact: true })).toBeVisible();
  // A chave é só de escrita: nada dela volta à página.
  expect(await page.content()).not.toContain(CHAVE_FICTICIA);
  expect(errosDaPagina).toEqual([]);
});

test('parcelamento: sem a chave o "Você" fica desabilitado com o motivo; com uma chave válida digitada, vale e vai no PUT', async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1080 });
  const { pedidos } = await abrir(page, estadoFinanceiro());
  const cartao = cartaoDaInfinitePay(page);
  const voce = cartao.getByRole('radio', { name: 'Você' });
  await expect(voce).toBeDisabled();
  await expect(cartao.getByText('Precisa da chave de API para valer.')).toBeVisible();

  await page.getByLabel('InfiniteTag', { exact: true }).fill('treino.exemplo');
  await page.getByLabel('API Key (opcional)', { exact: true }).pressSequentially(CHAVE_FICTICIA);
  await expect(voce).toBeEnabled();
  await voce.click();
  await page.getByRole('button', { name: 'Salvar alterações do recebimento' }).click();
  await expect(page.getByText('Alterações salvas.')).toBeVisible();
  const salvar = pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/financeiro/recebimento-online');
  expect(salvar?.corpo).toMatchObject({ jurosDoParcelamento: 'TREINADOR', apiKey: CHAVE_FICTICIA });
});

for (const tema of ['CLARO', 'ESCURO', 'AREIA'] as const) for (const [largura, altura] of [[1920, 1080], [2560, 1080]] as const) {
  test(`${largura} px (${tema}): as três colunas terminam juntas e o "Como funciona" encosta na base do cartão`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    await abrir(page, estadoFinanceiro(), tema);
    await expect.poll(async () => {
      const fins = (await fimDasColunas(page)).map((c) => c.fim);
      return Math.max(...fins) - Math.min(...fins);
    }).toBeLessThanOrEqual(24);
    const colunas = await fimDasColunas(page);
    expect(colunas[0].x).toBeLessThan(colunas[1].x);
    expect(colunas[1].x).toBeLessThan(colunas[2].x);
    await capturar(page, `recebimento-${largura}-${tema.toLowerCase()}`);
  });
}

// Com o Pix gravado a coluna das formas é a mais alta: as outras duas esticam até ela.
test('2560 px com o Pix gravado (formas mais altas): as três colunas terminam juntas', async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1080 });
  await abrir(page, estadoFinanceiro({ formas: structuredClone(FORMAS_COM_PIX), chavePixGuardada: CHAVE_PIX_FALSA }));
  await expect.poll(async () => {
    const fins = (await fimDasColunas(page)).map((c) => c.fim);
    return Math.max(...fins) - Math.min(...fins);
  }).toBeLessThanOrEqual(24);
  await capturar(page, 'recebimento-2560-com-pix');
});
