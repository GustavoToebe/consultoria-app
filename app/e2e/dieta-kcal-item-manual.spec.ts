import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, PlanoDetalhe } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Kcal do item manual (03/12): o treinador preenche P, C e G e deixa a Kcal vazia; o campo mostra a conta dos macros
 * (P×4 + C×4 + G×9, a mesma da Biblioteca), que entra no total da opção e vai no rascunho salvo. Só dados fictícios.
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000000c1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000c2';
const ITEM = 'Item fictício';

const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, variacoes: [], suplementacao: [], ergogenicos: null,
  refeicoes: [{ uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'aa', rotulo: 'A', itens: [
    { uid: 'manual', alimentoId: null, nome: ITEM, quantidade: 1000, unidade: 'g', kcal: null, proteina: null, carboidrato: null, gordura: null, fibra: null, manual: true },
  ] }] }],
};
const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: null, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [],
} as unknown as PlanoDetalhe<ConteudoDieta>;

async function abrir(page: Page) {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript(([id]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), [TREINADOR.id]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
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
  // Os alimentos nascem recolhidos (11/12): abre o item.
  await page.getByRole('button', { name: new RegExp(`^${ITEM}, `) }).click();
  return api;
}

const editor = (page: Page) => page.getByRole('region', { name: `Editando ${ITEM}` });

test('item manual: P, C e G preenchidos e Kcal vazia mostram a kcal dos macros, no campo e no total', async ({ page }) => {
  const api = await abrir(page);
  const aberto = editor(page);
  await expect(aberto).toBeVisible();
  await aberto.getByRole('textbox', { name: /^P \(g\)/ }).fill('50');
  await aberto.getByRole('textbox', { name: /^C \(g\)/ }).fill('50');
  await aberto.getByRole('textbox', { name: /^G \(g\)/ }).fill('50');
  await aberto.getByRole('textbox', { name: /^Fibras \(g\)/ }).fill('50');
  // `CAPTURA=antes|depois` guarda a imagem do PR.
  if (process.env.CAPTURA) await aberto.screenshot({ path: `test-results/kcal-item-manual-${process.env.CAPTURA}.png` });

  const kcal = aberto.getByRole('textbox', { name: 'Kcal', exact: true });
  // 50 × 4 + 50 × 4 + 50 × 9 = 850; a fibra não entra.
  await expect(kcal).toHaveValue('850');
  await expect(page.getByRole('group', { name: 'Total da opção A' })).toContainText('Total da opção A: 850 kcal');

  // Apagar com o Backspace e digitar outra: o campo não reenche 850 no meio (não vira "8509").
  await kcal.click();
  await kcal.press('End');
  await kcal.press('Backspace');
  await kcal.press('Backspace');
  await kcal.press('Backspace');
  await expect(kcal).toHaveValue('');
  await kcal.pressSequentially('900');
  await expect(kcal).toHaveValue('900');
  // A kcal digitada vale: os macros mudam e ela fica.
  await aberto.getByRole('textbox', { name: /^P \(g\)/ }).fill('60');
  await expect(kcal).toHaveValue('900');

  // E vai no rascunho salvo (a API recusa publicar item manual sem kcal).
  await page.getByRole('button', { name: /^Salvar/ }).first().click();
  await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBeGreaterThan(0);
  const enviado = api.pedidos.filter((p) => p.metodo === 'PUT').at(-1)!.corpo as { conteudo: ConteudoDieta };
  expect(enviado.conteudo.refeicoes[0].opcoes[0].itens[0].kcal).toBe(900);
});
