import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { RegrasDaGamificacao, ResumoDaGamificacao } from '../src/api/gamificacaoTipos';
import { sessaoDeAluno } from './aluno';
import { ALUNO, erroApi, json, PATENTE_BRONZE, PERMISSOES_TREINADOR, RESUMO_SEM_TREINO, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { caixaParada, conferirLayoutEstavel, conferirVaosEntreCartoes, esperarAssentar } from './layoutEstavel';
import { EMBLEMAS_DAS_REGRAS, PATENTES, REGRAS_DO_ALUNO, regrasDaEquipe } from './regrasDaGamificacao';

/**
 * A explicação da gamificação (23/12): Configurações › Gamificação do treinador e "Como funciona" do aluno. Os valores vêm do
 * Java (`regrasDaGamificacao.ts`) e a tela tem de mostrar os mesmos. Só nomes fictícios.
 */
const BASE = process.env.E2E_CAPTURAS;
const LARGURAS = [360, 390, 430, 1280, 1366, 1920, 2560, 3440];
const CARTOES = 'css:[data-testid="cartao"]';
const xp = (n: number) => `${n.toLocaleString('pt-BR', { useGrouping: 'always' } as Intl.NumberFormatOptions)} XP`;

const REGRAS = regrasDaEquipe({
  FERRO: [{ id: 'a1', nome: 'Pessoa Um' }, { id: 'a2', nome: 'Pessoa Dois' }],
  BRONZE: [{ id: 'a3', nome: 'Pessoa Três de Nome Bastante Comprido da Silva' }],
}, 2);

async function capturar(page: Page, nome: string) {
  if (!BASE) return;
  fs.mkdirSync(BASE, { recursive: true });
  // A página rola por dentro: a janela cresce até caber tudo e volta.
  const tamanho = page.viewportSize()!;
  const alto = await page.evaluate(() => Math.max(...[...document.querySelectorAll('div')].filter((d) => /auto|scroll/.test(getComputedStyle(d).overflowY)).map((d) => d.scrollHeight), 0));
  await page.setViewportSize({ width: tamanho.width, height: Math.min(6000, Math.max(tamanho.height, alto + 160)) });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(BASE, `explicada-${nome}.png`) });
  await page.setViewportSize(tamanho);
}

async function abrirDoTreinador(page: Page, largura: number, extra: RespostasApi = {}, tema = 'CLARO') {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => {
    try { localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })); } catch { /* sem armazenamento */ }
  }, [TREINADOR.id, tema] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'COMUNIDADE_MODERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /consultoria/gamificacao/regras': { corpo: REGRAS },
    ...extra,
  });
  await page.goto('/treinador/configuracoes/gamificacao');
  await expect(page.getByRole('heading', { name: 'O que o aluno vê' })).toBeVisible();
  return api;
}

const assentar = async (page: Page) => {
  await expect(page.getByRole('heading', { name: 'As patentes' })).toBeVisible();
  await esperarAssentar(page, CARTOES, 6);
};

const semRolagemLateral = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

/** Nenhum texto das patentes sai da caixa do próprio botão. */
const textosDentroDosBotoes = async (page: Page) =>
  expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-testid^="patente-"]')].flatMap((b) => {
    const caixa = b.getBoundingClientRect();
    const passeio = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    const fora: string[] = [];
    for (let no = passeio.nextNode(); no; no = passeio.nextNode()) {
      const r = document.createRange();
      r.selectNodeContents(no);
      const t = r.getBoundingClientRect();
      if (t.left < caixa.left - 0.5 || t.right > caixa.right + 0.5) fora.push(`${b.dataset.testid}: ${no.textContent}`);
    }
    return fora;
  }))).toEqual([]);

for (const largura of LARGURAS) {
  test(`treinador, ${largura} px: arranjo dos cartões, sem corte nem salto`, async ({ page }) => {
    const api = await abrirDoTreinador(page, largura);
    await assentar(page);
    await semRolagemLateral(page);
    await textosDentroDosBotoes(page);
    await conferirLayoutEstavel(page, CARTOES, 800);

    // Duas colunas na tela larga; uma no notebook e no celular, na ordem do pedido.
    const duas = largura >= 1920;
    await expect(page.getByTestId('gamificacao-coluna-2')).toHaveCount(duas ? 1 : 0);
    if (duas) {
      await conferirVaosEntreCartoes(page, 'css:[data-testid^="gamificacao-coluna-"] > [data-testid="cartao"]', 24);
    } else {
      const titulos = ['O que o aluno vê', 'As patentes', 'Como se ganha XP', 'Semana cumprida e sequência', 'Emblemas', 'Ranking do mês'];
      const topos = [];
      for (const t of titulos) topos.push((await caixaParada(page.getByRole('heading', { name: t, exact: true })))!.y);
      expect(topos).toEqual([...topos].sort((a, b) => a - b));
    }
    // As oito em linha no computador, em lista no celular.
    const ferro = (await caixaParada(page.getByTestId('patente-FERRO')))!;
    const lenda = (await caixaParada(page.getByTestId('patente-LENDA')))!;
    if (largura >= 1280) expect(Math.abs(lenda.y - ferro.y)).toBeLessThan(1);
    else expect(lenda.y).toBeGreaterThan(ferro.y + ferro.height * 6);
    expect(lenda.height).toBeGreaterThanOrEqual(44);
    // A prévia ao lado das chaves no computador; as chaves lado a lado na tela larga.
    const chave = (await caixaParada(page.getByRole('checkbox', { name: 'Patentes e emblemas' })))!;
    const ranking = (await caixaParada(page.getByRole('checkbox', { name: 'Ranking do mês' })))!;
    const previa = (await caixaParada(page.getByTestId('previa-do-inicio')))!;
    if (largura >= 1280) expect(previa.x).toBeGreaterThan(chave.x + chave.width);
    else expect(previa.y).toBeGreaterThan(ranking.y + ranking.height);
    if (duas) expect(Math.abs(ranking.y - chave.y)).toBeLessThan(1);

    // Abrir uma patente não troca nenhum cartão de coluna nem corta nada.
    await page.getByTestId('patente-BRONZE').click();
    await expect(page.getByTestId('detalhe-BRONZE')).toBeVisible();
    await semRolagemLateral(page);
    await capturar(page, `treinador-${largura}`);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('treinador: a tela mostra os valores do cálculo (patentes, XP, sequência, emblemas e ranking)', async ({ page }) => {
  test.setTimeout(120_000);
  await abrirDoTreinador(page, 1920);
  await assentar(page);

  expect(PATENTES).toHaveLength(8);
  for (const p of REGRAS.patentes) {
    const botao = page.getByTestId(`patente-${p.codigo}`);
    await expect(botao).toContainText(p.nome);
    await expect(botao).toContainText(xp(p.divisoes[0].xp));
    await expect(botao).toContainText(p.total === 1 ? '1 aluno' : `${p.total} alunos`);
    await botao.click();
    const detalhe = page.getByTestId(`detalhe-${p.codigo}`);
    for (const d of p.divisoes) await expect(detalhe.getByText(xp(d.xp), { exact: true })).toBeVisible();
    await expect(detalhe.getByText(p.divisoes.length === 3 ? `${p.nome} III` : p.nome, { exact: true })).toBeVisible();
  }
  await page.getByTestId('patente-DIAMANTE').click();
  await expect(page.getByText('Leva cerca de 1 ano e 3 meses para chegar, treinando 4 vezes por semana.')).toBeVisible();

  for (const [fonte, pontos] of [['TREINO', '10 XP'], ['PARCIAL', '5 XP'], ['SEMANA', '20 XP'], ['RECORDE', '15 XP'], ['EMBLEMA', '15 a 150 XP']]) {
    await expect(page.getByTestId(`xp-${fonte}`).getByText(pontos, { exact: true })).toBeVisible();
  }
  await expect(page.getByTestId('xp-exemplo')).toContainText('4 treinos completos + semana cumprida + 1 recorde = 75 XP na semana');
  await expect(page.getByText('2 alunos participam hoje')).toBeVisible();
  await expect(page.getByText('Conta o XP ganho no mês, inclusive o de emblema.')).toBeVisible();

  // Fechadas, as famílias mostram só os desenhos; abertas, os 54 com como ganha, raridade e XP.
  expect(EMBLEMAS_DAS_REGRAS).toHaveLength(54);
  await expect(page.locator('[data-testid^="regra-"]')).toHaveCount(0);
  for (const f of new Set(REGRAS.emblemas.map((e) => e.familia))) await page.getByTestId(`familia-${f}`).getByRole('button').first().click();
  await expect(page.locator('[data-testid^="regra-"]')).toHaveCount(54);
  const textos = await page.locator('[data-testid^="regra-"]').evaluateAll((els) => els.map((e) => [e.getAttribute('data-testid'), e.textContent ?? '']));
  for (const e of REGRAS.emblemas) {
    const texto = textos.find(([id]) => id === `regra-${e.codigo}`)![1];
    for (const parte of [e.nome, e.comoGanha, e.raridadeNome, ...(e.xp ? [xp(e.xp)] : [])]) expect(texto, e.codigo).toContain(parte);
    if (e.privado) expect(texto, e.codigo).not.toMatch(/ganh(ou|aram)|XP/);
  }
  await expect(page.getByTestId('familia-DIARIO')).toContainText('Não vale XP.');
  await expect(page.getByText('Reabrir um treino tira o XP dele e, se a semana deixar de estar cumprida, os 20 dela também.')).toBeVisible();
  await expect(page.getByTestId('familia-SECRETO')).toContainText('O aluno só descobre quando ganha.');
  await expect(page.getByTestId('familia-DIARIO')).toContainText('Os outros alunos não veem. A equipe com acesso a dados sensíveis vê na ficha.');
  await capturar(page, 'treinador-emblemas-abertos');
});

test('treinador: filtro dos emblemas abre as famílias com resultado, e o vazio oferece limpar', async ({ page }) => {
  await abrirDoTreinador(page, 1280);
  await assentar(page);
  await page.getByRole('button', { name: 'Raridade: Todas. Escolher.' }).click();
  await page.getByRole('option', { name: 'Lendário' }).click();
  const lendarios = EMBLEMAS_DAS_REGRAS.filter((e) => e.raridade === 'LENDARIO').length;
  await expect(page.locator('[data-testid^="regra-"]')).toHaveCount(lendarios);
  await expect(page.getByText(`${lendarios} de 54 emblemas`)).toBeVisible();
  await page.getByRole('button', { name: 'Família: Todas. Escolher.' }).click();
  await page.getByRole('option', { name: 'Diário' }).click();
  await expect(page.getByText('Nenhum emblema com esses filtros.')).toBeVisible();
  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(page.getByText('54 emblemas', { exact: true })).toBeVisible();
  await expect(page.locator('[data-testid^="regra-"]')).toHaveCount(0);
});

test('treinador: o nome no detalhe abre a ficha; sem permissão de ver aluno fica só a contagem', async ({ page }) => {
  const semNomes: RegrasDaGamificacao = { ...REGRAS, patentes: REGRAS.patentes.map((p) => ({ ...p, alunos: null })) };
  let regras = REGRAS;
  await abrirDoTreinador(page, 1280, { 'GET /consultoria/gamificacao/regras': (_p, route) => json(route, regras) });
  await assentar(page);
  await page.getByTestId('patente-FERRO').click();
  await expect(page.getByText('É onde todo mundo começa.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Pessoa Dois' })).toHaveAttribute('href', '/treinador/alunos/a2');

  regras = semNomes;
  await page.reload();
  await assentar(page);
  await page.getByTestId('patente-FERRO').click();
  await expect(page.getByTestId('patente-FERRO')).toContainText('2 alunos');
  await expect(page.getByTestId('detalhe-FERRO')).not.toContainText('nesta patente');
});

for (const largura of [390, 1280]) {
  test(`treinador, ${largura} px: "Ver na lista de alunos" abre Alunos pela patente, e o painel troca e tira o filtro`, async ({ page }) => {
    const api = await abrirDoTreinador(page, largura, { 'GET /alunos': { corpo: { itens: [], total: 0 } } });
    const pedido = () => api.pedidos.filter((p) => p.metodo === 'GET' && p.caminho === '/alunos').at(-1)?.busca;
    await assentar(page);
    await page.getByTestId('patente-BRONZE').click();
    const link = page.getByTestId('detalhe-BRONZE').getByRole('link', { name: 'Ver na lista de alunos' });
    await expect(link).toHaveAttribute('href', '/treinador/alunos?meus=false&patente=BRONZE');
    await link.click();

    await expect(page.getByRole('button', { name: 'Tirar filtro: Patente: Bronze' })).toBeVisible();
    await expect.poll(() => pedido()?.get('patente')).toBe('BRONZE');
    expect(pedido()?.get('meus')).toBe('false');
    await semRolagemLateral(page);

    await page.getByRole('button', { name: /^Filtros, / }).click();
    const painel = page.getByRole('dialog', { name: 'Filtros de alunos' });
    const patentes = painel.getByRole('radiogroup', { name: 'Patente' });
    await expect(patentes.getByRole('radio', { name: 'Bronze', exact: true })).toBeChecked();
    await patentes.getByRole('radio', { name: 'Ouro', exact: true }).click();
    await painel.getByRole('button', { name: /^(Aplicar filtros|Mostrar)/ }).click();
    await expect.poll(() => pedido()?.get('patente')).toBe('OURO');
    await expect(page).toHaveURL(/patente=OURO/);
    await capturar(page, `lista-por-patente-${largura}`);

    await page.getByRole('button', { name: 'Tirar filtro: Patente: Ouro' }).click();
    await expect.poll(() => pedido()?.get('patente')).toBeNull();
    await expect(page).not.toHaveURL(/patente=/);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`treinador, ${largura} px: com a gamificação desligada não há link nem filtro de patente`, async ({ page }) => {
    const api = await abrirDoTreinador(page, largura, {
      'GET /consultoria/gamificacao': { corpo: { gamificacaoAtiva: false, rankingAtivo: false } },
      'GET /alunos': { corpo: { itens: [], total: 0 } },
    });
    await assentar(page);
    await page.getByTestId('patente-BRONZE').click();
    await expect(page.getByTestId('detalhe-BRONZE')).toContainText('nesta patente');
    await expect(page.getByRole('link', { name: 'Ver na lista de alunos' })).toHaveCount(0);

    await page.goto('/treinador/alunos?patente=BRONZE');
    await expect(page.getByRole('heading', { name: 'Alunos', exact: true })).toBeVisible();
    await expect.poll(() => api.pedidos.filter((p) => p.caminho === '/alunos').at(-1)?.busca.has('patente')).toBe(false);
    await expect(page.getByRole('button', { name: /^Tirar filtro: Patente/ })).toHaveCount(0);
    await page.getByRole('button', { name: /^Filtros/ }).click();
    const painel = page.getByRole('dialog', { name: 'Filtros de alunos' });
    await expect(painel).toBeVisible();
    await expect(painel.getByText('Patente')).toHaveCount(0);
  });
}

for (const [largura, tema] of [[390, 'ESCURO'], [1920, 'ESCURO']] as const) {
  test(`treinador: desligar tira o cartão da prévia e a explicação continua (${largura} px, ${tema})`, async ({ page }) => {
    await abrirDoTreinador(page, largura, { 'PUT /consultoria/gamificacao': (p, route) => json(route, p.corpo) }, tema);
    await assentar(page);
    const previa = page.getByTestId('previa-do-inicio');
    await expect(previa.getByText('Sua patente')).toBeVisible();
    await expect(previa.getByText('Bronze II', { exact: true })).toBeVisible();
    await page.getByRole('checkbox', { name: 'Patentes e emblemas' }).click();
    await expect(previa.getByText('Sua patente')).toHaveCount(0);
    await expect(previa.getByText('Início do aluno, sem o cartão da patente')).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Ranking do mês' })).toBeDisabled();
    await expect(page.getByText('Desligou e religou? O que os alunos fizeram no período conta.')).toBeVisible();
    for (const t of ['As patentes', 'Como se ganha XP', 'Semana cumprida e sequência', 'Emblemas', 'Ranking do mês']) {
      await expect(page.getByRole('heading', { name: t, exact: true })).toBeVisible();
    }
    await expect(page.getByText('Desligado', { exact: true })).toBeVisible();
    await expect(page.getByText('alunos participam hoje')).toHaveCount(0);
    await capturar(page, `desligada-${largura}`);
  });
}

test('treinador: consultoria sem aluno mostra zero em tudo, sem esconder', async ({ page }) => {
  await abrirDoTreinador(page, 390, { 'GET /consultoria/gamificacao/regras': { corpo: regrasDaEquipe() } });
  await assentar(page);
  for (const p of PATENTES) await expect(page.getByTestId(`patente-${p.codigo}`)).toContainText('0 alunos');
  await page.getByTestId('patente-LENDA').click();
  await expect(page.getByText('Nenhum aluno nesta patente agora.')).toBeVisible();
  await expect(page.getByText('Nenhum aluno participa hoje')).toBeVisible();
  await page.getByTestId('familia-TURMA').getByRole('button').first().click();
  await expect(page.getByText('Ninguém ganhou ainda')).toHaveCount(2);
});

test('treinador: a explicação falha sozinha, com as chaves funcionando, e tenta de novo', async ({ page }) => {
  let falha = true;
  await abrirDoTreinador(page, 1280, {
    'GET /consultoria/gamificacao/regras': (_p, route) => (falha ? json(route, erroApi(500, 'Falhou.').corpo, 500) : json(route, REGRAS)),
  });
  await expect(page.getByRole('checkbox', { name: 'Patentes e emblemas' })).toBeEnabled();
  await expect(page.getByTestId('previa-do-inicio')).toHaveCount(0);
  falha = false;
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await assentar(page);
});

const RESUMO: ResumoDaGamificacao = {
  ...RESUMO_SEM_TREINO, rankingAtivo: true, xp: 290, patente: { ...PATENTE_BRONZE, divisao: 3, inicio: 250, proximo: 410 }, seguinte: PATENTE_BRONZE,
};

async function abrirDoAluno(page: Page, largura: number, resumo = RESUMO, tema = 'CLARO') {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => {
    try { localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })); } catch { /* sem armazenamento */ }
  }, [ALUNO.id, tema] as const);
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'GET /aluno/gamificacao': { corpo: resumo },
    'GET /aluno/gamificacao/regras': { corpo: REGRAS_DO_ALUNO },
  });
  await page.goto('/aluno/conquistas');
  await expect(page.getByRole('heading', { name: 'Conquistas', exact: true })).toBeVisible();
  return api;
}

for (const [largura, tema] of [[360, 'CLARO'], [390, 'ESCURO'], [430, 'AREIA'], [1280, 'CLARO'], [1920, 'ESCURO']] as const) {
  test(`aluno, ${largura} px, ${tema}: "Como funciona" com a patente dele, sem secretos nem número de colega`, async ({ page }) => {
    const api = await abrirDoAluno(page, largura, RESUMO, tema);
    await page.getByRole('button', { name: 'Como funciona' }).click();
    const folha = page.getByRole('dialog', { name: 'Como funciona' });
    await expect(folha.getByText('Você está em Bronze III. Faltam 120 XP para Bronze II')).toBeVisible();
    await expect(folha.getByTestId('patente-BRONZE')).toContainText('Sua patente');
    await expect(folha.getByTestId('detalhe-BRONZE')).toContainText('Você está aqui');
    for (const p of PATENTES) await expect(folha.getByTestId(`patente-${p.codigo}`)).toContainText(xp(p.divisoes[0].xp));
    for (const t of ['As patentes', 'Como se ganha XP', 'Semana cumprida e sequência', 'Ranking do mês']) {
      await expect(folha.getByRole('heading', { name: t, exact: true })).toBeVisible();
    }
    await expect(folha.getByTestId('xp-exemplo')).toContainText('= 75 XP na semana');
    await textosDentroDosBotoes(page);
    await semRolagemLateral(page);
    const texto = (await folha.textContent()) ?? '';
    expect(texto).not.toMatch(/\d+ alunos?\b|participam? hoje|ganharam/);
    for (const e of EMBLEMAS_DAS_REGRAS.filter((x) => x.secreto)) expect(texto).not.toContain(e.comoGanha);
    await capturar(page, `aluno-${largura}`);
    await page.keyboard.press('Escape');
    await expect(folha).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('aluno: com o ranking desligado a explicação não fala dele; com a gamificação desligada não há "Como funciona"', async ({ page }) => {
  let resumo: ResumoDaGamificacao = { ...RESUMO, rankingAtivo: false };
  await abrirDoAluno(page, 390, resumo);
  await page.getByRole('button', { name: 'Como funciona' }).click();
  await expect(page.getByRole('heading', { name: 'Como se ganha XP' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ranking do mês' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Desligada depois de a tela abrir: a API responde sem patentes nem emblemas.
  await page.route('**/api/aluno/gamificacao/regras', (route) => json(route, { ...REGRAS_DO_ALUNO, patentes: [], emblemas: [] }));
  await page.getByRole('button', { name: 'Como funciona' }).click();
  await expect(page.getByRole('dialog', { name: 'Como funciona' }).getByText('Sua consultoria não está usando as conquistas.')).toBeVisible();

  resumo = { ...RESUMO, ativa: false, rankingAtivo: false };
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await abrirDoAluno(page, 390, resumo);
  await expect(page.getByText('Sua consultoria não está usando as conquistas.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Como funciona' })).toHaveCount(0);
});

test('aluno: erro da API na explicação oferece tentar de novo', async ({ page }) => {
  await abrirDoAluno(page, 390);
  await page.route('**/api/aluno/gamificacao/regras', (route) => json(route, erroApi(500, 'Falhou.').corpo, 500), { times: 1 });
  await page.getByRole('button', { name: 'Como funciona' }).click();
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByRole('heading', { name: 'As patentes' })).toBeVisible();
});
