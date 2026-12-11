import { expect, test, type Page } from '@playwright/test';

import type { Receita } from '../src/api/tipos';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { BIBLIOTECA, conteudoDoPlano } from './editor-inspetor.dados';

/**
 * Editor do modelo de treino no padrão do treino do aluno (10/12):
 * - os três painéis (lista de exercícios, "Adicionar próximo exercício" e resumo da sessão) recolhem e expandem pelo
 *   botão, com as mesmas chaves `editor:*` do treino do aluno, lembradas no aparelho;
 * - o botão da validação no topo ("Sem pendências" / "N pendências"), não mais na linha das Sessões; com pendência, o
 *   toque leva ao primeiro campo marcado. Nada vai ao servidor (modelo não se valida nem se publica).
 * Só dados fictícios.
 */
const MODELO_ID = 'm0000000-0000-4000-8000-0000000000c7';
const TODOS = ['editor:lista-de-exercicios', 'editor:adicionar-exercicio', 'editor:resumo-da-sessao'];

async function abrir(page: Page, largura: number, o: { comProblema?: boolean; paineis?: string[] } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  if (o.paineis) await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ paineisRecolhidos: p })), [TREINADOR.id, o.paineis] as const);
  const modelo: Receita = { id: MODELO_ID, tipo: 'PLANO_TREINO', origem: 'CONSULTORIA', nome: 'Semana fictícia', descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo: conteudoDoPlano(!!o.comProblema) };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'MODELO_APLICAR', 'ALUNO_LER', 'TREINO_ALTERAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /receitas': { corpo: [] },
    [`GET /receitas/${MODELO_ID}`]: (_p, route) => json(route, modelo),
  });
  await page.goto(`/treinador/planejamento/modelo/${MODELO_ID}/editar`);
  await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
  return api;
}

const botao = (page: Page, nome: string) => page.getByRole('button', { name: nome, exact: true });
const largura = async (page: Page, id: string) => (await page.locator(`#${id}`).boundingBox())!.width;
const preferencias = (page: Page) => page.evaluate((id) => localStorage.getItem(`treinos:${id}:preferencias`) ?? '', TREINADOR.id);
const validacao = (page: Page) => page.getByTestId('botao-da-validacao');

test('painéis do modelo: recolher e expandir os três; o editor fica com o espaço; lembrado depois de recarregar (1920)', async ({ page }) => {
  const api = await abrir(page, 1920);
  await expect(page.getByTestId('coluna-resumo-sessao')).toBeVisible();
  const inicial = await largura(page, 'inspetor-do-exercicio');

  await botao(page, 'Recolher lista de exercícios').click();
  await expect(botao(page, 'Expandir lista de exercícios')).toBeFocused();
  await expect(page.getByRole('group', { name: 'Lista de exercícios recolhida' })).toBeVisible();
  await expect.poll(() => largura(page, 'inspetor-do-exercicio')).toBeGreaterThan(inicial + 150);

  await botao(page, 'Recolher resumo da sessão').click();
  await expect(page.getByRole('group', { name: 'Resumo da sessão recolhido' })).toBeVisible();

  await botao(page, 'Expandir lista de exercícios').click();
  await botao(page, 'Recolher opções de adicionar').click();
  await expect(page.getByText('Adicionar próximo exercício', { exact: true })).toHaveCount(0);
  await expect(botao(page, 'Adicionar')).toBeVisible();
  await botao(page, 'Recolher lista de exercícios').click();

  // As mesmas chaves do treino do aluno, lembradas no aparelho.
  for (const chave of TODOS) await expect.poll(() => preferencias(page)).toContain(chave);
  await page.reload();
  await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
  await expect(botao(page, 'Expandir lista de exercícios')).toBeVisible();
  await expect(botao(page, 'Expandir resumo da sessão')).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('validação no topo: "Sem pendências" fora da linha das Sessões; o toque não chama o servidor (1280)', async ({ page }) => {
  const api = await abrir(page, 1280);
  await expect(validacao(page)).toHaveText('Sem pendências');
  await expect(validacao(page)).toHaveCount(1);
  await expect(page.getByRole('toolbar', { name: 'Ações do editor' }).getByTestId('botao-da-validacao')).toHaveCount(1);
  await validacao(page).click();
  // A validação local (a mesma que liga as marcas nos campos) abre o cartão do resultado.
  await expect(page.getByText('Resultado da validação', { exact: true })).toBeVisible();
  expect(api.pedidos.filter((p) => p.metodo !== 'GET' && p.caminho !== '/auth/refresh')).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('validação com pendência: "N pendências" leva ao primeiro campo marcado (1280)', async ({ page }) => {
  const api = await abrir(page, 1280, { comProblema: true });
  await expect(validacao(page)).toHaveText(/^\d+ pendências?$/);
  await validacao(page).click();
  await expect(page.locator(':focus')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('Resultado da validação', { exact: true })).toBeVisible();
  expect(api.pedidos.filter((p) => p.metodo !== 'GET' && p.caminho !== '/auth/refresh')).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('celular (390): a validação na barra fixa; nada recolhe, nem com a preferência guardada', async ({ page }) => {
  const api = await abrir(page, 390, { paineis: TODOS });
  await expect(page.locator('#barra-do-editor').getByTestId('botao-da-validacao')).toBeVisible();
  await expect(page.locator('#barra-do-editor').getByTestId('indicador-de-salvamento')).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Recolher|Expandir) (lista de exercícios|opções de adicionar|resumo da sessão)$/ })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(api.errosDaPagina).toEqual([]);
});
