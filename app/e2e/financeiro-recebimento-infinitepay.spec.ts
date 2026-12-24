import { expect, test, type Locator, type Page } from '@playwright/test';

import { ITENS_DA_CHAVE_DO_RECEBIMENTO, TEXTO_JUROS_DO_PARCELAMENTO } from '../src/dominio/financeiro';
import { simularApi, TREINADOR } from './api-falsa';
import { caixaParada, conferirLayoutEstavel, esperarAssentar } from './layoutEstavel';
import { maiorVazioNosCartoes, VAZIO_MAXIMO_NO_CARTAO } from './sem-faixa-vazia/vazio-nos-cartoes';
import { fixarHoje } from './aluno';
import {
  estadoFinanceiro, RECEBIMENTO_CONFIGURADO, rotasDoFinanceiro, sessaoComFinanceiro, type EstadoFinanceiro,
} from './financeiro-falso';

/**
 * Aba Recebimento › cartão da InfinitePay (11/12, pedido do Gustavo; altura do conteúdo em 15/12): o estado num selo à direita
 * do título, a configuração em três passos numerados e o "Como funciona" (a `ui/ListaComIcones` do "Quem recebe e por onde")
 * logo depois deles, sem faixa vazia; a diferença para as colunas laterais fica no fim da coluna (regra 4.10). A API Key nunca
 * é `type=password`. Nenhuma regra, campo ou valor salvo muda.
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
const CHIP_DA_CHAVE = 'precisa da API Key';

async function caixa(alvo: Locator) {
  const c = await caixaParada(alvo);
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
    // Com e sem a chave numa lista com ícones logo embaixo do campo; o motivo do "Você" é o chip ao lado do título do passo 3.
    const campoDaChave = page.getByLabel('API Key (opcional)', { exact: true });
    const daChave = cartao.getByRole('list').filter({ hasText: ITENS_DA_CHAVE_DO_RECEBIMENTO[0] });
    await expect(daChave.getByRole('listitem')).toHaveText([...ITENS_DA_CHAVE_DO_RECEBIMENTO]);
    const doCampo = await caixa(campoDaChave);
    expect((await caixa(daChave)).y - (doCampo.y + doCampo.height)).toBeLessThan(24);
    const chip = cartao.getByText(CHIP_DA_CHAVE, { exact: true });
    await expect(chip).toBeVisible();
    if (largura > 390) {
      // Ao lado do título do passo 3, na linha dele (no celular o chip pode descer para a linha de baixo).
      const tituloDoPasso3 = await caixa(cartao.getByRole('heading', { name: 'Parcelamento no cartão', level: 4 }));
      const doChip = await caixa(chip);
      expect(doChip.x).toBeGreaterThan(tituloDoPasso3.x + tituloDoPasso3.width);
      expect(Math.abs(doChip.y + doChip.height / 2 - (tituloDoPasso3.y + tituloDoPasso3.height / 2))).toBeLessThan(12);
    }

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
  await expect(cartao.getByText(ITENS_DA_CHAVE_DO_RECEBIMENTO[0], { exact: true })).toBeVisible();
  // Com a chave, "Você" vale e não há motivo de desabilitado.
  await expect(cartao.getByRole('radio', { name: 'Você' })).toBeEnabled();
  await expect(cartao.getByText(CHIP_DA_CHAVE, { exact: true })).toHaveCount(0);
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
  await expect(cartao.getByText(CHIP_DA_CHAVE, { exact: true })).toBeVisible();
  // Só a explicação da opção escolhida, embaixo do seletor.
  await expect(cartao.getByText(TEXTO_JUROS_DO_PARCELAMENTO[0], { exact: true })).toBeVisible();
  await expect(cartao.getByText(TEXTO_JUROS_DO_PARCELAMENTO[1], { exact: true })).toHaveCount(0);

  await page.getByLabel('InfiniteTag', { exact: true }).fill('treino.exemplo');
  await page.getByLabel('API Key (opcional)', { exact: true }).pressSequentially(CHAVE_FICTICIA);
  await expect(voce).toBeEnabled();
  await expect(cartao.getByText(CHIP_DA_CHAVE, { exact: true })).toHaveCount(0);
  await voce.click();
  await expect(cartao.getByText(TEXTO_JUROS_DO_PARCELAMENTO[1], { exact: true })).toBeVisible();
  await expect(cartao.getByText(TEXTO_JUROS_DO_PARCELAMENTO[0], { exact: true })).toHaveCount(0);
  await cartao.getByRole('radio', { name: 'Aluno' }).click();
  await expect(cartao.getByText(TEXTO_JUROS_DO_PARCELAMENTO[0], { exact: true })).toBeVisible();
  await expect(cartao.getByText(TEXTO_JUROS_DO_PARCELAMENTO[1], { exact: true })).toHaveCount(0);
  await voce.click();
  await page.getByRole('button', { name: 'Salvar alterações do recebimento' }).click();
  await expect(page.getByText('Alterações salvas.')).toBeVisible();
  const salvar = pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/financeiro/recebimento-online');
  expect(salvar?.corpo).toMatchObject({ jurosDoParcelamento: 'TREINADOR', apiKey: CHAVE_FICTICIA });
});


/**
 * Raias dos passos (o contorno de cada grupo lado a lado) e o vazio dentro de cada uma: a base da raia menos o recuo dela menos o
 * fim da última peça (texto, ícone, controle). Empilhado (sem raia), nada.
 */
async function raiasDosPassos(page: Page) {
  return page.evaluate(() => {
    const raias = new Map<HTMLElement, number>();
    for (const passo of document.querySelectorAll<HTMLElement>('[data-testid^="passo-infinitepay-"]')) {
      let raia: HTMLElement | null = passo;
      for (let i = 0; raia && i < 3 && parseFloat(getComputedStyle(raia).borderTopWidth) === 0; i++) raia = raia.parentElement;
      if (!raia || parseFloat(getComputedStyle(raia).borderTopWidth) === 0 || raias.has(raia)) continue;
      const caixa = raia.getBoundingClientRect();
      let fim = caixa.top;
      for (const el of raia.querySelectorAll('*')) {
        if (el.tagName.toLowerCase() !== 'svg' && (el.children.length > 0 || el.closest('svg'))) continue;
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) fim = Math.max(fim, r.bottom);
      }
      raias.set(raia, caixa.bottom - parseFloat(getComputedStyle(raia).paddingBottom) - fim);
    }
    return [...raias].map(([raia, vazio]) => ({ altura: raia.getBoundingClientRect().height, vazio: Math.round(vazio) }));
  });
}

// Teste-guarda (15/12): o cartão tem a altura do conteúdo, sem faixa vazia entre os passos e o "Como funciona"; as raias dos
// passos com a mesma altura e no máximo ~24 px de sobra no fim de cada uma; a diferença para as laterais fica no fim da coluna;
// nada se mexe sozinho e não há rolagem horizontal.
const GUARDA: readonly (readonly [number, number, 'CLARO' | 'ESCURO' | 'AREIA'])[] = [
  [1280, 800, 'CLARO'], [1366, 768, 'CLARO'], [1920, 1080, 'CLARO'], [2560, 1080, 'CLARO'], [3440, 1440, 'CLARO'],
  [1920, 1080, 'ESCURO'], [2560, 1080, 'AREIA'], [3440, 1440, 'ESCURO'],
];
for (const [largura, altura, tema] of GUARDA) {
  test(`${largura} px (${tema}): cartão na altura do conteúdo, "Como funciona" colado aos passos, raias sem vazio`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    const { errosDaPagina } = await abrir(page, estadoFinanceiro(), tema);
    const cartao = cartaoDaInfinitePay(page);
    await esperarAssentar(page, 'css:[data-testid="cartao"]', 3);

    // Do fim dos passos ao "Como funciona": o vão do corpo e o recuo da seção (32), nunca uma faixa vazia.
    const passos = await Promise.all([1, 2, 3].map((n) => caixa(cartao.getByTestId(`passo-infinitepay-${n}`))));
    const fimDosPassos = Math.max(...passos.map((p) => p.y + p.height));
    const comoFunciona = await caixa(cartao.getByText('Como funciona', { exact: true }));
    expect(comoFunciona.y - fimDosPassos).toBeLessThanOrEqual(56);
    // O "Como funciona" fecha o cartão (o recuo e nada mais).
    const lista = await caixa(cartao.getByRole('list').filter({ hasText: COMO_FUNCIONA[0] }));
    const doCartao = await caixa(cartao);
    expect(doCartao.y + doCartao.height - (lista.y + lista.height)).toBeLessThanOrEqual(32);

    // Em 3 raias (uma por passo), a mesma altura; em qualquer arranjo, no máximo ~24 px de sobra no fim de cada raia (o recuo
    // dela fica fora da conta). Em 2, a raia do passo 3 tem a altura do conteúdo, ao lado dos passos 1 e 2 empilhados.
    const raias = await raiasDosPassos(page);
    if (raias.length === 3) expect(Math.max(...raias.map((r) => r.altura)) - Math.min(...raias.map((r) => r.altura))).toBeLessThan(2);
    for (const r of raias) expect(r.vazio, `vazio das raias: ${raias.map((x) => x.vazio).join(', ')}`).toBeLessThanOrEqual(24);
    // E nenhuma área vazia dentro do cartão (a medida do teste-guarda "sem faixa vazia").
    const pior = await maiorVazioNosCartoes(page, '[data-testid="cartao"]');
    expect(pior.vazio, `vazio no cartão: ${pior.cartao}`).toBeLessThanOrEqual(VAZIO_MAXIMO_NO_CARTAO);

    // Três colunas: o cartão não estica até as laterais; a diferença, se houver, fica embaixo dele (fim da coluna).
    const colunas = await fimDasColunas(page);
    if (colunas[1].x > colunas[0].x + 2) expect(colunas[1].fim).toBeLessThanOrEqual(Math.max(colunas[0].fim, colunas[2].fim) + 1);

    await conferirLayoutEstavel(page, 'css:[data-testid="cartao"]');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await capturar(page, `recebimento-${largura}-${tema.toLowerCase()}`);
    expect(errosDaPagina).toEqual([]);
  });
}

test('2560 px com a chave gravada: sem o chip; o passo 3 só com a explicação da opção salva', async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1080 });
  await abrir(page, estadoFinanceiro({ recebimento: { ...RECEBIMENTO_CONFIGURADO } }));
  const cartao = cartaoDaInfinitePay(page);
  await expect(cartao.getByText(CHIP_DA_CHAVE, { exact: true })).toHaveCount(0);
  // Gravado "Aluno": só a explicação dele.
  await expect(cartao.getByText(TEXTO_JUROS_DO_PARCELAMENTO[0], { exact: true })).toBeVisible();
  await expect(cartao.getByText(TEXTO_JUROS_DO_PARCELAMENTO[1], { exact: true })).toHaveCount(0);
  const raias = await raiasDosPassos(page);
  for (const r of raias) expect(r.vazio, `vazio das raias: ${raias.map((x) => x.vazio).join(', ')}`).toBeLessThanOrEqual(24);
});

for (const largura of [390, 1366]) {
  test(`${largura} px: com links de interessados em aberto, trocar a Tag e remover avisam que eles seguem pagáveis`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await abrir(page, estadoFinanceiro({ recebimento: { ...RECEBIMENTO_CONFIGURADO, linksDeInteressadosAbertos: 2 } }));
    const cartao = cartaoDaInfinitePay(page);
    if (largura === 390) await page.getByRole('button', { name: /^Integrações externas/ }).click();
    const aviso = 'Há 2 links de pagamento de interessados em aberto.';
    await expect(cartao.getByText(aviso, { exact: false })).toHaveCount(0);
    await cartao.getByLabel('InfiniteTag', { exact: true }).fill('outra.tag');
    await expect(cartao.getByText(aviso, { exact: false })).toContainText('o valor vai para Pagamentos para conferir');
    await cartao.getByText(aviso, { exact: false }).scrollIntoViewIfNeeded();
    await capturar(page, `infinitepay-links-abertos-tag-${largura}`);
    await cartao.getByRole('button', { name: 'Remover recebimento online' }).click();
    const painel = page.getByRole('alertdialog', { name: 'Remover o recebimento online?' });
    await expect(painel.getByText(aviso, { exact: false })).toContainText('o app não fica sabendo');
    await capturar(page, `infinitepay-links-abertos-remover-${largura}`);
  });
}
