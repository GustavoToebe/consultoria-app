import { expect, test, type Locator, type Page } from '@playwright/test';

import { simularApi } from './api-falsa';
import { fixarHoje } from './aluno';
import { CHAVE_PIX_FALSA, estadoFinanceiro, FORMAS_COM_PIX, rotasDoFinanceiro, sessaoComFinanceiro, type EstadoFinanceiro } from './financeiro-falso';
import { caixaParada } from './layoutEstavel';

/**
 * Aba Recebimento › "Formas de recebimento" (11/12, complemento do pedido do Gustavo): o cartão estica até a base do meio, a sobra se divide igualmente entre as formas (cada linha com o conteúdo no meio, os interruptores e o
 * "Sempre ligado" na mesma coluna) e o rodapé "Ligadas agora" resume ao vivo o que está ligado, com selos que levam à linha.
 * "O que o aluno vê" tem a altura do conteúdo (22/12), sem vazio antes das notas. Nenhuma regra ou valor salvo muda.
 * Só dados fictícios.
 */
async function abrir(page: Page, estado: EstadoFinanceiro) {
  await fixarHoje(page);
  const api = await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estado) });
  await page.goto('/treinador/financeiro?aba=recebimento');
  await expect(page.getByRole('switch', { name: 'InfinitePay' })).toBeVisible();
  return api;
}

const cartaoCom = (page: Page, titulo: string) =>
  page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) });
const resumo = (page: Page) => page.getByRole('list', { name: 'Ligadas agora:' });

async function caixa(alvo: Locator) {
  const c = await caixaParada(alvo);
  if (!c) throw new Error('elemento sem caixa');
  return c;
}

const TITULOS_DAS_COLUNAS = ['Formas de recebimento', 'Recebimento online pela InfinitePay', 'O que o aluno vê'];

for (const [largura, altura] of [[1366, 768], [2560, 1080]] as const) for (const comPix of [false, true]) {
  test(`${largura} px${comPix ? ', com o Pix gravado' : ''}: as formas vão até a base do meio, com o rodapé nela; trocar a situação da prévia não mexe nelas`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    const { errosDaPagina } = await abrir(page, comPix ? estadoFinanceiro({ formas: structuredClone(FORMAS_COM_PIX), chavePixGuardada: CHAVE_PIX_FALSA }) : estadoFinanceiro());
    const cartoes = await Promise.all(TITULOS_DAS_COLUNAS.map((t) => caixa(cartaoCom(page, t))));
    if (largura === 1366) {
      // Abaixo da faixa larga a aba é uma coluna só: os três cartões um embaixo do outro, na mesma largura (nada a esticar).
      expect(Math.max(...cartoes.map((c) => c.x)) - Math.min(...cartoes.map((c) => c.x))).toBeLessThan(2);
      expect(Math.max(...cartoes.map((c) => c.width)) - Math.min(...cartoes.map((c) => c.width))).toBeLessThan(2);
    } else {
      // Regra 4.10: as formas esticam até o fim do meio; a InfinitePay (15/12) e a prévia (22/12, pedido do Gustavo) têm a altura do
      // conteúdo (a diferença fica no fim da coluna). A prévia muda de altura com a situação e não estica as formas.
      const fim = async (t: string) => { const c = await caixa(cartaoCom(page, t)); return c.y + c.height; };
      await expect.poll(async () => (await fim(TITULOS_DAS_COLUNAS[1])) <= (await fim(TITULOS_DAS_COLUNAS[0])) + 1).toBe(true);
      const antes = await caixa(cartaoCom(page, TITULOS_DAS_COLUNAS[0]));
      await page.getByRole('radio', { name: 'Acesso pausado', exact: true }).click();
      await expect(page.getByRole('img', { name: /^Prévia, Acesso pausado:/ })).toBeVisible();
      expect(await caixa(cartaoCom(page, TITULOS_DAS_COLUNAS[0]))).toEqual(antes);
      await page.getByRole('radio', { name: 'A vencer', exact: true }).click();
      // Lado a lado, da esquerda para a direita (medidos de novo: os de cima saíram do 1º quadro, antes de as colunas assentarem).
      const lado = await Promise.all(TITULOS_DAS_COLUNAS.map((t) => caixa(cartaoCom(page, t))));
      expect(lado[0].x + lado[0].width).toBeLessThan(lado[1].x);
      expect(lado[1].x + lado[1].width).toBeLessThan(lado[2].x);
      // O rodapé das formas e as notas da prévia encostam na base dos seus cartões (o recuo do cartão e nada mais).
      const formas = await caixa(cartaoCom(page, 'Formas de recebimento'));
      const doResumo = await caixa(resumo(page));
      expect(formas.y + formas.height - (doResumo.y + doResumo.height)).toBeLessThanOrEqual(32);
      const previa = cartaoCom(page, 'O que o aluno vê');
      const daPrevia = await caixa(previa);
      const nota = await caixa(previa.getByText('O app não recebe nem guarda dinheiro.', { exact: true }));
      expect(daPrevia.y + daPrevia.height - (nota.y + nota.height)).toBeLessThanOrEqual(32);
      // A sobra se divide igualmente: cada forma ganha a mesma altura a mais que o próprio conteúdo (a 2 px), nas quatro.
      const sobras = await Promise.all([
        ...['InfinitePay', 'Link de pagamento próprio', 'Pix copia e cola'].map((n) => page.getByRole('switch', { name: n })),
        cartaoCom(page, 'Formas de recebimento').getByText('Sempre ligado', { exact: true }),
      ].map(async (dentro) => {
        const linha = dentro.locator('xpath=ancestor::div[@tabindex="-1"][1]');
        return (await caixa(linha.locator('xpath=..'))).height - (await caixa(linha)).height;
      }));
      expect(Math.max(...sobras) - Math.min(...sobras), `sobras: ${sobras.map(Math.round).join(', ')}`).toBeLessThan(2);
    }
    expect(errosDaPagina).toEqual([]);
  });
}

test('"Ligadas agora" muda ao ligar e desligar cada forma, com o que falta em cada uma', async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1080 });
  await abrir(page, estadoFinanceiro());
  const botoes = resumo(page).getByRole('button');
  // Padrão: InfinitePay ligada sem a InfiniteTag salva e o Manual (sempre ligado).
  await expect(botoes).toHaveText(['InfinitePay · falta a InfiniteTag', 'Manual']);

  await page.getByRole('switch', { name: 'Link de pagamento próprio' }).click();
  await expect(botoes).toHaveText(['InfinitePay · falta a InfiniteTag', 'Link de pagamento próprio', 'Manual']);
  await page.getByRole('switch', { name: 'Pix copia e cola' }).click();
  await expect(botoes).toHaveText(['InfinitePay · falta a InfiniteTag', 'Link de pagamento próprio', 'Pix copia e cola · falta a chave Pix', 'Manual']);
  await page.getByRole('switch', { name: 'InfinitePay' }).click();
  await expect(botoes).toHaveText(['Link de pagamento próprio', 'Pix copia e cola · falta a chave Pix', 'Manual']);
  await page.getByRole('switch', { name: 'Link de pagamento próprio' }).click();
  await page.getByRole('switch', { name: 'Pix copia e cola' }).click();
  await expect(botoes).toHaveText(['Manual']);
  // Descartar volta o resumo ao gravado.
  await page.getByRole('button', { name: /^Descartar/ }).click();
  await expect(botoes).toHaveText(['InfinitePay · falta a InfiniteTag', 'Manual']);
});

test('com o Pix gravado, o Pix aparece sem "falta"; clicar num selo rola até a linha da forma e leva o foco a ela', async ({ page }) => {
  // Janela baixa (2560 × 720): o cartão das formas, com os dados do Pix abertos, passa da dobra.
  await page.setViewportSize({ width: 2560, height: 720 });
  await abrir(page, estadoFinanceiro({ formas: structuredClone(FORMAS_COM_PIX), chavePixGuardada: CHAVE_PIX_FALSA }));
  const botoes = resumo(page).getByRole('button');
  await expect(botoes).toContainText(['Pix copia e cola']);
  await expect(resumo(page).getByRole('button', { name: 'Pix copia e cola', exact: true })).toBeVisible();

  // O resumo fica na base do cartão (abaixo da dobra com o Pix aberto): chegar a ele tira a InfinitePay da tela.
  await resumo(page).scrollIntoViewIfNeeded();
  const interruptor = page.getByRole('switch', { name: 'InfinitePay' });
  await expect(interruptor).not.toBeInViewport();
  await resumo(page).getByRole('button', { name: /^InfinitePay/ }).click();
  await expect(interruptor).toBeInViewport();
  // O foco vai para a linha (quem usa o teclado continua dela): o interruptor da InfinitePay está dentro do elemento focado.
  expect(await interruptor.evaluate((el) => !!document.activeElement && document.activeElement !== document.body && document.activeElement.contains(el))).toBe(true);
});

for (const [largura, altura] of [[1366, 768], [2560, 1080], [390, 844]] as const) {
  test(`${largura} px: os interruptores e o "Sempre ligado" na mesma coluna (a 2 px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    await abrir(page, estadoFinanceiro({ formas: structuredClone(FORMAS_COM_PIX), chavePixGuardada: CHAVE_PIX_FALSA }));
    // As colunas saem da largura medida depois do primeiro desenho: medir de novo até as caixas serem todas do mesmo arranjo.
    await expect(async () => {
      const interruptores = await Promise.all(['InfinitePay', 'Link de pagamento próprio', 'Pix copia e cola'].map((n) => caixa(page.getByRole('switch', { name: n }))));
      const esquerdas = interruptores.map((c) => c.x);
      expect(Math.max(...esquerdas) - Math.min(...esquerdas)).toBeLessThanOrEqual(2);
      const direita = interruptores[0].x + interruptores[0].width;
      const sempre = await caixa(cartaoCom(page, 'Formas de recebimento').getByText('Sempre ligado', { exact: true }));
      // O selo é mais largo que o interruptor: os dois encostam na mesma borda direita da coluna dos controles.
      const seloDoManual = await caixa(cartaoCom(page, 'Formas de recebimento').getByText('Sempre ligado', { exact: true }).locator('xpath=..'));
      expect(Math.abs(seloDoManual.x + seloDoManual.width - direita)).toBeLessThanOrEqual(2);
      expect(sempre.width).toBeGreaterThan(0);
    }).toPass();
  });
}

test('390 px: com as quatro formas ligadas, os selos de "Ligadas agora" quebram linha e ficam dentro do cartão', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrir(page, estadoFinanceiro());
  await page.getByRole('switch', { name: 'Link de pagamento próprio' }).click();
  await page.getByRole('switch', { name: 'Pix copia e cola' }).click();
  const botoes = resumo(page).getByRole('button');
  await expect(botoes).toHaveCount(4);
  const cartao = await caixa(cartaoCom(page, 'Formas de recebimento'));
  for (const botao of await botoes.all()) {
    const selo = await caixa(botao);
    expect(selo.x).toBeGreaterThanOrEqual(cartao.x);
    expect(selo.x + selo.width).toBeLessThanOrEqual(cartao.x + cartao.width);
  }
});
