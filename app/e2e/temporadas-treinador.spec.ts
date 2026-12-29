import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { GamificacaoDoAluno, RegrasDaGamificacao, ResumoDaGamificacao, TemporadaDoHistorico } from '../src/api/gamificacaoTipos';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, RESUMO_SEM_TREINO, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { conferirVaosEntreCartoes, esperarAssentar } from './layoutEstavel';
import { EMBLEMAS_DAS_REGRAS, REGRAS_DA_TEMPORADA, TEMPORADA_ATUAL } from './regrasDaGamificacao';

/**
 * As telas do treinador com as temporadas valendo (`modo: TEMPORADA`): Configurações › Gamificação, a ficha do aluno e o filtro
 * por elo. O `modo: PERMANENTE` segue em `gamificacao-explicada.spec.ts` e `gamificacao.spec.ts`. Só dados fictícios.
 */
const BASE = process.env.E2E_CAPTURAS;
const LARGURAS = [360, 390, 430, 1280, 1366, 1920, 2560, 3440];
const CARTOES = 'css:[data-testid="cartao"]';

const ALUNOS: Partial<Record<string, { id: string; nome: string; xp: number }[]>> = {
  FERRO: [{ id: 'a1', nome: 'Pessoa Um', xp: 0 }, { id: 'a2', nome: 'Pessoa Dois', xp: 88 }], BRONZE: [{ id: 'a3', nome: 'Pessoa Três', xp: 200 }],
};
const REGRAS: RegrasDaGamificacao = {
  ...REGRAS_DA_TEMPORADA,
  ranking: { ...REGRAS_DA_TEMPORADA.ranking, participantes: 2 },
  patentes: REGRAS_DA_TEMPORADA.patentes.map((p) => ({ ...p, total: ALUNOS[p.codigo]?.length ?? 0, alunos: ALUNOS[p.codigo] ?? [] })),
  emblemas: EMBLEMAS_DAS_REGRAS.map((e) => ({ ...e, xp: 0, ganharam: e.privado ? null : 1 })),
};

const RESUMO: ResumoDaGamificacao = {
  ...RESUMO_SEM_TREINO, modo: 'TEMPORADA', temporada: TEMPORADA_ATUAL, xp: 183,
  patente: { codigo: 'BRONZE', nome: 'Bronze', divisao: 3, inicio: 150, proximo: 208 },
  seguinte: { codigo: 'BRONZE', nome: 'Bronze', divisao: 2, inicio: 208, proximo: 267 },
};
const PRIMEIRA: TemporadaDoHistorico = {
  codigo: 20271, nome: 'Temporada 1 · 2027', inicio: '2027-01-04', fim: '2027-04-04', rank: { codigo: 'OURO', nome: 'Ouro', divisao: 1 },
  xp: 630, semanasCumpridas: 7, treinos: 28, recordes: 1, encerrada: true,
};
const PRE: TemporadaDoHistorico = {
  codigo: 20260, nome: 'Pré-temporada 2026', inicio: null, fim: '2027-01-03', rank: { codigo: 'PLATINA', nome: 'Platina', divisao: 3 },
  xp: 3120, semanasCumpridas: 31, treinos: 140, recordes: 22, encerrada: true,
};
const NA_FICHA: GamificacaoDoAluno = { resumo: RESUMO, emblemas: [], temporadas: { melhor: PRE, itens: [PRIMEIRA, PRE] } };
const FICHA = {
  id: ALUNO.id, nome: ALUNO.nome, email: ALUNO.email, telefone: null, dataNascimento: null, dataInicio: '2026-01-01', treinadorId: TREINADOR.id,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: 15, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

async function preparar(page: Page, largura: number, tema: string, extra: RespostasApi = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => {
    try { localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })); } catch { /* sem armazenamento */ }
  }, [TREINADOR.id, tema] as const);
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'COMUNIDADE_MODERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /consultoria/gamificacao/regras': { corpo: REGRAS },
    [`GET /alunos/${ALUNO.id}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO.id}/pastas`]: { corpo: [] },
    [`GET /alunos/${ALUNO.id}/gamificacao`]: { corpo: NA_FICHA },
    ...extra,
  });
}

/** A página rola por dentro: a janela cresce até caber tudo e volta. */
async function capturar(page: Page, nome: string) {
  if (!BASE) return;
  fs.mkdirSync(BASE, { recursive: true });
  const tamanho = page.viewportSize()!;
  const alto = await page.evaluate(() => Math.max(...[...document.querySelectorAll('div')].filter((d) => /auto|scroll/.test(getComputedStyle(d).overflowY)).map((d) => d.scrollHeight), 0));
  await page.setViewportSize({ width: tamanho.width, height: Math.min(6000, Math.max(tamanho.height, alto + 160)) });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(BASE, `treinador-${nome}.png`) });
  await page.setViewportSize(tamanho);
}

const semRolagemLateral = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

const assentar = async (page: Page) => {
  await expect(page.getByRole('heading', { name: 'A temporada', exact: true })).toBeVisible();
  await esperarAssentar(page, CARTOES, 7);
};

for (const tema of ['CLARO', 'ESCURO']) {
  test(`Configurações › Gamificação na temporada, em todas as larguras (${tema})`, async ({ page }) => {
    test.setTimeout(120_000);
    const api = await preparar(page, LARGURAS[0], tema);
    await page.goto('/treinador/configuracoes/gamificacao');
    for (const largura of LARGURAS) {
      await page.setViewportSize({ width: largura, height: 900 });
      await assentar(page);
      await semRolagemLateral(page);
      const duas = largura >= 1920;
      await expect(page.getByTestId('gamificacao-coluna-2')).toHaveCount(duas ? 1 : 0);
      if (duas) await conferirVaosEntreCartoes(page, 'css:[data-testid^="gamificacao-coluna-"] > [data-testid="cartao"]', 24);
      if ([390, 1280, 1920].includes(largura)) await capturar(page, `configuracoes-${largura}-${tema.toLowerCase()}`);
    }
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('Configurações › Gamificação na temporada: só a regra dela, com os números da API', async ({ page }) => {
  await preparar(page, 1280, 'CLARO');
  await page.goto('/treinador/configuracoes/gamificacao');
  await assentar(page);

  await expect(page.getByText('Temporada 2 · 2027: 05/04/2027 a 04/07/2027. Termina em 23 dias.')).toBeVisible();
  // Os exemplos usam a escala da temporada, e o ranking soma o mesmo XP do elo.
  await expect(page.getByTestId('chave-patentes').getByText('Bronze II', { exact: true })).toBeVisible();
  await expect(page.getByTestId('chave-patentes').getByText('227 XP', { exact: true })).toBeVisible();
  await expect(page.getByTestId('chave-ranking').getByText('227 XP', { exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Ranking da temporada' })).toBeChecked();
  await expect(page.getByRole('heading', { name: 'Ranking da temporada', exact: true })).toBeVisible();
  for (const [codigo, xp, alunos] of [['FERRO', '0 XP', '2 alunos'], ['BRONZE', '150 XP', '1 aluno'], ['MESTRE', '1.000 XP', '0 alunos'], ['LENDA', '1.150 XP', '0 alunos']]) {
    await expect(page.getByTestId(`patente-${codigo}`)).toContainText(xp);
    await expect(page.getByTestId(`patente-${codigo}`)).toContainText(alunos);
  }
  for (const [fonte, pontos] of [['TREINO', 'até 70 XP'], ['SEMANA', '20 XP'], ['RECORDE', '5 XP']]) {
    await expect(page.getByTestId(`xp-${fonte}`).getByText(pontos, { exact: true })).toBeVisible();
  }
  await expect(page.getByTestId('xp-exemplo')).toContainText('= 95 XP na semana');
  await expect(page.getByText('No máximo 100 XP por semana.')).toBeVisible();

  // Nada da regra permanente sobra na tela, nem com as famílias abertas.
  for (const f of new Set(REGRAS.emblemas.map((e) => e.familia))) await page.getByTestId(`familia-${f}`).getByRole('button').first().click();
  await expect(page.locator('[data-testid^="regra-"]')).toHaveCount(57);
  const texto = (await page.locator('body').innerText());
  expect(texto).not.toMatch(/Ranking da pré-temporada|por dia: vale|Não vale XP|treinando 4 vezes/);
  for (const t of await page.locator('[data-testid^="regra-"]').allInnerTexts()) expect(t).not.toContain('XP');
});

for (const [largura, tema] of [[390, 'ESCURO'], [1280, 'CLARO'], [1920, 'ESCURO']] as const) {
  test(`ficha do aluno: elo da temporada e o histórico com os números (${largura} px, ${tema})`, async ({ page }) => {
    const api = await preparar(page, largura, tema);
    await page.goto(`/treinador/alunos/${ALUNO.id}`);
    await expect(page.getByText('Temporada 2 · 2027')).toBeVisible();
    await expect(page.getByText('Termina em 23 dias')).toBeVisible();
    await expect(page.getByText('Bronze III', { exact: true })).toBeVisible();
    await expect(page.getByText('Melhor elo: Platina III, Pré-temporada 2026')).toBeVisible();
    const primeira = page.getByTestId('temporada-20271');
    await expect(primeira).toContainText('Ouro I');
    await expect(primeira).toContainText('Temporada 1 · 2027 · 04/01/2027 a 04/04/2027');
    await expect(primeira).toContainText('630 XP · 7 semanas cumpridas · 28 treinos · 1 recorde');
    await expect(page.getByTestId('temporada-20260')).toContainText('3.120 XP pela regra antiga · 31 semanas cumpridas · 140 treinos · 22 recordes');
    await expect(page.getByText('Fechando')).toHaveCount(0);
    await semRolagemLateral(page);
    await capturar(page, `ficha-${largura}-${tema.toLowerCase()}`);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('ficha do aluno: temporada fechando, histórico vazio, regra permanente e gamificação desligada', async ({ page }) => {
  let dados: GamificacaoDoAluno = { ...NA_FICHA, temporadas: { melhor: { ...PRIMEIRA, codigo: TEMPORADA_ATUAL.codigo }, itens: [{ ...PRIMEIRA, encerrada: false }] } };
  await preparar(page, 390, 'CLARO', { [`GET /alunos/${ALUNO.id}/gamificacao`]: (_p, route) => json(route, dados) });
  await page.goto(`/treinador/alunos/${ALUNO.id}`);
  await expect(page.getByTestId('temporada-20271').getByText('Fechando')).toBeVisible();
  await expect(page.getByText('Melhor elo: Ouro I, na atual')).toBeVisible();

  dados = { ...NA_FICHA, temporadas: { melhor: null, itens: [] } };
  await page.reload();
  await expect(page.getByText('Nenhuma ainda. O elo final aparece aqui quando a temporada termina.')).toBeVisible();
  await expect(page.getByText(/Melhor elo/)).toHaveCount(0);
  await capturar(page, 'ficha-vazia-390');

  dados = { ...dados, resumo: RESUMO_SEM_TREINO };
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Conquistas', exact: true })).toBeVisible();
  await expect(page.getByText(/[Tt]emporada/)).toHaveCount(0);

  dados = { ...dados, resumo: { ...RESUMO, ativa: false } };
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Próximo passo' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Conquistas', exact: true })).toHaveCount(0);
});

test('ficha do aluno: a falha da gamificação não derruba a ficha e tenta de novo', async ({ page }) => {
  let falha = true;
  await preparar(page, 1280, 'CLARO', {
    [`GET /alunos/${ALUNO.id}/gamificacao`]: (_p, route) => (falha ? json(route, erroApi(500, 'Falhou.').corpo, 500) : json(route, NA_FICHA)),
  });
  await page.goto(`/treinador/alunos/${ALUNO.id}`);
  await expect(page.getByRole('heading', { name: 'Próximo passo' })).toBeVisible();
  falha = false;
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByTestId('temporada-20271')).toBeVisible();
});

test('do elo em Configurações à lista de alunos filtrada pela temporada atual', async ({ page }) => {
  const api = await preparar(page, 1280, 'CLARO', { 'GET /alunos': { corpo: { itens: [], total: 0 } } });
  await page.goto('/treinador/configuracoes/gamificacao');
  await assentar(page);
  await page.getByTestId('patente-BRONZE').click();
  await expect(page.getByTestId('detalhe-BRONZE')).toContainText('Leva cerca de 2 semanas para chegar, cumprindo a semana inteira');
  await expect(page.getByRole('link', { name: 'Pessoa Três, Bronze III, faltam 8 XP para Bronze II. Abrir ficha.' })).toBeVisible();
  await page.getByTestId('detalhe-BRONZE').getByRole('link', { name: 'Ver na lista de alunos' }).click();
  await expect(page.getByRole('button', { name: 'Tirar filtro: Elo: Bronze' })).toBeVisible();
  await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'GET' && p.caminho === '/alunos').at(-1)?.busca.get('patente')).toBe('BRONZE');
});

for (const [largura, tema] of [[390, 'CLARO'], [390, 'ESCURO'], [1280, 'CLARO'], [1280, 'ESCURO']] as const) {
  test(`alunos sem data de nascimento: a contagem abre a lista filtrada de todos os responsáveis (${largura} px, ${tema})`, async ({ page }) => {
    const api = await preparar(page, largura, tema, {
      'GET /consultoria/gamificacao/regras': { corpo: { ...REGRAS, semDataDeNascimento: 3 } }, 'GET /alunos': { corpo: { itens: [], total: 0 } },
    });
    await page.goto('/treinador/configuracoes/gamificacao');
    await assentar(page);
    const cartao = page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'O que o aluno vê' }) });
    await expect(cartao.getByText('A entrada é automática e o aluno pode sair.')).toBeVisible();
    await expect(cartao.getByText('Sem a data, o aluno não entra no ranking.')).toBeVisible();
    await semRolagemLateral(page);
    if (BASE) await page.screenshot({ path: path.join(BASE, `aviso-treinador-gamificacao-${largura}-${tema}.png`) });

    await cartao.getByRole('link', { name: '3 alunos sem data de nascimento' }).click();
    await expect(page.getByRole('button', { name: 'Tirar filtro: Sem data de nascimento' })).toBeVisible();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'GET' && p.caminho === '/alunos').at(-1)?.busca.get('semNascimento')).toBe('true');
    expect(api.pedidos.filter((p) => p.metodo === 'GET' && p.caminho === '/alunos').at(-1)?.busca.has('responsavel')).toBe(false);

    // No painel, o filtro está em "Aluno" e desliga por lá.
    await page.getByRole('button', { name: /^Filtros/ }).click();
    const opcao = page.getByRole('group', { name: 'Cadastro' }).getByRole('button', { name: 'Sem data de nascimento' });
    await expect(opcao).toHaveAttribute('aria-pressed', 'true');
    if (BASE) await page.screenshot({ path: path.join(BASE, `aviso-treinador-filtro-${largura}-${tema}.png`) });
    await opcao.click();
    await page.getByRole('button', { name: /^Mostrar/ }).click();
    await expect(page.getByRole('button', { name: 'Tirar filtro: Sem data de nascimento' })).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('sem ninguém sem data de nascimento, a linha não existe', async ({ page }) => {
  await preparar(page, 1280, 'CLARO', { 'GET /consultoria/gamificacao/regras': { corpo: { ...REGRAS, semDataDeNascimento: 0 } } });
  await page.goto('/treinador/configuracoes/gamificacao');
  await assentar(page);
  await expect(page.getByText(/sem data de nascimento$/)).toHaveCount(0);
});
