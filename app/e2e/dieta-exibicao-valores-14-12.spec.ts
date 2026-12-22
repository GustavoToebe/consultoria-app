import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ExibicaoValores, ItemDieta, PlanoDetalhe, VersaoDetalhe } from '../src/api/tipos';
import { sessaoDeAluno } from './aluno';
import { erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { tocarNaBarra } from './barra-do-editor-apoio';

/**
 * O que o aluno vê dos valores da dieta (D1 de 14/12, `ConteudoDieta.exibicaoValores`): "Tudo" (ausente), "Sem kcal" (macros
 * e fibra ficam) e "Só quantidades" (só alimentos e quantidades, sem totais nem aviso de itens sem valor). A tela do aluno e
 * a prévia "Ver como o aluno" seguem o modo; o editor do treinador mostra tudo e diz o modo no resumo da configuração.
 * Nada de kcal no texto nem no nome acessível. 390 e 1280 px. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PLANO_ID = 'p0000000-0000-4000-8000-000000014121';
const ALUNO_ID = 'a0000000-0000-4000-8000-000000014122';

const item = (uid: string, nome: string, valores: [number | null, number, number, number | null], fibra: number | null = null): ItemDieta => ({
  uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', fibra, manual: true,
  kcal: valores[0], proteina: valores[1], carboidrato: valores[2], gordura: valores[3],
});

// Nenhum item da opção A tem gordura: a gordura do total fica "—" e o aviso de itens sem valor aparece no "Tudo" e no
// "Sem kcal" (o aviso é do total sem valor; a soma de só uma parte dos itens é o "(parcial)" junto do número).
const conteudo = (exibicaoValores?: ExibicaoValores): ConteudoDieta => ({
  objetivo: null, dataInicio: null, profissional: null, aguaLitros: null, variacoes: [], observacoes: null, orientacoes: [], suplementacao: [], ergogenicos: null,
  ...(exibicaoValores ? { exibicaoValores } : {}),
  refeicoes: [
    { uid: 'cafe', nome: 'Café da manhã', horario: '07:00', observacao: null, modoDePreparo: null, opcoes: [
      { uid: 'ca', rotulo: 'A', itens: [item('i1', 'Pão fictício', [130, 5, 24, null], 2), item('i2', 'Ovo fictício', [146, 13, 0.6, null])] },
      { uid: 'cb', rotulo: 'B', itens: [item('i3', 'Iogurte fictício', [90, 8, 10, 2])] },
    ] },
    { uid: 'almoco', nome: 'Almoço', horario: '12:30', observacao: null, modoDePreparo: null, opcoes: [
      { uid: 'aa', rotulo: 'A', itens: [item('i4', 'Arroz fictício', [192, 3.8, 42, null], 2.4)] },
    ] },
  ],
});

const versao = (exibicao?: ExibicaoValores): VersaoDetalhe<ConteudoDieta> => ({
  id: 'd0000000-0000-4000-8000-000000014123', planoId: PLANO_ID, numero: 1, titulo: 'Dieta fictícia',
  inicio: '2026-12-01', fim: '2026-12-31', publicadoEm: '2026-12-01T12:00:00Z', conteudo: conteudo(exibicao),
});

const detalhe = (exibicao?: ExibicaoValores): PlanoDetalhe<ConteudoDieta> => ({
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: conteudo(exibicao),
  versoes: [{ id: 'v0000000-0000-4000-8000-000000014124', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
});

/** Texto visível e nomes acessíveis (aria-label) da área, para conferir que nenhuma kcal vaza. */
async function textoEAcessivel(page: Page, seletor = 'body') {
  return page.locator(seletor).first().evaluate((raiz) => [
    (raiz as HTMLElement).innerText,
    ...[...raiz.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label') ?? ''),
  ].join('\n'));
}

async function abrirDietaDoAluno(page: Page, exibicao?: ExibicaoValores) {
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/dieta': { corpo: { dieta: versao(exibicao) } },
    'GET /aluno/pesos': { corpo: [] },
  });
  await page.goto('/aluno/dieta');
  await expect(page.getByText('Ovo fictício').first()).toBeVisible({ timeout: 30_000 });
  return api;
}

async function abrirEditor(page: Page, exibicao?: ExibicaoValores) {
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
    'GET /alimentos/fatores': { corpo: [] },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: detalhe(exibicao) },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await expect(page.getByRole('button', { name: /Configuração do plano/ })).toBeVisible({ timeout: 30_000 });
  return api;
}

for (const largura of [390, 1280]) {
  test.describe(`${largura}px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: largura, height: largura <= 390 ? 844 : 900 });
    });

    test('aluno, "Tudo" (sem o campo): kcal, macros, total do dia e o aviso de itens sem valor, como sempre', async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrirDietaDoAluno(page);
      await expect(page.getByText('Total do dia', { exact: true })).toBeVisible();
      expect(await textoEAcessivel(page)).toMatch(/kcal/);
      await expect(page.getByText('Há itens sem valor nutricional informado; o total não os soma.')).toBeVisible();
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('aluno, "Sem kcal": nenhuma kcal (texto, abas, total, leitor); macros, fibra e o total ficam', async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrirDietaDoAluno(page, 'SEM_KCAL');
      await expect(page.getByText('Total do dia', { exact: true })).toBeVisible();
      await expect(page.getByText(/g de proteína/).first()).toBeVisible();
      await expect(page.getByText(/Fibra/).first()).toBeVisible();
      expect(await textoEAcessivel(page)).not.toMatch(/kcal|calorias/i);
      // A gordura falta em todos: o aviso olha os macros (a kcal está em todos e não pesa).
      await expect(page.getByText('Há itens sem valor nutricional informado; o total não os soma.')).toBeVisible();
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('aluno, "Só quantidades": só alimentos e quantidades, sem totais, macros, fibra nem aviso', async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrirDietaDoAluno(page, 'SO_QUANTIDADES');
      await expect(page.getByText('Arroz fictício').first()).toBeVisible();
      await expect(page.getByLabel('Quantidade: 100 g').first()).toBeAttached();
      await expect(page.getByText('Total do dia', { exact: true })).toHaveCount(0);
      await expect(page.getByText('Há itens sem valor nutricional informado; o total não os soma.')).toHaveCount(0);
      await expect(page.getByText('Há itens sem valor informado.')).toHaveCount(0);
      expect(await textoEAcessivel(page)).not.toMatch(/kcal|calorias|proteína|carboidrato|gordura|fibra|Total:/i);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('aluno: falha ao carregar a dieta mostra o erro, sem valores', async ({ page }) => {
      const { naoTratadas } = await simularApi(page, {
        ...(await sessaoDeAluno(page)),
        'GET /aluno/dieta': erroApi(500, 'Erro interno.', 'ERRO_INTERNO'),
        'GET /aluno/pesos': { corpo: [] },
      });
      await page.goto('/aluno/dieta');
      await expect(page.getByRole('button', { name: /Tentar de novo/ }).first()).toBeVisible({ timeout: 30_000 });
      expect(await textoEAcessivel(page)).not.toMatch(/kcal/);
      expect(naoTratadas).toEqual([]);
    });

    test('editor: mostra tudo, o resumo diz o modo e a escolha muda a prévia do aluno', async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrirEditor(page, 'SEM_KCAL');
      // O modo gravado aparece no resumo da configuração, mesmo recolhida; o editor continua com a kcal.
      const chip = (modo: string) => page.getByTestId('resumo-da-configuracao').getByRole('img', { name: `O que o aluno vê: ${modo}`, exact: true });
      await expect(chip('sem kcal')).toBeVisible();
      expect(await textoEAcessivel(page)).toMatch(/kcal/);

      await page.getByRole('button', { name: /Configuração do plano/ }).click();
      const escolha = page.getByRole('radiogroup', { name: 'O que o aluno vê' });
      await expect(escolha).toBeVisible();
      await escolha.getByRole('radio', { name: 'Só quantidades' }).click();
      await expect(page.getByText('Só os alimentos e as quantidades. Vale também no PDF.', { exact: true })).toBeVisible();

      await tocarNaBarra(page, 'Ver como o aluno');
      const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
      await expect(folha.getByText('Arroz fictício').first()).toBeVisible();
      await expect(folha.getByText('Total do dia', { exact: true })).toHaveCount(0);
      expect(await textoEAcessivel(page, '[role="dialog"]')).not.toMatch(/kcal|proteína|fibra/i);
      await folha.getByRole('button', { name: 'Fechar', exact: true }).click();

      // Recolhida de novo, o chip diz o modo escolhido.
      await escolha.getByRole('radio', { name: 'Tudo' }).click();
      await page.getByRole('button', { name: /Configuração do plano/ }).click();
      await expect(chip('tudo')).toBeVisible();
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}
