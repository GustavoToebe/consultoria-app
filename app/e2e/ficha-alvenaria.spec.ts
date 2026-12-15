import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import type { Resposta } from './api-falsa';
import { abrirRota, ACESSO_TOTAL, RESOLUCOES } from './sem-faixa-vazia/base';
import { apiDaFicha, ID_DA_FICHA } from './sem-faixa-vazia/dados-a/ficha';
import type { RotaDoPainel } from './sem-faixa-vazia/tipos';
import { maiorVazioNosCartoes } from './sem-faixa-vazia/vazio-nos-cartoes';

/**
 * Texto B (14/12): na ficha do aluno a alvenaria pela altura medida deixa as colunas terminarem o mais perto possível e só
 * essa sobra estica o último cartão das mais curtas (15/12): as colunas acabam juntas e nenhum cartão fica com mais de
 * 120 px vazios por dentro; "Objetivo e observações" mostra qual é o padrão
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

for (const largura of [1920, 2560, 3440]) {
  test(`Ficha do aluno em ${largura}: colunas terminando juntas e nenhum cartão com área vazia grande por dentro`, async ({ page }) => {
    await abrir(page, 'ficha', largura);
    const objetivo = page.getByTestId('ficha-dados-objetivo');
    await expect(objetivo.getByText('Objetivo e observações')).toBeVisible();
    await expect(objetivo).toHaveCSS('opacity', '1');
    await page.waitForLoadState('networkidle');
    // As colunas assentam depois de os cartões trazerem os dados (`assentar`): espera a base comum.
    await expect.poll(async () => { const b = await basesDasColunas(page, 'ficha-dados'); return b.length >= 2 ? Math.max(...b) - Math.min(...b) : -1; })
      .toBeGreaterThanOrEqual(0);
    await expect.poll(async () => { const b = await basesDasColunas(page, 'ficha-dados'); return Math.max(...b) - Math.min(...b); }).toBeLessThanOrEqual(2);
    const vazio = await maiorVazioNosCartoes(page, '[data-testid^="ficha-dados-"] [data-testid="cartao"]');
    expect(vazio.vazio, `vazio interno em ${vazio.cartao}`).toBeLessThanOrEqual(120);
  });
}

test('Objetivo e observações: o padrão da meta escrito, a observação longa em 4 linhas com "Ver mais" e o "Editar" do cartão', async ({ page }) => {
  await abrir(page, 'ficha', 1920, { metaDoPeso: null, observacoes: LONGA });
  const objetivo = page.getByTestId('ficha-dados-objetivo');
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

test('observação curta: sem "Ver mais"', async ({ page }) => {
  await abrir(page, 'ficha', 1920);
  await expect(page.getByTestId('ficha-dados-objetivo').getByText('Prefere treinar de manhã.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ver mais' })).toHaveCount(0);
});

for (const [aba, prefixo] of [['evolucao', 'ficha-evolucao'], ['acompanhamento', 'ficha-acompanhamento']] as const) {
  test(`${aba} em 2560: alvenaria sem cartão esticado com área vazia por dentro`, async ({ page }) => {
    await abrir(page, aba, 2560);
    await expect.poll(async () => (await basesDasColunas(page, prefixo)).length).toBeGreaterThanOrEqual(2);
    await page.waitForLoadState('networkidle');
    const vazio = await maiorVazioNosCartoes(page, `[data-testid^="${prefixo}-"] [data-testid="cartao"]`);
    expect(vazio.vazio, `vazio interno em ${vazio.cartao}`).toBeLessThanOrEqual(120);
    await expect.poll(async () => { const b = await basesDasColunas(page, prefixo); return Math.max(...b) - Math.min(...b); }).toBeLessThanOrEqual(2);
  });
}
