import { expect, test, type Page } from '@playwright/test';

import type { AlunoResumo, PreviaDeImportacao, ResultadoLiberarAcesso } from '../src/api/tipos';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso, type RespostasApi } from './api-falsa';

/**
 * "Colar lista de alunos" (`docs/planos/importacao-e-cadastros-em-massa-09-12.md`): cola nome e e-mail, confere com os
 * alunos, preenche o cadastro pela importação de alunos e libera o acesso; nunca cria aluno; quem veio sem e-mail ganha o
 * link de convite. Só dados fictícios, API simulada. Capturas em `capturas/colar-lista/` (fora do git).
 */
const CAPTURAS = 'capturas/colar-lista';
const id = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const aluno = (n: number, nome: string, extra: Partial<AlunoResumo> = {}): AlunoResumo =>
  ({ id: id(n), nome, ativo: true, temAcesso: false, planoAtivo: null, ultimoRegistro: null, responsavelId: TREINADOR.id, atualizacao: null, ...extra });

const ALUNOS = [aluno(1, 'Ana Fictícia'), aluno(2, 'Bruno Exemplo', { temAcesso: true }), aluno(4, 'Davi Modelo')];
const LISTA = ['ana ficticia; ana@exemplo.com; (45) 99999-0001', 'Bruno Exemplo bruno@exemplo.com', 'Carla Inventada carla@exemplo.com', 'Davi Modelo'].join('\n');

const previa = (novos: number): PreviaDeImportacao =>
  ({ hash: 'h1', linhas: 1, novos, atualizados: 1 - novos, ignorados: 0, comErro: 0, erros: [], errosAlem: 0, amostra: [] });
const liberado = (ids: string[]): ResultadoLiberarAcesso =>
  ({ selecionados: ids.length, liberados: ids.length, jaTinhamAcesso: 0, semEmail: 0, emailEmUso: 0, emailRepetidoNaSelecao: 0, inativosOuDesativados: 0, anonimizados: 0 });

async function abrir(page: Page, largura: number, rotas: RespostasApi = {}, permissoes: string[] = [...PERMISSOES_TREINADOR]) {
  await page.setViewportSize({ width: largura, height: largura < 600 ? 844 : 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes, perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true } })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alunos': { corpo: { itens: ALUNOS, total: ALUNOS.length } },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /tags-de-alunos': { corpo: [] },
    'POST /importacoes/alunos/previa': { corpo: previa(0) },
    'POST /importacoes/alunos': { corpo: { id: 'i1' } },
    'POST /alunos/lote/acesso/liberar': (pedido, route) => json(route, liberado((pedido.corpo as { alunoIds: string[] }).alunoIds)),
    ...rotas,
  });
  await page.goto('/treinador/alunos');
  await page.getByRole('button', { name: 'Colar lista de alunos: preencher e-mails e liberar acesso' }).click();
  return api;
}

const folha = (page: Page) => page.getByRole('dialog', { name: 'Colar lista de alunos' });
const posts = (pedidos: PedidoFalso[], caminho: string) => pedidos.filter((p) => p.metodo === 'POST' && p.caminho === caminho);

async function colarEConferir(page: Page) {
  await folha(page).getByLabel('Lista de alunos').fill(LISTA);
  await folha(page).getByRole('button', { name: 'Conferir a lista' }).click();
  await expect(folha(page).getByText('1 pronto', { exact: false })).toBeVisible();
}

for (const largura of [390, 1280]) {
  test(`cola a lista, confere e libera o acesso de quem casou (${largura})`, async ({ page }) => {
    const api = await abrir(page, largura);
    await colarEConferir(page);
    // Cada linha diz a situação; só a pronta é gravada.
    await expect(folha(page).getByText('Pronto', { exact: true })).toBeVisible();
    await expect(folha(page).getByText('Já tem acesso', { exact: false }).first()).toBeVisible();
    await expect(folha(page).getByText('Sem e-mail: mande o convite')).toBeVisible();
    await page.screenshot({ path: `${CAPTURAS}/conferir-${largura}.png` });

    await folha(page).getByRole('button', { name: 'Atualizar e liberar acesso (1)' }).click();
    await expect(folha(page).getByText('1 cadastro conferido', { exact: false })).toBeVisible();
    expect(posts(api.pedidos, '/importacoes/alunos/previa')).toHaveLength(1);
    expect(posts(api.pedidos, '/importacoes/alunos').map((p) => p.busca.get('hash'))).toEqual(['h1']);
    // Só o aluno que casou e estava pronto vai ao liberar acesso.
    expect(posts(api.pedidos, '/alunos/lote/acesso/liberar').map((p) => p.corpo)).toEqual([{ alunoIds: [id(1)] }]);
    await expect(folha(page).getByRole('button', { name: 'Copiar quem ficou de fora' })).toBeVisible();
    await page.screenshot({ path: `${CAPTURAS}/pronto-${largura}.png` });

    // Quem veio sem e-mail: o link de convite (o aluno informa o e-mail ao abrir).
    await folha(page).getByRole('button', { name: 'Gerar links de convite (1)' }).click();
    await expect(page.getByText('Gerar convites de acesso?')).toBeVisible();
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('se o servidor fosse criar aluno novo, nada é gravado', async ({ page }) => {
  const api = await abrir(page, 1280, { 'POST /importacoes/alunos/previa': { corpo: previa(1) } });
  await colarEConferir(page);
  await folha(page).getByRole('button', { name: 'Atualizar e liberar acesso (1)' }).click();
  await expect(folha(page).getByText('Nada foi gravado', { exact: false })).toBeVisible();
  expect(posts(api.pedidos, '/importacoes/alunos')).toHaveLength(0);
  expect(posts(api.pedidos, '/alunos/lote/acesso/liberar')).toHaveLength(0);
});

test('sem a permissão de convidar, só atualiza os cadastros', async ({ page }) => {
  const api = await abrir(page, 1280, {}, PERMISSOES_TREINADOR.filter((p) => p !== 'ALUNO_CONVITE'));
  await colarEConferir(page);
  await folha(page).getByRole('button', { name: 'Atualizar os cadastros (1)' }).click();
  await expect(folha(page).getByText('1 cadastro conferido', { exact: false })).toBeVisible();
  expect(posts(api.pedidos, '/importacoes/alunos')).toHaveLength(1);
  expect(posts(api.pedidos, '/alunos/lote/acesso/liberar')).toHaveLength(0);
  await expect(folha(page).getByRole('button', { name: /Gerar links de convite/ })).toHaveCount(0);
});
