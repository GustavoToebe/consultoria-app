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
  FERRO: [{ id: 'a1', nome: 'Pessoa Um', xp: 30 }, { id: 'a2', nome: 'Pessoa Dois', xp: 68 }],
  BRONZE: [{ id: 'a3', nome: 'Pessoa Três de Nome Bastante Comprido da Silva', xp: 250 }],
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
  await expect(page.getByRole('heading', { name: 'Os elos' })).toBeVisible();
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
      const titulos = ['O que o aluno vê', 'Os elos', 'Como se ganha XP', 'Semana cumprida e sequência', 'Emblemas', 'Ranking da pré-temporada'];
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
    // As duas chaves, cada uma no seu cartão com o exemplo: lado a lado e iguais no computador, uma por linha no celular.
    const chave = (await caixaParada(page.getByTestId('chave-patentes')))!;
    const ranking = (await caixaParada(page.getByTestId('chave-ranking')))!;
    expect(Math.abs(ranking.width - chave.width)).toBeLessThanOrEqual(1);
    if (largura >= 1280) {
      expect(Math.abs(ranking.y - chave.y)).toBeLessThan(1);
      expect(Math.abs(ranking.height - chave.height)).toBeLessThanOrEqual(1);
      // Ocupam o cartão inteiro, sem faixa vazia ao lado.
      const cartao = (await caixaParada(page.getByTestId('cartao').first()))!;
      expect(cartao.x + cartao.width - (ranking.x + ranking.width)).toBeLessThanOrEqual(24);
    } else expect(ranking.y).toBeGreaterThan(chave.y + chave.height);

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
    await expect(detalhe.getByRole('heading', { name: p.nome, exact: true })).toBeVisible();
    // As três divisões com o XP e a contagem; a Lenda não tem divisão.
    const divisoes = detalhe.getByRole('group', { name: 'Divisões' });
    await expect(divisoes).toHaveCount(p.divisoes.length === 3 ? 1 : 0);
    for (const [i, d] of p.divisoes.length === 3 ? p.divisoes.entries() : []) await expect(divisoes).toContainText(new RegExp(`${p.nome} ${['III', 'II', 'I'][i]}\\s(· )?${xp(d.xp).replace('.', '\\.')} · `));
  }
  await page.getByTestId('patente-DIAMANTE').click();
  await expect(page.getByText('Leva cerca de 1 ano e 3 meses para chegar, treinando 4 vezes por semana.')).toBeVisible();

  for (const [fonte, pontos] of [['TREINO', '10 XP'], ['PARCIAL', '5 XP'], ['SEMANA', '20 XP'], ['RECORDE', '15 XP'], ['EMBLEMA', '15 a 150 XP']]) {
    await expect(page.getByTestId(`xp-${fonte}`).getByText(pontos, { exact: true })).toBeVisible();
  }
  await expect(page.getByTestId('xp-exemplo')).toContainText('4 treinos completos + semana cumprida + 1 recorde = 75 XP na semana');
  await expect(page.getByText('2 alunos participam hoje')).toBeVisible();
  await expect(page.getByText('Conta todo o XP até aqui, inclusive o de emblema. Em "Este mês", só o que foi ganho no mês.')).toBeVisible();

  // Fechadas, as famílias mostram só os desenhos; abertas, os 57 com como ganha, raridade e XP.
  expect(EMBLEMAS_DAS_REGRAS).toHaveLength(57);
  await expect(page.locator('[data-testid^="regra-"]')).toHaveCount(0);
  for (const f of new Set(REGRAS.emblemas.map((e) => e.familia))) await page.getByTestId(`familia-${f}`).getByRole('button').first().click();
  await expect(page.locator('[data-testid^="regra-"]')).toHaveCount(57);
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
  await expect(page.getByText(`${lendarios} de 57 emblemas`)).toBeVisible();
  await page.getByRole('button', { name: 'Família: Todas. Escolher.' }).click();
  await page.getByRole('option', { name: 'Diário' }).click();
  await expect(page.getByText('Nenhum emblema com esses filtros.')).toBeVisible();
  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(page.getByText('57 emblemas', { exact: true })).toBeVisible();
  await expect(page.locator('[data-testid^="regra-"]')).toHaveCount(0);
});

test('treinador: o nome no detalhe abre a ficha; sem permissão de ver aluno fica só a contagem', async ({ page }) => {
  const semNomes: RegrasDaGamificacao = { ...REGRAS, patentes: REGRAS.patentes.map((p) => ({ ...p, alunos: null })) };
  let regras = REGRAS;
  await abrirDoTreinador(page, 1280, { 'GET /consultoria/gamificacao/regras': (_p, route) => json(route, regras) });
  await assentar(page);
  await page.getByTestId('patente-FERRO').click();
  await expect(page.getByText('É onde todo mundo começa.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Pessoa Dois, Ferro III, faltam 12 XP para Ferro II. Abrir ficha.' })).toHaveAttribute('href', '/treinador/alunos/a2');

  regras = semNomes;
  await page.reload();
  await assentar(page);
  await page.getByTestId('patente-FERRO').click();
  await expect(page.getByTestId('patente-FERRO')).toContainText('2 alunos');
  await expect(page.getByTestId('detalhe-FERRO')).toContainText(/Ferro III\s(· )?0 XP/);
  await expect(page.getByRole('list', { name: 'Alunos neste elo' })).toHaveCount(0);
  await expect(page.getByTestId('detalhe-FERRO').getByRole('button')).toHaveCount(0);
});

/** 128 em Ferro: 96 na III, 20 na II e 12 na I. Só o Lucas está a 12 XP de subir. */
const CHEIA = regrasDaEquipe({
  FERRO: [
    { id: 'lucas', nome: 'Lucas Fictício', xp: 68 },
    ...Array.from({ length: 127 }, (_, i) => ({
      id: `n${i + 1}`, nome: `Aluno ${String(i + 1).padStart(3, '0')} de Nome Fictício Bastante Comprido da Silva`,
      xp: i < 95 ? (i * 5) % 60 : i < 115 ? 80 + ((i * 5) % 60) : 160 + ((i * 5) % 60),
    })),
  ],
  LENDA: [{ id: 'lia', nome: 'Lia Fictícia', xp: 15340 }],
});
const COM_CHEIA: RespostasApi = { 'GET /consultoria/gamificacao/regras': { corpo: CHEIA } };

for (const [largura, tema, colunas] of [[360, 'ESCURO', 1], [390, 'CLARO', 1], [430, 'CLARO', 1], [1280, 'ESCURO', 2], [1366, 'CLARO', 2], [1920, 'CLARO', 2], [2560, 'ESCURO', 3], [3440, 'CLARO', 4]] as const) {
  test(`alunos da patente, ${largura} px, ${tema}: 128 alunos em ${colunas} coluna(s) iguais, 12 por página, sem esticar nem cortar`, async ({ page }) => {
    const api = await abrirDoTreinador(page, largura, COM_CHEIA, tema);
    await assentar(page);
    await page.getByTestId('patente-FERRO').click();
    const lista = page.getByRole('list', { name: 'Alunos neste elo' });
    await expect(lista.getByRole('listitem')).toHaveCount(12);
    const cheia = (await caixaParada(lista))!;
    const linhas = await lista.getByRole('link').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.left), l: Math.round(r.width), a: r.height }; }));
    expect(new Set(linhas.map((l) => l.x)).size).toBe(colunas);
    expect(Math.max(...linhas.map((l) => l.l)) - Math.min(...linhas.map((l) => l.l))).toBeLessThanOrEqual(1);
    for (const l of linhas) expect(l.a).toBeGreaterThanOrEqual(44);
    expect(cheia.height).toBeLessThan((12 / colunas) * 73);
    await semRolagemLateral(page);
    // Só o nome pode ter reticências, e o cortado ainda mostra 120 px; o progresso aparece inteiro, numa linha.
    const textos = await lista.getByRole('link').evaluateAll((els) => els.map((e) => {
      const de = (t: RegExp) => [...e.querySelectorAll<HTMLElement>('div[dir]')].find((d) => t.test(d.textContent ?? ''))!;
      const progresso = de(/^Faltam/);
      const nome = de(/^(Aluno|Lucas)/);
      return { nomeCortado: nome.scrollWidth > nome.clientWidth ? nome.clientWidth : null, cortado: progresso.scrollWidth > progresso.clientWidth, altura: progresso.clientHeight };
    }));
    for (const t of textos) {
      expect(t).toMatchObject({ cortado: false, altura: 18 });
      if (t.nomeCortado !== null) expect(t.nomeCortado).toBeGreaterThanOrEqual(120);
    }

    // As divisões mais baixas que antes, e a última página (8 de 20) guarda a altura da cheia.
    const ferroII = page.getByRole('button', { name: 'Ferro II · 80 XP · 20 alunos' });
    const caixa = (await caixaParada(ferroII))!;
    expect(caixa.height).toBeGreaterThanOrEqual(44);
    expect(caixa.height).toBeLessThanOrEqual(60);
    // No computador as três ficam na mesma linha; escolher não muda o tamanho de nenhuma.
    const ferroI = (await caixaParada(page.getByRole('button', { name: 'Ferro I · 160 XP · 12 alunos' })))!;
    if (largura >= 1280) expect(Math.abs(ferroI.y - caixa.y)).toBeLessThan(1);
    await capturar(page, `alunos-${largura}`);
    await ferroII.click();
    expect(await caixaParada(ferroII)).toMatchObject({ width: caixa.width, height: caixa.height });
    await expect(page.getByText('20 alunos', { exact: true })).toBeVisible();
    await page.getByRole('navigation', { name: 'Paginação dos alunos do elo' }).getByRole('button', { name: 'Próxima' }).click();
    await expect(lista.getByRole('listitem')).toHaveCount(8);
    expect(Math.abs((await caixaParada(lista))!.height - cheia.height)).toBeLessThanOrEqual(1);
    await semRolagemLateral(page);
    // Uma página só não guarda altura nenhuma.
    await page.getByRole('button', { name: 'Ferro I · 160 XP · 12 alunos' }).click();
    await expect(page.getByRole('navigation', { name: 'Paginação dos alunos do elo' })).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`alunos da patente, ${largura} px: divisão, busca, ordem e página filtram a lista, e a linha abre a ficha`, async ({ page }) => {
    const api = await abrirDoTreinador(page, largura, COM_CHEIA);
    await assentar(page);
    await page.getByTestId('patente-FERRO').click();
    const detalhe = page.getByTestId('detalhe-FERRO');
    const lista = page.getByRole('list', { name: 'Alunos neste elo' });
    const linhas = lista.getByRole('link');
    const paginas = page.getByRole('navigation', { name: 'Paginação dos alunos do elo' });
    const naPagina = (n: number) => (largura < 768 ? expect(paginas.getByText(`Página ${n} de`)).toBeVisible() : expect(paginas.locator('[aria-current="page"]')).toHaveText(String(n)));
    await expect(detalhe.getByText('É onde todo mundo começa.')).toBeVisible();
    await expect(detalhe.getByText('128 alunos', { exact: true })).toBeVisible();

    // Já vem em "Mais perto de subir"; "Quase lá" só para quem está a 20 XP ou menos.
    await expect(linhas.first()).toHaveAccessibleName('Lucas Fictício, Ferro III, faltam 12 XP para Ferro II. Abrir ficha.');
    await expect(linhas.first()).toHaveAttribute('href', '/treinador/alunos/lucas');
    await expect(linhas.first()).toContainText('Quase lá');
    await expect(lista.getByText('Quase lá')).toHaveCount(1);

    // Trocar a ordem, a divisão ou a busca volta para a página 1.
    await paginas.getByRole('button', { name: 'Próxima' }).click();
    await naPagina(2);
    await expect(linhas.first()).not.toContainText('Lucas');
    await page.getByRole('button', { name: 'Ordem: Mais perto de subir. Escolher.' }).click();
    await page.getByRole('option', { name: 'Nome' }).click();
    await naPagina(1);
    await expect(linhas.first()).toContainText('Aluno 001');
    await paginas.getByRole('button', { name: 'Próxima' }).click();
    const ferroIII = detalhe.getByRole('button', { name: 'Ferro III · 0 XP · 96 alunos' });
    await expect(ferroIII.locator('svg')).toHaveCount(1);
    await ferroIII.click();
    await naPagina(1);
    await expect(ferroIII).toHaveAttribute('aria-pressed', 'true');
    await expect(ferroIII.locator('svg')).toHaveCount(2);
    await expect(detalhe.getByText('96 alunos', { exact: true })).toBeVisible();
    await ferroIII.click();
    await expect(ferroIII).toHaveAttribute('aria-pressed', 'false');
    await expect(detalhe.getByText('128 alunos', { exact: true })).toBeVisible();

    const busca = page.getByRole('textbox', { name: 'Buscar aluno pelo nome' });
    await busca.fill('ninguem');
    await expect(detalhe.getByText('Nenhum aluno com esse nome neste elo.')).toBeVisible();
    await expect(lista).toHaveCount(0);
    await page.getByRole('button', { name: 'Limpar busca' }).click();
    await expect(busca).toHaveValue('');
    await expect(busca).toBeFocused();
    await busca.fill('LUCAS ficticio');
    await expect(linhas).toHaveCount(1);
    await expect(detalhe.getByText('1 aluno', { exact: true })).toBeVisible();

    if (largura >= 1280) {
      const fundo = () => linhas.first().evaluate((e) => getComputedStyle(e).backgroundColor);
      // O mouse ficou onde estava o "Limpar busca", em cima da linha.
      await page.mouse.move(0, 0);
      const antes = await fundo();
      await linhas.first().hover();
      await expect.poll(fundo).not.toBe(antes);
      expect(await linhas.first().getByText('Lucas Fictício').evaluate((e) => getComputedStyle(e).textDecorationLine)).toBe('none');
    }
    await linhas.first().click();
    await expect(page).toHaveURL(/\/treinador\/alunos\/lucas/);
    expect(api.pedidos.some((p) => p.caminho === '/alunos/lucas')).toBe(true);
  });

  test(`alunos da patente, ${largura} px: a vazia diz quem está mais perto e a Lenda mostra só o XP`, async ({ page }) => {
    await abrirDoTreinador(page, largura, {
      'GET /consultoria/gamificacao/regras': { corpo: regrasDaEquipe({ FERRO: [{ id: 'l1', nome: 'Lucas Fictício', xp: 165 }, { id: 'l2', nome: 'Bia Fictícia', xp: 20 }], LENDA: CHEIA.patentes[7].alunos! }) },
    });
    await assentar(page);
    await page.getByTestId('patente-BRONZE').click();
    const bronze = page.getByTestId('detalhe-BRONZE');
    await expect(bronze.getByText('Ninguém chegou aqui ainda.')).toBeVisible();
    await expect(bronze).toContainText('O mais perto é Lucas: faltam 85 XP.');
    await expect(bronze.getByRole('link', { name: 'Lucas', exact: true })).toHaveAttribute('href', '/treinador/alunos/l1');
    await expect(bronze.getByRole('button')).toHaveCount(0);

    await page.getByTestId('patente-LENDA').click();
    const lenda = page.getByTestId('detalhe-LENDA');
    await expect(lenda.getByRole('link', { name: 'Lia Fictícia, Lenda, 15.340 XP. Abrir ficha.' })).toBeVisible();
    await expect(lenda.getByRole('group', { name: 'Divisões' })).toHaveCount(0);
    await expect(lenda).not.toContainText('Faltam');
    await semRolagemLateral(page);
  });
}

for (const largura of [390, 1280]) {
  test(`treinador, ${largura} px: "Ver na lista de alunos" abre Alunos pela patente, e o painel troca e tira o filtro`, async ({ page }) => {
    const api = await abrirDoTreinador(page, largura, { 'GET /alunos': { corpo: { itens: [], total: 0 } } });
    const pedido = () => api.pedidos.filter((p) => p.metodo === 'GET' && p.caminho === '/alunos').at(-1)?.busca;
    await assentar(page);
    await page.getByTestId('patente-BRONZE').click();
    const link = page.getByTestId('detalhe-BRONZE').getByRole('link', { name: 'Ver na lista de alunos' });
    await expect(link).toHaveAttribute('href', '/treinador/alunos?meus=false&patente=BRONZE');
    await link.click();

    await expect(page.getByRole('button', { name: 'Tirar filtro: Elo: Bronze' })).toBeVisible();
    await expect.poll(() => pedido()?.get('patente')).toBe('BRONZE');
    expect(pedido()?.get('meus')).toBe('false');
    await semRolagemLateral(page);

    await page.getByRole('button', { name: /^Filtros, / }).click();
    const painel = page.getByRole('dialog', { name: 'Filtros de alunos' });
    const patentes = painel.getByRole('radiogroup', { name: 'Elo' });
    await expect(patentes.getByRole('radio', { name: 'Bronze', exact: true })).toBeChecked();
    await patentes.getByRole('radio', { name: 'Ouro', exact: true }).click();
    await painel.getByRole('button', { name: /^(Aplicar filtros|Mostrar)/ }).click();
    await expect.poll(() => pedido()?.get('patente')).toBe('OURO');
    await expect(page).toHaveURL(/patente=OURO/);
    await capturar(page, `lista-por-patente-${largura}`);

    await page.getByRole('button', { name: 'Tirar filtro: Elo: Ouro' }).click();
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
    await expect(page.getByRole('list', { name: 'Alunos neste elo' }).getByRole('listitem')).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Ver na lista de alunos' })).toHaveCount(0);

    await page.goto('/treinador/alunos?patente=BRONZE');
    await expect(page.getByRole('heading', { name: 'Alunos', exact: true })).toBeVisible();
    await expect.poll(() => api.pedidos.filter((p) => p.caminho === '/alunos').at(-1)?.busca.has('patente')).toBe(false);
    await expect(page.getByRole('button', { name: /^Tirar filtro: Elo/ })).toHaveCount(0);
    await page.getByRole('button', { name: /^Filtros/ }).click();
    const painel = page.getByRole('dialog', { name: 'Filtros de alunos' });
    await expect(painel).toBeVisible();
    await expect(painel.getByText('Elo', { exact: true })).toHaveCount(0);
  });
}

for (const [largura, tema] of [[390, 'ESCURO'], [1920, 'ESCURO']] as const) {
  test(`treinador: desligar apaga os exemplos sem mudar o tamanho e a explicação continua (${largura} px, ${tema})`, async ({ page }) => {
    await abrirDoTreinador(page, largura, { 'PUT /consultoria/gamificacao': (p, route) => json(route, p.corpo) }, tema);
    await assentar(page);
    const patentes = page.getByTestId('chave-patentes');
    const ranking = page.getByTestId('chave-ranking');
    const apagado = (cartao: 'patentes' | 'ranking') => page.getByTestId(`chave-${cartao}-exemplo`).evaluate((e) => Number(getComputedStyle(e).opacity) < 1);
    await expect(patentes).toContainText('Elo no Início, emblemas e aviso a cada conquista.');
    await expect(patentes.getByText('Bronze II', { exact: true })).toBeVisible();
    await expect(patentes.getByText('467 XP', { exact: true })).toBeVisible();
    await expect(patentes.getByText('Emblema', { exact: true })).toHaveCount(3);
    await expect(ranking).toContainText('A entrada é automática e o aluno pode sair.');
    await expect(ranking.getByText('Aluno B (você)', { exact: true })).toBeVisible();
    const alturas = async () => [(await caixaParada(patentes))!.height, (await caixaParada(ranking))!.height];
    const antes = await alturas();
    // Só o ranking: o outro exemplo continua aceso.
    await page.getByRole('checkbox', { name: 'Ranking da pré-temporada' }).click();
    await expect.poll(() => apagado('ranking')).toBe(true);
    expect(await apagado('patentes')).toBe(false);
    await page.getByRole('checkbox', { name: 'Elos e emblemas' }).click();
    await expect.poll(() => apagado('patentes')).toBe(true);
    expect(await apagado('ranking')).toBe(true);
    await expect(ranking.getByText('Ligue "Elos e emblemas" para usar o ranking.')).toBeVisible();
    expect(await alturas()).toEqual(antes);
    await expect(page.getByRole('checkbox', { name: 'Ranking da pré-temporada' })).toBeDisabled();
    await expect(page.getByText('Desligou e religou? O que os alunos fizeram no período conta.')).toBeVisible();
    for (const t of ['Os elos', 'Como se ganha XP', 'Semana cumprida e sequência', 'Emblemas', 'Ranking da pré-temporada']) {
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
  await expect(page.getByText('Ninguém chegou aqui ainda.')).toBeVisible();
  await expect(page.getByText('O mais perto é')).toHaveCount(0);
  await expect(page.getByText('Nenhum aluno participa hoje')).toBeVisible();
  await page.getByTestId('familia-TURMA').getByRole('button').first().click();
  await expect(page.getByText('Ninguém ganhou ainda')).toHaveCount(2);
});

test('treinador: a explicação falha sozinha, com as chaves funcionando, e tenta de novo', async ({ page }) => {
  let falha = true;
  await abrirDoTreinador(page, 1280, {
    'GET /consultoria/gamificacao/regras': (_p, route) => (falha ? json(route, erroApi(500, 'Falhou.').corpo, 500) : json(route, REGRAS)),
  });
  await expect(page.getByRole('checkbox', { name: 'Elos e emblemas' })).toBeEnabled();
  // Os exemplos são fixos: aparecem mesmo sem as regras.
  await expect(page.getByTestId('chave-patentes').getByText('Bronze II', { exact: true })).toBeVisible();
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
  test(`aluno, ${largura} px, ${tema}: "Como funciona" com o elo dele e a contagem por elo, sem secretos nem nome de colega`, async ({ page }) => {
    const api = await abrirDoAluno(page, largura, RESUMO, tema);
    await page.getByRole('button', { name: 'Como funciona' }).click();
    const folha = page.getByRole('dialog', { name: 'Como funciona' });
    await expect(folha.getByText('Você está em Bronze III. Faltam 120 XP para Bronze II')).toBeVisible();
    await expect(folha.getByTestId('patente-BRONZE')).toContainText('Você está aqui');
    await expect(folha.getByTestId('detalhe-BRONZE')).toHaveCount(largura >= 1280 ? 1 : 0);
    for (const p of REGRAS_DO_ALUNO.patentes) {
      await expect(folha.getByTestId(`patente-${p.codigo}`)).toContainText(xp(p.divisoes[0].xp));
      await expect(folha.getByTestId(`patente-${p.codigo}`)).toContainText(p.total === 1 ? '1 aluno' : `${p.total} alunos`);
    }
    for (const t of ['Os elos', 'Como se ganha XP', 'Semana cumprida e sequência', 'Ranking da pré-temporada']) {
      await expect(folha.getByRole('heading', { name: t, exact: true })).toBeVisible();
    }
    await expect(folha.getByTestId('xp-exemplo')).toContainText('= 75 XP na semana');
    await textosDentroDosBotoes(page);
    await semRolagemLateral(page);
    const texto = (await folha.textContent()) ?? '';
    expect(texto).not.toMatch(/participam? hoje|ganharam/);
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
  await expect(page.getByRole('heading', { name: 'Ranking da pré-temporada' })).toHaveCount(0);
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
  await expect(page.getByRole('heading', { name: 'Os elos' })).toBeVisible();
});

for (const [largura, tema] of [[360, 'CLARO'], [390, 'ESCURO'], [1280, 'CLARO'], [1920, 'ESCURO']] as const) {
  test(`aluno, ${largura} px, ${tema}: "Elos" com a Lenda em cima, onde ele está, quanto falta e o elo grande`, async ({ page }) => {
    const api = await abrirDoAluno(page, largura, RESUMO, tema);
    await page.getByRole('button', { name: 'Ver elos' }).click();
    const folha = page.getByRole('dialog', { name: 'Elos' });
    const linha = (codigo: string) => folha.getByTestId(`patente-${codigo}`);
    await expect(linha('BRONZE')).toHaveAccessibleName('Bronze, 250 XP, Você está aqui, 8 alunos');
    await expect(linha('PRATA')).toHaveAccessibleName('Prata, 750 XP, Faltam 460 XP, 5 alunos');
    await expect(linha('FERRO')).toHaveAccessibleName('Ferro, 0 XP, Você já passou por aqui, 12 alunos');
    const topos = [];
    for (const p of [...PATENTES].reverse()) topos.push((await caixaParada(linha(p.codigo)))!.y);
    expect(topos).toEqual([...topos].sort((a, b) => a - b));
    expect((await caixaParada(linha('LENDA')))!.height).toBeGreaterThanOrEqual(44);
    await textosDentroDosBotoes(page);
    await capturar(page, `elos-${largura}`);

    const aoLado = largura >= 1280;
    // Ao lado da lista o elo dele já vem aberto; no celular abre embaixo da linha, um por vez.
    await expect(folha.getByTestId('detalhe-BRONZE')).toHaveCount(aoLado ? 1 : 0);
    await linha('OURO').click();
    await expect(linha('OURO')).toHaveAttribute(aoLado ? 'aria-pressed' : 'aria-expanded', 'true');
    const ouro = folha.getByTestId('detalhe-OURO');
    await expect(ouro.getByTestId('elo-grande')).toBeVisible();
    await expect(ouro.getByRole('list', { name: 'Divisões' }).getByRole('listitem')).toHaveCount(3);
    await expect(folha.locator('[data-testid^="detalhe-"]')).toHaveCount(1);
    await semRolagemLateral(page);
    await capturar(page, `elos-aberto-${largura}`);
    await linha('OURO').click();
    await expect(ouro).toHaveCount(aoLado ? 1 : 0);
    await page.keyboard.press('Escape');
    await expect(folha).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('aluno: "Elos" abre pelo ranking e pelo cartão do Início; com "Reduzir animações" o elo aparece pronto', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrirDoAluno(page, 390);
  await page.getByRole('tab', { name: 'Ranking' }).click();
  await page.getByRole('button', { name: 'Todos os elos. Ver' }).click();
  const folha = page.getByRole('dialog', { name: 'Elos' });
  await folha.getByTestId('patente-LENDA').click();
  const grande = folha.getByTestId('elo-grande');
  await expect(grande).toHaveCSS('opacity', '1');
  await expect(folha.getByTestId('detalhe-LENDA').getByRole('list', { name: 'Divisões' })).toHaveCount(0);
  await page.goto('/aluno');
  await page.getByRole('button', { name: 'Ver elos' }).click();
  await expect(page.getByRole('dialog', { name: 'Elos' }).getByTestId('patente-BRONZE')).toContainText('Você está aqui');
});
