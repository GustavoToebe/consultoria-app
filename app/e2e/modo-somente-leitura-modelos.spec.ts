import { expect, test, type Page } from '@playwright/test';

import type { Receita } from '../src/api/tipos';
import { erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso } from './api-falsa';
import { MODELO, ROTAS_DO_PLANEJAMENTO } from './sem-faixa-vazia/dados-b/planejamento';

/**
 * Modo somente leitura (Frente 4, `docs/planos/modo-somente-leitura.md`), passo 3: a visualização dos modelos de treino
 * (semana e dia), da receita de séries e da metodologia em `/treinador/planejamento/modelo/:id`. O modelo salvo inteiro,
 * com o selo "Somente leitura" para quem vê e para quem edita, nenhum controle de escrita e nenhum selo de visibilidade
 * (modelo não tem rascunho × publicado nem PDF); "Editar" só com MODELO_ALTERAR, e leva ao `…/editar`. Só dados fictícios
 * (os modelos do teste-guarda "sem faixa vazia").
 */

const SO_VER = [...PERMISSOES_TREINADOR, 'MODELO_LER', 'BIBLIOTECA_LER'];
const EDITA = [...SO_VER, 'MODELO_ALTERAR'];

// Fora o refresh da sessão (a API falsa o recusa ao abrir).
const escritas = (pedidos: PedidoFalso[]) => pedidos.filter((p) => p.metodo !== 'GET' && !p.caminho.startsWith('/auth/')).map((p) => `${p.metodo} ${p.caminho}`);

async function abrir(page: Page, permissoes: string[], modelo: Receita) {
  const api = await simularApi(page, { ...(await sessao(page, TREINADOR, { permissoes })), ...ROTAS_DO_PLANEJAMENTO });
  await page.goto(`/treinador/planejamento/modelo/${modelo.id}`);
  await expect(page.getByRole('heading', { level: 1, name: modelo.nome })).toBeVisible();
  await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
  return api;
}

/** Nada de escrita: nem campo, alça, ⋯, adicionar, excluir, salvar, aplicar, validar ou desfazer. */
async function semEscrita(page: Page) {
  await expect(page.getByRole('textbox')).toHaveCount(0);
  for (const nome of [/^Adicionar/, /^Excluir/, /^Mais ações/, /^Arrastar/, /^Salvar/, /^Aplicar/, /^Validar/, /^Desfazer/, /^Editar nome/, /^Colar/]) {
    await expect(page.getByRole('button', { name: nome })).toHaveCount(0);
  }
  // Modelo não tem versão publicada nem PDF.
  for (const texto of ['O aluno ainda não vê', 'Alterações não publicadas']) await expect(page.getByText(texto, { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^PDF/ })).toHaveCount(0);
}

/** O exercício na estrutura do editor (14/12): na lista empilhada abre pelo "Ver <nome>"; em duas colunas, o 1º já está no centro. */
async function abrirExercicio(page: Page, nome: string) {
  const ver = page.getByRole('button', { name: `Ver ${nome}`, exact: true });
  if (await ver.count()) await ver.click();
  await expect(page.getByText(nome, { exact: true }).first()).toBeVisible();
}

for (const largura of [390, 1280]) {
  test.describe(`visualização do modelo em ${largura}px`, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: largura, height: 900 }); });

    test('semana de treino, quem só vê: as sessões, os exercícios e as séries, sem "Editar" nem escrita', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, SO_VER, MODELO.PLANO_TREINO);
      await expect(page.getByRole('link', { name: 'Planejamento' }).first()).toBeVisible();
      // A descrição da folha do modelo e o cartão do plano sem a linha do período (modelo não tem).
      await expect(page.getByText('Modelo fictício do teste-guarda.', { exact: true })).toBeVisible();
      // A Configuração do plano abre recolhida, com a metodologia no resumo.
      await expect(page.getByText(/Metodologia: Metodologia de teste/)).toBeVisible();
      await expect(page.getByText('Período', { exact: true })).toHaveCount(0);
      await expect(page.getByRole('tab', { name: /Peito e tríceps/ })).toHaveAttribute('aria-selected', 'true');
      await abrirExercicio(page, 'Supino reto com barra');
      await expect(page.getByText(/· Peito · /).first()).toBeVisible();
      await page.getByRole('button', { name: /^Série 2 · WS/ }).click();
      await expect(page.getByTestId('serie-aberta-leitura').getByRole('group', { name: 'Esforço' }).getByText(/\b1 RIR\b/)).toBeVisible();
      await page.getByRole('tab', { name: /Costas e bíceps/ }).click();
      await expect(page.getByText('Remada curvada', { exact: true }).first()).toBeVisible();

      await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
      await semEscrita(page);
      // "Ver como o aluno" abre a prévia da semana.
      await page.getByRole('button', { name: 'Ver como o aluno', exact: true }).click();
      const previa = page.getByRole('dialog', { name: 'Ver como o aluno' });
      await expect(previa).toBeVisible();
      await previa.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(previa).toHaveCount(0);
      expect(escritas(pedidos)).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('semana de treino, quem edita: o mesmo selo; recarregar fica na visualização e "Editar" leva ao …/editar', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, EDITA, MODELO.PLANO_TREINO);
      await expect(page.getByText('Supino reto com barra', { exact: true }).first()).toBeVisible();
      await page.reload();
      await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/treinador/planejamento/modelo/${MODELO.PLANO_TREINO.id}$`));
      expect(escritas(pedidos)).toEqual([]);
      await page.getByRole('button', { name: 'Editar', exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/treinador/planejamento/modelo/${MODELO.PLANO_TREINO.id}/editar$`));
      await expect(page.getByRole('button', { name: 'Salvar modelo' }).first()).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test('dia de treino: a sessão sem as abas, e "Editar" para quem edita', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, EDITA, MODELO.SESSAO_TREINO);
      await expect(page.getByRole('tab')).toHaveCount(0);
      await expect(page.getByText('Supino reto com barra', { exact: true }).first()).toBeVisible();
      await expect(page.getByRole('button', { name: 'Editar', exact: true })).toBeVisible();
      await semEscrita(page);
      expect(escritas(pedidos)).toEqual([]);
      await page.getByRole('button', { name: 'Editar', exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/treinador/planejamento/modelo/${MODELO.SESSAO_TREINO.id}/editar$`));
      expect(errosDaPagina).toEqual([]);
    });

    test('receita de séries: a tabela das séries só para ler e "Ver como o aluno"', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, SO_VER, MODELO.SERIES);
      await expect(page.getByText('Modelo fictício do teste-guarda.', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Série 2 · WS/ })).toBeVisible();
      await expect(page.getByText(/^Esta receita: /)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
      await semEscrita(page);
      await page.getByRole('button', { name: 'Ver como o aluno', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Ver como o aluno' })).toBeVisible();
      expect(escritas(pedidos)).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('metodologia: o geral e as três listas, sem a troca livre do aluno (que grava na hora)', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, SO_VER, MODELO.METODOLOGIA);
      await expect(page.getByText('Instruções fictícias para o aluno ler antes do treino.', { exact: true })).toBeVisible();
      await expect(page.getByText('Rodapé fictício do PDF.', { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: /^Tipos de série · \d+$/ })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Top set', exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Rest pause', exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Superset', exact: true })).toBeVisible();
      await expect(page.getByRole('switch')).toHaveCount(0);
      await expect(page.getByRole('checkbox')).toHaveCount(0);
      // Metodologia não tem "Ver como o aluno" (como no editor).
      await expect(page.getByRole('button', { name: 'Ver como o aluno', exact: true })).toHaveCount(0);
      await semEscrita(page);
      expect(escritas(pedidos)).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test('sem o MODELO_LER: o aviso de sem acesso, sem pedir o modelo', async ({ page }) => {
  const api = await simularApi(page, { ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES_TREINADOR })), ...ROTAS_DO_PLANEJAMENTO });
  await page.goto(`/treinador/planejamento/modelo/${MODELO.PLANO_TREINO.id}`);
  await expect(page.getByText('Sem acesso a esta tela', { exact: true })).toBeVisible();
  expect(api.pedidos.some((p) => p.caminho === `/receitas/${MODELO.PLANO_TREINO.id}`)).toBe(false);
});

test('quem só vê e abre o …/editar do modelo cai na visualização (D4)', async ({ page }) => {
  await simularApi(page, { ...(await sessao(page, TREINADOR, { permissoes: SO_VER })), ...ROTAS_DO_PLANEJAMENTO });
  await page.goto(`/treinador/planejamento/modelo/${MODELO.SESSAO_TREINO.id}/editar`);
  await expect(page).toHaveURL(new RegExp(`/treinador/planejamento/modelo/${MODELO.SESSAO_TREINO.id}$`));
  await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
});

for (const largura of [390, 1280]) {
  test(`a API devolvendo 404: a mensagem de não encontrado (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: SO_VER })),
      ...ROTAS_DO_PLANEJAMENTO,
      'GET /receitas/{id}': erroApi(404, 'Modelo não encontrado.', 'NAO_ENCONTRADO'),
    });
    await page.goto(`/treinador/planejamento/modelo/${MODELO.PLANO_TREINO.id}`);
    await expect(page.getByText('Modelo não encontrado.')).toBeVisible();
    await expect(page.getByRole('button', { name: /Tentar de novo/ })).toBeVisible();
  });
}
