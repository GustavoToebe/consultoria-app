import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import type { Resposta } from './api-falsa';
import { estadoFinanceiro, rotasDoFinanceiro } from './financeiro-falso';
import { abrirRota, ACESSO_TOTAL } from './sem-faixa-vazia/base';
import { apiDaFicha, ID_DA_FICHA } from './sem-faixa-vazia/dados-a/ficha';

/**
 * Ficha do aluno sem plano ativo (30/12, Gustavo, com print de monitor 16:9): a coluna da esquerda acabava até ~570 px antes da
 * direita e, em 21:9, a do meio até ~820 px. "Prazo de acesso" e "Objetivo e observações" vão para a coluna mais curta. O que
 * sobra é menos que um cartão. Dados fictícios.
 */
const API = apiDaFicha();
const FICHA = (API[`GET /alunos/${ID_DA_FICHA}`] as Resposta & { corpo: AlunoDetalhe }).corpo;
const SOBRA_MAXIMA = 240;

async function abrir(page: Page, largura: number, recolhido: boolean) {
  await abrirRota(page, {
    arquivo: 'treinador/alunos/[id]', nome: 'ficha', caminho: `/treinador/alunos/${ID_DA_FICHA}?aba=ficha`, preparar: fixarHoje, pronta: /./,
    eu: { permissoes: [...ACESSO_TOTAL, 'CONTRATO_ALTERAR', 'REGRA_ATENCAO_ALTERAR'] },
    api: {
      ...API, ...rotasDoFinanceiro(estadoFinanceiro({ contratacoes: [], cobrancas: [] })), [`GET /alunos/${ID_DA_FICHA}/cuidados`]: { corpo: [] },
      [`GET /alunos/${ID_DA_FICHA}/liberacoes-medicas`]: { corpo: { arquivoHabilitado: true, liberacoes: [] } },
      [`GET /alunos/${ID_DA_FICHA}`]: { corpo: { ...FICHA, observacoes: null, instagram: null } },
    },
  }, { largura, altura: 900, nome: `${largura}` }, recolhido);
}

/** Onde cada coluna acaba (a base do último cartão), da esquerda para a direita. */
const fins = (page: Page) => page.evaluate(() => [...document.querySelector('[data-colunas-livres]')!.children]
  .map((c) => Math.max(...[...c.querySelectorAll('[data-testid="cartao"]')].map((x) => x.getBoundingClientRect().bottom))));
const xDe = async (page: Page, titulo: string) => Math.round((await page.getByRole('heading', { name: titulo, exact: true }).boundingBox())!.x);

for (const [largura, recolhido] of [[1280, true], [1366, true], [1366, false], [2560, false], [3440, false]] as const) {
  test(`sem plano ativo, as colunas terminam perto uma da outra (${largura}, menu ${recolhido ? 'recolhido' : 'aberto'})`, async ({ page }) => {
    await abrir(page, largura, recolhido);
    await expect(page.getByRole('heading', { name: 'Prazo de acesso', exact: true })).toBeVisible();
    await expect(async () => {
      const f = await fins(page);
      expect(Math.max(...f) - Math.min(...f)).toBeLessThanOrEqual(SOBRA_MAXIMA);
    }).toPass({ timeout: 10_000 });
    // Quem desce para a coluna do Plano contratado: o Prazo; em três colunas (2560 e 3440), o Objetivo, porque o cartão de Cuidados
    // de saúde é mais alto que o antigo de lesões e o Prazo embaixo dele passaria da sobra (31/12).
    expect(await xDe(page, largura >= 2560 ? 'Objetivo e observações' : 'Prazo de acesso')).toBe(await xDe(page, 'Plano contratado'));
  });
}

test('trocar de aba e voltar: o cartão já abre no lugar, sem mudar de coluna à vista', async ({ page }) => {
  await abrir(page, 1366, true);
  await expect.poll(async () => (await xDe(page, 'Prazo de acesso')) === (await xDe(page, 'Plano contratado')), { timeout: 10_000 }).toBe(true);
  await page.getByRole('tab', { name: 'Resumo', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Prazo de acesso', exact: true })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Ficha do aluno', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Prazo de acesso', exact: true })).toBeVisible();
  expect(await xDe(page, 'Prazo de acesso')).toBe(await xDe(page, 'Plano contratado'));
});
