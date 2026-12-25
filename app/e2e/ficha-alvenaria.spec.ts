import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import type { Resposta } from './api-falsa';
import { abrirRota, ACESSO_TOTAL, RESOLUCOES } from './sem-faixa-vazia/base';
import { apiDaFicha, ID_DA_FICHA } from './sem-faixa-vazia/dados-a/ficha';
import type { RotaDoPainel } from './sem-faixa-vazia/tipos';
import { medirColunasQueAcabamCedo } from './sem-faixa-vazia/colunas';
import { maiorVazioNosCartoes } from './sem-faixa-vazia/vazio-nos-cartoes';
import { conferirVaosEntreCartoes, esperarAssentar } from './layoutEstavel';

/**
 * Texto B (14/12, decisões de 15/12): na ficha do aluno nenhum cartão fica com área vazia grande por dentro; o vão entre os
 * cartões da mesma coluna é sempre o padrão e a diferença de altura fica no fim da coluna mais curta (nunca espalhada entre os
 * cartões); só o cartão sozinho numa coluna estica (Evolução e Acompanhamento em alvenaria pela altura medida); "Objetivo e observações" mostra qual é o padrão
 * da meta do peso e corta a observação longa em 4 linhas com "Ver mais". Dados fictícios.
 */
const LONGA = 'Prefere treinar de manhã, antes do trabalho. '.repeat(12).trim();
const API = apiDaFicha();
const FICHA = (API[`GET /alunos/${ID_DA_FICHA}`] as Resposta & { corpo: AlunoDetalhe }).corpo;
const eu = { permissoes: [...ACESSO_TOTAL, 'ALUNO_ANONIMIZAR', 'ALUNO_EXPORTAR', 'CONTRATO_ALTERAR', 'REGISTRO_REAGIR', 'REGRA_ATENCAO_ALTERAR'] };
const rota = (aba: string, ficha: Partial<AlunoDetalhe> = {}): RotaDoPainel => ({
  arquivo: 'treinador/alunos/[id]', nome: aba, caminho: `/treinador/alunos/${ID_DA_FICHA}?aba=${aba}`, preparar: fixarHoje, eu, pronta: /./,
  api: { ...API, [`GET /alunos/${ID_DA_FICHA}`]: { corpo: { ...FICHA, ...ficha } }, 'GET /consultoria': { corpo: { marca: null, versao: 1, diasAtualizacaoPadrao: 30, metaDoPeso: 'REDUZIR' } } },
});

async function abrir(page: Page, aba: string, largura: number, ficha: Partial<AlunoDetalhe> = {}) {
  await abrirRota(page, rota(aba, ficha), RESOLUCOES.find((x) => x.largura === largura) ?? { largura, altura: 1080, nome: `${largura}` }, false);
}

/** A base (px) de cada coluna da alvenaria (`<prefixo>-*`), agrupando as peças pela borda esquerda. */
async function basesDasColunas(page: Page, prefixo: string): Promise<number[]> {
  return page.evaluate((p) => {
    const bases = new Map<number, number>();
    for (const el of document.querySelectorAll<HTMLElement>(`[data-testid^="${p}-"]`)) {
      const r = el.getBoundingClientRect();
      if (r.height < 1) continue;
      const x = Math.round(r.left);
      bases.set(x, Math.max(bases.get(x) ?? 0, r.bottom));
    }
    return [...bases.values()];
  }, prefixo);
}

const cartaoObjetivo = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Objetivo e observações', exact: true }) });

for (const largura of [1280, 1920, 2560, 3440]) {
  test(`Ficha do aluno em ${largura}: nenhuma coluna fora de lugar e nenhum cartão com área vazia grande por dentro`, async ({ page }) => {
    await abrir(page, 'ficha', largura);
    await expect(cartaoObjetivo(page)).toBeVisible();
    await page.waitForLoadState('networkidle');
    // A medida do guarda (as colunas de cartões da ficha são `data-colunas-livres`: podem acabar em alturas diferentes), e
    // nenhum cartão com mais de 120 px vazios.
    await expect(async () => expect(await medirColunasQueAcabamCedo(page)).toEqual([])).toPass({ timeout: 10_000 });
    const vazio = await maiorVazioNosCartoes(page, '[data-testid="cartao"]');
    expect(vazio.vazio, `vazio interno em ${vazio.cartao}`).toBeLessThanOrEqual(120);
  });
}

test('Objetivo e observações: o padrão da meta escrito, a observação longa em 4 linhas com "Ver mais" e o "Editar" do cartão', async ({ page }) => {
  await abrir(page, 'ficha', 1920, { metaDoPeso: null, observacoes: LONGA });
  const objetivo = cartaoObjetivo(page);
  await expect(objetivo.getByText('Padrão da consultoria', { exact: false })).toBeVisible();
  await expect(objetivo.getByText('· Reduzir')).toBeVisible();
  const texto = objetivo.getByText(LONGA);
  const fechada = (await texto.boundingBox())!.height;
  await objetivo.getByRole('button', { name: 'Ver mais' }).click();
  await expect(objetivo.getByRole('button', { name: 'Ver menos' })).toBeVisible();
  expect((await texto.boundingBox())!.height).toBeGreaterThan(fechada + 20);
  await objetivo.getByRole('button', { name: 'Editar objetivo e observações' }).click();
  await expect(page.getByRole('button', { name: 'Salvar', exact: true })).toBeVisible();
});

test('"Não usar IA com os dados de saúde": desligada por padrão e um toque grava na ficha', async ({ page }) => {
  await abrir(page, 'ficha', 1920);
  const opcao = cartaoObjetivo(page).getByRole('switch', { name: 'Não usar IA com os dados de saúde deste aluno' });
  await expect(opcao).not.toBeChecked();
  const pedido = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith(`/alunos/${ID_DA_FICHA}/ia-nos-dados-de-saude`));
  await opcao.click();
  expect((await pedido).postDataJSON()).toEqual({ naoUsar: true });
});

test('observação curta: sem "Ver mais"', async ({ page }) => {
  await abrir(page, 'ficha', 1920);
  await expect(cartaoObjetivo(page).getByText('Prefere treinar de manhã.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ver mais' })).toHaveCount(0);
});

for (const [aba, prefixo] of [['evolucao', 'ficha-evolucao'], ['acompanhamento', 'ficha-acompanhamento']] as const) {
  test(`${aba} em 2560: alvenaria sem cartão esticado com área vazia por dentro e com o vão padrão entre os cartões`, async ({ page }) => {
    await abrir(page, aba, 2560);
    await expect.poll(async () => (await basesDasColunas(page, prefixo)).length).toBeGreaterThanOrEqual(2);
    await page.waitForLoadState('networkidle');
    const vazio = await maiorVazioNosCartoes(page, `[data-testid^="${prefixo}-"] [data-testid="cartao"]`);
    expect(vazio.vazio, `vazio interno em ${vazio.cartao}`).toBeLessThanOrEqual(120);
    // 15/12 (regra do Gustavo, trocada): a diferença fica no fim da coluna, nunca espalhada entre os cartões.
    // A alvenaria reposiciona os cartões conforme os dados chegam: confere os vãos com eles parados.
    await esperarAssentar(page, `${prefixo}-`, 2);
    await conferirVaosEntreCartoes(page, `${prefixo}-`, 24);
  });
}
