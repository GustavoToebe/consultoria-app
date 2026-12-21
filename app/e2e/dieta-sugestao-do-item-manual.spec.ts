import { expect, test, type Page } from '@playwright/test';

import type { Alimento, ConteudoDieta, ItemDieta, PlanoDetalhe } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Item manual conferido na biblioteca (A2 do bloco 7): ao abrir um item manual cujo nome coincide com alimentos da
 * biblioteca, a caixa "Existe na sua biblioteca" sugere até 3 e "Usar este alimento" liga o item (kcal e macros vêm da
 * biblioteca). Item manual sem coincidência não mostra a caixa. Só dados fictícios.
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000000e1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000e2';
const ARROZ_ID = 'f0000000-0000-4000-8000-0000000000e3';

const alimento = (id: string, nome: string): Alimento => ({
  id, nome, baseQuantidade: 100, baseUnidade: 'g', kcal: 130, proteina: 2.5, carboidrato: 28, gordura: 0.3,
  gramasPorUnidade: null, fonte: null, origem: 'CONSULTORIA', fatorCorrecao: null, fatorCoccao: null, grupo: null,
});

const manual = (uid: string, nome: string): ItemDieta => ({ uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', kcal: null, proteina: null, carboidrato: null, gordura: null, fibra: null, manual: true });
const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, variacoes: [], suplementacao: [], ergogenicos: null,
  refeicoes: [{ uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'aa', rotulo: 'A', itens: [manual('m1', 'Arroz fictício'), manual('m2', 'Prato sem igual')] }] }],
};
const DETALHE = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: null, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [],
} as unknown as PlanoDetalhe<ConteudoDieta>;

async function abrir(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: largura >= 1280 ? 900 : 844 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [alimento(ARROZ_ID, 'Arroz fictício cozido'), alimento('f2', 'Arroz fictício integral'), alimento('f3', 'Feijão fictício')] },
    'GET /alimentos/fatores': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
    [`PUT /planos-dieta/${PLANO_ID}/rascunho`]: (pedido, route) => route.fulfill({ json: {
      ...DETALHE, rascunho: (pedido.corpo as { conteudo: ConteudoDieta }).conteudo, plano: { ...DETALHE.plano, versao: DETALHE.plano.versao + 1 },
    } }),
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)1 refeiç/ })).toBeVisible();
  const fechada = page.getByRole('button', { name: '12:00 · Almoço, fechado' });
  if (await fechada.count()) await fechada.click();
  return api;
}

for (const largura of [1280, 390]) {
  test(`item manual com nome parecido com a biblioteca sugere o alimento e "Usar este alimento" liga o item (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, largura);
    await page.getByRole('button', { name: /^Arroz fictício, / }).click();
    const aberto = page.getByRole('region', { name: 'Editando Arroz fictício' });
    const caixa = aberto.getByTestId('sugestoes-da-biblioteca');
    await expect(caixa).toBeVisible();
    // O feijão não bate com "arroz fictício": só os dois alimentos de "arroz fictício", o de nome mais curto primeiro.
    await expect(caixa.getByTestId('sugestao-da-biblioteca')).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await caixa.getByRole('button', { name: 'Usar este alimento: Arroz fictício cozido' }).click();
    await expect(aberto.getByTestId('sugestoes-da-biblioteca')).toHaveCount(0);

    await page.getByRole('button', { name: /^Salvar/ }).first().click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBeGreaterThan(0);
    const enviado = api.pedidos.filter((p) => p.metodo === 'PUT').at(-1)!.corpo as { conteudo: ConteudoDieta };
    const itens = enviado.conteudo.refeicoes[0].opcoes[0].itens;
    expect(itens[0]).toMatchObject({ alimentoId: ARROZ_ID, manual: false });
    // O outro item manual segue manual e sem kcal inventada.
    expect(itens[1]).toMatchObject({ alimentoId: null, manual: true, kcal: null });
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('item manual sem nada parecido na biblioteca não mostra a caixa de sugestões', async ({ page }) => {
  await abrir(page, 1280);
  await page.getByRole('button', { name: /^Prato sem igual, / }).click();
  const aberto = page.getByRole('region', { name: 'Editando Prato sem igual' });
  await expect(aberto).toBeVisible();
  await expect(aberto.getByTestId('sugestoes-da-biblioteca')).toHaveCount(0);
});
