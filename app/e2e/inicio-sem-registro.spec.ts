import { expect, test, type Page } from '@playwright/test';

import type { AlunoSemRegistroCompleto, TelaSemRegistro } from '../src/api/semRegistro';
import type { PainelTreinador } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Bloco "Sem registro" do Início (14/12, `docs/planos/sem-registro-cartao-e-tela-14-12.md`): número, regra com o N, faixas em
 * chips que filtram, lista na ordem da API (mais dias primeiro), último treino ou "nunca registrou · plano desde", aviso enviado,
 * WhatsApp com e sem telefone, ficha, "Ver todos" que leva à tela, vazio, posição padrão, ordem salva e o atalho do Treinos.
 * Dados fictícios; relógio em 19/10/2026.
 */

const idDe = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const item = (n: number, nome: string, dias: number, extra: Partial<AlunoSemRegistroCompleto> = {}): AlunoSemRegistroCompleto => ({
  id: idDe(n), nome, dias, ultimoRegistro: null, ultimaSessao: null, planoDesde: null, avisoEnviadoEm: null, telefone: null,
  pasta: null, responsavel: null, tags: [], motivo: extra.ultimoRegistro ? 'PAROU' : 'NAO_REGISTROU', ...extra,
});
const ALUNOS = [
  item(1, 'Bia Fictícia', 20, { ultimoRegistro: '2026-09-29', ultimaSessao: 'Treino A', avisoEnviadoEm: '2026-10-07T13:00:00Z', telefone: '(45) 99999-0001' }),
  item(2, 'Ana Fictícia', 10, { ultimoRegistro: '2026-10-09' }),
  item(3, 'Caio Fictício', 5, { planoDesde: '2026-10-14', telefone: '(45) 99999-0003' }),
];
const tela = (itens: AlunoSemRegistroCompleto[], total = itens.length, dias = 3): TelaSemRegistro => ({
  dias, total, itens, voltaram: [], avisosEnviados7Dias: 0, mensagem: 'Oi, {primeiro_nome}! Sentimos sua falta.',
});
const painel = (total: number): PainelTreinador => ({
  atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 10,
  alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [], pastasARenovar: 0, pastasParaRenovar: [],
  alunosSemPastaComPeriodo: 0, alunosSemRegistroTotal: total, alunosSemAcesso: 0, alunosInativos: 0, sessoesConcluidas7Dias: 4,
});
const TODAS = [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'REGISTRO_LER', 'TREINO_LER'];

async function abrir(page: Page, largura: number, t: TelaSemRegistro, o: { permissoes?: string[]; preferencias?: object } = {}) {
  const preferencias = { diasSemRegistro: t.dias, ...o.preferencias };
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`treinos:${TREINADOR.id}:preferencias`, JSON.stringify(preferencias)] as const);
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? TODAS, retornoHabilitado: true })),
    'GET /painel': { corpo: painel(t.total) },
    'GET /painel/sem-registro': { corpo: t },
    'GET /recordes/semana': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
    'GET /trocas-de-exercicio/pendentes': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, trocas: [] } },
    'GET /alunos/aniversariantes': { corpo: [] },
  });
  await page.goto('/treinador');
  await expect(page.getByRole('heading', { name: 'Início', level: 1 })).toBeVisible();
}

const lista = (page: Page) => page.getByRole('list', { name: 'Alunos sem registro' });
const linksDaLista = (page: Page) => lista(page).getByRole('link');

for (const largura of [390, 1280]) {
  test(`bloco "Sem registro": número, regra, faixas e lista por dias (${largura}px)`, async ({ page }) => {
    await abrir(page, largura, tela(ALUNOS));
    // Posição padrão: o primeiro bloco da grade.
    expect((await page.getByRole('heading', { level: 2 }).allTextContents())[0]).toBe('Sem registro');
    const numero = page.getByRole('link', { name: 'Alunos sem treino registrado há mais de 3 dias: 3' });
    await expect(numero).toHaveAttribute('href', '/treinador/sem-registro?meus=true');
    await expect(page.getByRole('radio', { name: 'Todos · 3' })).toBeChecked();
    await expect(page.getByRole('radio', { name: '4 a 6 dias · 1' })).toBeVisible();
    await expect(page.getByRole('radio', { name: '7 a 13 dias · 1' })).toBeVisible();
    await expect(page.getByRole('radio', { name: '14 dias ou mais · 1' })).toBeVisible();

    const links = linksDaLista(page);
    await expect(links).toHaveCount(3);
    await expect(links.nth(0)).toHaveAccessibleName('Bia Fictícia, sem registro há 20 dias, último treino: 29/09 · Treino A, aviso enviado em 07/10. Abrir a ficha');
    await expect(links.nth(1)).toHaveAccessibleName('Ana Fictícia, sem registro há 10 dias, último treino: 09/10. Abrir a ficha');
    await expect(links.nth(2)).toHaveAccessibleName('Caio Fictício, sem registro há 5 dias, entrou, nunca registrou · plano desde 14/10. Abrir a ficha');
    await expect(lista(page).getByText('Entrou, nunca registrou · plano desde 14/10')).toBeVisible();
    await expect(lista(page).getByText('Aviso enviado em 07/10')).toBeVisible();
    await expect(links.nth(0)).toHaveAttribute('href', `/treinador/alunos/${idDe(1)}`);

    // Cores das faixas (do tema): o "há N dias" de cada linha tem uma cor diferente; vermelho para 14 ou mais.
    const corDe = (texto: string) => lista(page).getByText(texto, { exact: true }).evaluate((e) => getComputedStyle(e).color);
    const [vermelho, laranja, ambar] = [await corDe('há 20 dias'), await corDe('há 10 dias'), await corDe('há 5 dias')];
    expect(new Set([vermelho, laranja, ambar]).size).toBe(3);

    // WhatsApp: com telefone, o texto do motivo; sem telefone, desabilitado com o motivo.
    await expect(page.getByRole('button', { name: 'Lembrar Bia Fictícia no WhatsApp', exact: true })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Lembrar Ana Fictícia no WhatsApp (sem telefone no cadastro)', exact: true })).toBeDisabled();

    // Cabe tudo: sem "Ver todos".
    await expect(page.getByRole('button', { name: /^Ver todos sem registro/ })).toHaveCount(0);
    // O ⓘ explica a regra.
    await page.getByRole('button', { name: 'Como funciona o Sem registro' }).click();
    await expect(page.getByText(/Quem nunca registrou conta os dias desde o primeiro treino publicado/)).toBeVisible();
  });
}

test('o chip da faixa filtra a lista', async ({ page }) => {
  await abrir(page, 1280, tela(ALUNOS));
  await page.getByRole('radio', { name: '14 dias ou mais · 1' }).click();
  await expect(linksDaLista(page)).toHaveCount(1);
  await expect(linksDaLista(page).first()).toHaveAccessibleName(/^Bia Fictícia/);
  await page.getByRole('radio', { name: 'Todos · 3' }).click();
  await expect(linksDaLista(page)).toHaveCount(3);
});

test('o WhatsApp abre com o texto do aviso e o primeiro nome', async ({ page }) => {
  await abrir(page, 1280, tela(ALUNOS));
  // O wa.me responde vazio: só o endereço importa, sem depender da rede.
  await page.context().route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
  const [popup] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: /^Lembrar Bia Fictícia no WhatsApp/ }).click()]);
  await popup.waitForLoadState();
  const url = new URL(popup.url());
  expect(url.origin + url.pathname).toBe('https://wa.me/5545999990001');
  expect(url.searchParams.get('text')).toBe('Oi, Bia! Sentimos sua falta.');
  await popup.close();
});

test('"Ver todos" e o atalho do Treinos levam à tela "Sem registro"', async ({ page }) => {
  const vinte = Array.from({ length: 20 }, (_, i) => item(10 + i, `Pessoa ${String(i + 1).padStart(2, '0')}`, 18));
  await abrir(page, 390, tela(vinte, 20, 7));
  await expect(linksDaLista(page)).toHaveCount(5);
  // O quadro do Treinos fica (com o número) e é atalho para a tela; a lista dele saiu.
  await expect(page.getByRole('link', { name: 'Alunos sem registro há 7 dias: 20' })).toHaveAttribute('href', '/treinador/sem-registro?meus=true');
  await expect(page.getByRole('list', { name: 'Sem registro há 7 dias' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver todos sem registro (20)' }).click();
  await expect(page).toHaveURL(/\/treinador\/sem-registro\?meus=true$/);
  await expect(page.getByRole('heading', { name: 'Sem registro', level: 1 })).toBeVisible();
});

test('ninguém sem registro: vazio positivo, sem lista', async ({ page }) => {
  await abrir(page, 1280, tela([], 0, 7));
  await expect(page.getByText('Todos os alunos registraram treino nos últimos 7 dias ✓')).toBeVisible();
  await expect(lista(page)).toHaveCount(0);
});

test('sem REGISTRO_LER o bloco não existe', async ({ page }) => {
  await abrir(page, 1280, tela(ALUNOS), { permissoes: TODAS.filter((p) => p !== 'REGISTRO_LER') });
  await expect(page.getByRole('heading', { name: 'Sem registro', level: 2 })).toHaveCount(0);
});

test('ordem salva no "Editar" é respeitada: o bloco novo entra no fim', async ({ page }) => {
  await abrir(page, 1280, tela(ALUNOS), { preferencias: { painelDoInicio: { ordem: ['treinos', 'atualizacoes'], escondidos: [], meus: {} } } });
  const titulos = await page.getByRole('heading', { level: 2 }).allTextContents();
  // Os que faltam na ordem salva entram depois dela, na ordem de fábrica: o Sem registro é o primeiro deles.
  expect(titulos.slice(0, 3)).toEqual(['Treinos', 'Atualizações', 'Sem registro']);
});
