import { readFile } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

import type { AlunoSemRegistroCompleto, TelaSemRegistro } from '../src/api/semRegistro';
import { fixarHoje } from './aluno';
import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Tela "Sem registro" (`/treinador/sem-registro`, 14/12, `docs/planos/sem-registro-cartao-e-tela-14-12.md`): selo do menu e link
 * direto, números que filtram, colunas, ordem e filtros, lembrete em lote pelo WhatsApp (um por vez), exportação, "Voltaram a
 * registrar", perfil sem permissão e cartões no celular. Dados fictícios; relógio em 19/10/2026.
 */

const idDe = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const MARIA = { id: 'u-maria', nome: 'Maria Treinadora' };
const item = (n: number, nome: string, dias: number, extra: Partial<AlunoSemRegistroCompleto> = {}): AlunoSemRegistroCompleto => ({
  id: idDe(n), nome, dias, ultimoRegistro: null, ultimaSessao: null, planoDesde: null, avisoEnviadoEm: null, telefone: null,
  pasta: null, responsavel: null, tags: [], ...extra,
});
const TELA: TelaSemRegistro = {
  dias: 3, total: 3, avisosEnviados7Dias: 1, mensagem: 'Oi, {primeiro_nome}! Sentimos sua falta.',
  itens: [
    item(1, 'Bia Fictícia', 20, {
      ultimoRegistro: '2026-09-29', ultimaSessao: 'Treino A', avisoEnviadoEm: '2026-10-07T13:00:00Z', telefone: '(45) 99999-0001',
      pasta: { id: 'p1', titulo: 'Pasta de setembro' }, responsavel: MARIA, tags: [{ id: 't1', nome: 'Online', cor: '#2B6CD0' }],
    }),
    item(2, 'Ana Fictícia', 10, { ultimoRegistro: '2026-10-09' }),
    item(3, 'Caio Fictício', 5, { planoDesde: '2026-10-14', telefone: '(45) 99999-0003', responsavel: MARIA }),
  ],
  voltaram: [{ id: idDe(9), nome: 'Duda Fictícia', voltouEm: '2026-10-18', diasParado: 12 }],
};
const TODAS = [...PERMISSOES_TREINADOR, 'REGISTRO_LER', 'TREINO_LER', 'ATUALIZACAO_LER'];

async function abrir(page: Page, largura: number, o: { permissoes?: string[]; tela?: TelaSemRegistro } = {}) {
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`treinos:${TREINADOR.id}:preferencias`, JSON.stringify({ diasSemRegistro: 3 })] as const);
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? TODAS })),
    'GET /painel/sem-registro': { corpo: o.tela ?? TELA },
    'GET /painel/contadores-menu': { corpo: { atualizacoesParaRevisar: 0, inscricoesNovas: 0, semRegistro: (o.tela ?? TELA).total } },
    'GET /tags-de-alunos': { corpo: [{ id: 't1', nome: 'Online', cor: '#2B6CD0', totalAlunos: 1, versao: 0 }] },
  });
  await page.goto('/treinador/sem-registro');
  return api;
}

const lista = (page: Page) => page.getByRole('list', { name: 'Alunos sem registro' });
const nomesNaLista = (page: Page) => lista(page).getByRole('link').evaluateAll((ls) => ls.map((l) => (l.getAttribute('aria-label') ?? '').split(',')[0]));

test('link direto, selo do menu, números, colunas e o ⓘ (1280px)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280);
  await expect(page.getByRole('heading', { name: 'Sem registro', level: 1 })).toBeVisible();
  await expect(page.getByText('Alunos sem treino registrado há mais de 3 dias')).toBeVisible();
  // O menu traz o item em Acompanhamento, depois de Atualizações, com o número.
  const menu = page.getByRole('menubar');
  await expect(menu.getByRole('link', { name: 'Sem registro, 3 alunos sem registro', exact: true })).toHaveAttribute('href', '/treinador/sem-registro');
  const acompanhamento = await menu.getByRole('group', { name: 'Acompanhamento' }).getByRole('link').evaluateAll((ls) => ls.map((l) => l.getAttribute('aria-label')));
  expect(acompanhamento.indexOf('Sem registro, 3 alunos sem registro')).toBe(acompanhamento.findIndex((n) => n?.startsWith('Atualizações')) + 1);

  // Números: total, um por faixa, voltaram e aviso.
  for (const nome of ['Sem registro: 3', '4 a 6 dias: 1', '7 a 13 dias: 1', '14 dias ou mais: 1', 'Voltaram a registrar (7 dias): 1', 'Aviso automático enviado (7 dias): 1']) {
    await expect(page.getByRole('button', { name: `${nome}. Filtrar a lista` })).toBeVisible();
  }
  // Colunas da tabela e a ordem padrão (mais dias primeiro).
  for (const coluna of ['Aluno', 'Último treino', 'Pasta', 'Aviso automático', 'Responsável', 'Ações']) await expect(page.getByText(coluna, { exact: true }).first()).toBeVisible();
  expect(await nomesNaLista(page)).toEqual(['Bia Fictícia', 'Ana Fictícia', 'Caio Fictício']);
  await expect(lista(page).getByText('Pasta de setembro')).toBeVisible();
  await expect(lista(page).getByText('Enviado em 07/10')).toBeVisible();
  await expect(lista(page).getByText('Não enviado')).toHaveCount(2);
  await expect(lista(page).getByText('Nunca registrou · plano desde 14/10')).toBeVisible();
  await expect(lista(page).getByRole('link').first()).toHaveAttribute('href', `/treinador/alunos/${idDe(1)}`);

  await page.getByRole('button', { name: 'Como funciona o Sem registro' }).click();
  await expect(page.getByRole('link', { name: 'Abrir o Aviso para quem sumiu' })).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('os números filtram; ordem e filtros mudam a lista', async ({ page }) => {
  await abrir(page, 1280);
  await page.getByRole('button', { name: '14 dias ou mais: 1. Filtrar a lista' }).click();
  expect(await nomesNaLista(page)).toEqual(['Bia Fictícia']);
  await page.getByRole('button', { name: 'Aviso automático enviado (7 dias): 1. Filtrar a lista' }).click();
  expect(await nomesNaLista(page)).toEqual(['Bia Fictícia']);
  await page.getByRole('button', { name: 'Sem registro: 3. Filtrar a lista' }).click();
  expect(await nomesNaLista(page)).toEqual(['Bia Fictícia', 'Ana Fictícia', 'Caio Fictício']);

  // Ordenar por nome e por último treino (quem nunca registrou vai para o fim).
  await page.getByRole('button', { name: /^Ordenar por/ }).click();
  await page.getByRole('option', { name: 'Nome' }).click();
  expect(await nomesNaLista(page)).toEqual(['Ana Fictícia', 'Bia Fictícia', 'Caio Fictício']);
  await page.getByRole('button', { name: /^Ordenar por/ }).click();
  await page.getByRole('option', { name: 'Último treino' }).click();
  expect(await nomesNaLista(page)).toEqual(['Bia Fictícia', 'Ana Fictícia', 'Caio Fictício']);

  // Responsável e tag.
  await page.getByRole('button', { name: /^Responsável/ }).click();
  await page.getByRole('option', { name: 'Sem responsável' }).click();
  expect(await nomesNaLista(page)).toEqual(['Ana Fictícia']);
  await page.getByRole('button', { name: /^Responsável/ }).click();
  await page.getByRole('option', { name: 'Todos' }).click();
  await page.getByRole('button', { name: /^Tag do aluno/ }).click();
  await page.getByRole('option', { name: 'Online' }).click();
  expect(await nomesNaLista(page)).toEqual(['Bia Fictícia']);
});

test('seleção: lembrar no WhatsApp um por vez e exportar', async ({ page }) => {
  await abrir(page, 1280);
  // O wa.me responde vazio: só o endereço importa, sem depender da rede.
  await page.context().route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
  await page.getByRole('checkbox', { name: 'Marcar todos da lista' }).click();
  await expect(page.getByText('3 de 3 selecionados')).toBeVisible();

  const baixando = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar' }).click();
  const csv = await readFile((await (await baixando).path())!, 'utf8');
  expect(csv).toContain('aluno;dias_sem_registro');
  expect(csv).toContain('Bia Fictícia;20;2026-09-29;Treino A');
  expect(csv).not.toContain('99999');

  await page.getByRole('button', { name: 'Lembrar no WhatsApp' }).click();
  const folha = page.getByRole('dialog', { name: 'Lembrar no WhatsApp' });
  await expect(folha.getByText('Abertos: 0 de 2 · Sem telefone: 1')).toBeVisible();
  const [primeiro] = await Promise.all([page.waitForEvent('popup'), folha.getByRole('button', { name: 'Abrir WhatsApp de Bia Fictícia' }).click()]);
  await primeiro.waitForLoadState();
  expect(new URL(primeiro.url()).searchParams.get('text')).toBe('Oi, Bia! Sentimos sua falta.');
  await primeiro.close();
  await expect(folha.getByText('Abertos: 1 de 2 · Sem telefone: 1')).toBeVisible();
  // Ana não tem telefone: pula para o Caio.
  const [segundo] = await Promise.all([page.waitForEvent('popup'), folha.getByRole('button', { name: 'Abrir WhatsApp de Caio Fictício' }).click()]);
  await segundo.waitForLoadState();
  expect(new URL(segundo.url()).pathname).toBe('/5545999990003');
  await segundo.close();
  await expect(folha.getByRole('button', { name: 'Fechar' }).last()).toBeVisible();
});

test('aba "Voltaram a registrar" e o número verde levam à lista de quem voltou', async ({ page }) => {
  await abrir(page, 1280);
  await page.getByRole('button', { name: 'Voltaram a registrar (7 dias): 1. Filtrar a lista' }).click();
  const voltaram = page.getByRole('list', { name: 'Voltaram a registrar' });
  await expect(voltaram.getByRole('link', { name: 'Duda Fictícia. Voltou em 18/10 · depois de 12 dias sem registro. Abrir a ficha' })).toBeVisible();
  await expect(lista(page)).toHaveCount(0);
});

test('vazio: ninguém sem registro', async ({ page }) => {
  await abrir(page, 1280, { tela: { ...TELA, total: 0, itens: [], voltaram: [], avisosEnviados7Dias: 0 } });
  await expect(page.getByText('Todos os alunos registraram treino nos últimos 3 dias ✓')).toBeVisible();
});

test('perfil sem REGISTRO_LER: sem acesso e sem o item no menu', async ({ page }) => {
  const { pedidos } = await abrir(page, 1280, { permissoes: PERMISSOES_TREINADOR });
  await expect(page.getByRole('heading', { name: 'Sem acesso a esta tela' })).toBeVisible();
  await expect(page.getByRole('menubar').getByRole('link', { name: /^Sem registro/ })).toHaveCount(0);
  expect(pedidos.some((p) => p.caminho === '/painel/sem-registro')).toBe(false);
});

test('celular (390px): cartões com a caixa, os dados e o WhatsApp', async ({ page }) => {
  await abrir(page, 390);
  await expect(page.getByRole('heading', { name: 'Sem registro', level: 1 })).toBeVisible();
  expect(await nomesNaLista(page)).toEqual(['Bia Fictícia', 'Ana Fictícia', 'Caio Fictício']);
  await expect(lista(page).getByText('Pasta: Pasta de setembro')).toBeVisible();
  await expect(lista(page).getByText('Responsável: Maria Treinadora').first()).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Selecionar Bia Fictícia' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lembrar Ana Fictícia no WhatsApp (sem telefone no cadastro)', exact: true })).toBeDisabled();
  // Sem a tabela: o cabeçalho das colunas só existe no PC.
  await expect(page.getByText('Ações', { exact: true })).toHaveCount(0);
  const largura = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(largura).toBeLessThanOrEqual(390);
});
