import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ItemDieta, PlanoDetalhe } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Editor de dieta › complementos no índice (30/11): em duas colunas, Orientações, Observações, Suplementação e Outros
 * entram no índice depois das refeições, com contagem e pendência, e abrem na coluna do editor com a prévia do aluno
 * minimizável (a mesma preferência do editor de séries); o Total do dia não sai do lugar. No celular, o cartão com abas
 * continua no fim. Só dados fictícios.
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000000d1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000d2';

const item = (uid: string, nome: string): ItemDieta =>
  ({ uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', kcal: 120, proteina: 5, carboidrato: 20, gordura: 2, manual: false });

const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, observacoes: 'Evite frituras.', aguaLitros: null, variacoes: [],
  refeicoes: [
    { uid: 'cafe', nome: 'Café da manhã', horario: '07:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'ca', rotulo: 'A', itens: [item('pao', 'Pão fictício')] }] },
    { uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'aa', rotulo: 'A', itens: [item('arroz', 'Arroz fictício')] }] },
  ],
  orientacoes: [
    { titulo: 'Hidratação', texto: 'Beba água ao longo do dia.' },
    { titulo: 'Preparo', texto: 'Prefira grelhados.' },
    { titulo: 'Trocas', texto: 'Troque arroz por batata.' },
  ],
  suplementacao: [
    { uid: 's1', nome: 'Creatina fictícia', dose: '3 g', horario: 'Manhã', observacao: '', link: null, cupom: null },
    { uid: 's2', nome: 'Whey fictício', dose: '', horario: 'Pós-treino', observacao: '', link: null, cupom: null },
  ],
  ergogenicos: [
    { uid: 'e1', nome: 'Item fictício A', principioAtivo: '', concentracao: '', dose: '1 cápsula', horario: 'Noite', observacao: '', prescricao: '' },
  ],
};

const detalhe = (rascunho: ConteudoDieta): PlanoDetalhe<ConteudoDieta> => ({
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-11-01', fim: '2026-11-30', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-11-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000d4', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }],
});

async function abrir(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: 1000 });
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'ERGOGENICO_LER', 'ERGOGENICO_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
    'GET /ergogenicos': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: detalhe(CONTEUDO) },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}`);
  await expect(page.getByRole('heading', { name: /^Refeições/ })).toBeVisible({ timeout: 30_000 });
}

const indice = (page: Page) => page.getByRole('group', { name: 'Complementos do plano' });

for (const largura of [1280, 1920]) {
  test(`índice: complementos depois das refeições, com contagem e pendência; abrem na coluna do editor (${largura}px)`, async ({ page }) => {
    await abrir(page, largura);
    // Sem a faixa larga no fim da página: os complementos estão no índice.
    await expect(page.getByRole('tab', { name: /^Orientações/ })).toHaveCount(0);
    await expect(indice(page).getByRole('button', { name: 'Orientações, 3 orientações' })).toBeVisible();
    await expect(indice(page).getByRole('button', { name: 'Observações, Com texto' })).toBeVisible();
    await expect(indice(page).getByRole('button', { name: 'Suplementação, 2 suplementos, pendente: falta a dose' })).toBeVisible();
    await expect(indice(page).getByRole('button', { name: 'Outros, 1 item' })).toBeVisible();
    const total = page.getByTestId('coluna-total-dieta');
    const comTotal = largura >= 1920;
    await expect(total).toHaveCount(comTotal ? 1 : 0);

    const sup = indice(page).getByRole('button', { name: /^Suplementação/ });
    await sup.click();
    await expect(sup).toHaveAttribute('aria-current', 'true');
    await expect(page.getByRole('heading', { name: 'Suplementação', exact: true })).toBeVisible();
    await expect(page.getByLabel('Nome do suplemento 1')).toHaveValue('Creatina fictícia');
    // O total não sai do lugar ao escolher um complemento.
    await expect(total).toHaveCount(comTotal ? 1 : 0);

    // Automática abaixo de 1360 px de coluna: a prévia nasce minimizada e abre pelo "Prévia".
    await expect(page.getByRole('region', { name: 'Como o aluno vê' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Mostrar prévia para o aluno' }).click();
    await expect(page.getByRole('region', { name: 'Como o aluno vê' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Minimizar prévia' })).toBeFocused();
    await page.getByRole('button', { name: 'Minimizar prévia' }).click();
    await expect(page.getByRole('region', { name: 'Como o aluno vê' })).toHaveCount(0);

    // De volta a uma refeição pelo índice.
    await page.getByRole('button', { name: /^Refeição 2 de 2: 12:00 · Almoço/ }).click();
    await expect(page.getByRole('heading', { name: 'Suplementação', exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  });

  test(`orientação removida: o Desfazer fica no complemento aberto (${largura}px)`, async ({ page }) => {
    await abrir(page, largura);
    await indice(page).getByRole('button', { name: /^Orientações/ }).click();
    await page.getByRole('button', { name: 'Mais ações de Preparo' }).click();
    await page.getByRole('button', { name: /^Excluir orientação/ }).click();
    await expect(indice(page).getByRole('button', { name: 'Orientações, 2 orientações' })).toBeVisible();
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect(indice(page).getByRole('button', { name: 'Orientações, 3 orientações' })).toBeVisible();
  });
}

test('celular: sem índice, o cartão Complementos com abas fica depois das refeições (390px)', async ({ page }) => {
  await abrir(page, 390);
  await expect(indice(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Complementos' })).toBeVisible();
  await page.getByRole('tab', { name: /^Suplementação/ }).click();
  await expect(page.getByRole('tab', { name: /^Suplementação/ })).toHaveAttribute('aria-selected', 'true');
});
