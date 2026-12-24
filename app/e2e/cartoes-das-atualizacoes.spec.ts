import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AtualizacaoDaLista, PontoDaLista, SituacaoAtualizacao } from '../src/api/tipos';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { itemDaLista } from './pontos-de-atencao-falsos';
import { caixaParada } from './layoutEstavel';

/**
 * Os cartões de "Atualizações para revisar" (15/12 e 21/12): há quanto tempo o envio espera à direita do nome, informações em
 * chips de uma linha só (nunca quebram no meio), um chip de treino (âmbar só com o ponto de poucos treinos), avatar ao lado do
 * nome (até 2 linhas, o nome inteiro na dica), responsável como miniatura só com mais de um na lista, o "Ordenar por" e a grade
 * de cartões iguais (a sobra só no fim da última linha). Só dados fictícios.
 */
const RESPONSAVEL = { id: 'c0000000-0000-4000-8000-0000000000aa', nome: 'Saraiva Fictício' };
const NOME_LONGO = 'Giovanna Ferraz de Arruda Guadagnoli Fictícia de Albuquerque Souza';
const OUTRO = { id: 'c0000000-0000-4000-8000-0000000000bb', nome: 'Marina Modelo' };
const poucosTreinos = (dias: number): PontoDaLista => ({ tipo: 'POUCOS_TREINOS', perguntaId: null, limiteVigente: 3, valorObservado: dias, rotulo: null });
const enviada = (dias: number) => new Date(Date.UTC(2026, 11, 15 - dias, 15, 0)).toISOString();
const pasta = { inicioDaPasta: '2026-12-11', fimDaPasta: '2026-12-13' };
const LISTA: AtualizacaoDaLista[] = [
  itemDaLista(1, 'Jéssica Fictícia', null, { enviadaEm: enviada(0), ...pasta, diasComTreino: 1, responsavelId: RESPONSAVEL.id }),
  itemDaLista(2, NOME_LONGO, null, { enviadaEm: enviada(1), ...pasta, diasComTreino: 0, responsavelId: RESPONSAVEL.id }),
  itemDaLista(3, 'Kaique Exemplo', null, { enviadaEm: enviada(3), ...pasta, diasComTreino: 5, responsavelId: OUTRO.id }),
  itemDaLista(4, 'Lara Teste', null, { enviadaEm: enviada(0), ...pasta, pastaAnterior: true, diasComTreino: 0, atencao: [poucosTreinos(0)], responsavelId: RESPONSAVEL.id }),
  itemDaLista(5, 'Miguel Modelo', null, { enviadaEm: enviada(2), ...pasta }),
  itemDaLista(6, 'Nina Amostra', null, { enviadaEm: enviada(0), ...pasta, diasComTreino: 2, atencao: [{ tipo: 'NOTA_ABAIXO', perguntaId: 'sono', limiteVigente: 5, valorObservado: 4, rotulo: 'Sono' }, poucosTreinos(2)] }),
  itemDaLista(7, 'Otávio Simulado', null, { enviadaEm: enviada(5), ...pasta, diasComTreino: 1 }),
];

async function abrir(page: Page, largura: number, { itens = LISTA, variosResponsaveis = true, situacao = 'PARA_REVISAR' }: { itens?: AtualizacaoDaLista[]; variosResponsaveis?: boolean; situacao?: SituacaoAtualizacao } = {}) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 1080 });
  await page.clock.setFixedTime(new Date('2026-12-15T15:00:00Z'));
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'ATUALIZACAO_RESPONDER'], regrasAtencaoHabilitada: true })),
    'GET /responsaveis': { corpo: [RESPONSAVEL, OUTRO] },
    'GET /atualizacoes/pagina': (_p, route) => json(route, { itens, total: itens.length, variosResponsaveis }),
    'GET /atualizacoes/contagens': (_p, route) => json(route, { PARA_REVISAR: itens.length, ATRASADAS: 0, AVISARAM_ATRASO: 0, PROXIMAS: 0 }),
  });
  await page.goto(`/treinador/atualizacoes?situacao=${situacao}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Atualizações' })).toBeVisible();
  await expect(page.getByTestId('cartao-da-atualizacao')).toHaveCount(itens.length);
  return api;
}

const caixa = async (l: Locator) => (await caixaParada(l))!;

for (const largura of [390, 1280, 1366, 1920, 2560, 3440]) {
  test(`cartões: espera ao lado do nome, um chip de treino, nome com dica e responsável (${largura}px)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura);
    const cartoes = page.getByTestId('cartao-da-atualizacao');

    // Nenhum chip quebra no meio: o texto tem uma linha só e o chip não passa da altura de uma linha mais o respiro.
    const chips = page.getByTestId('chip-da-atualizacao');
    expect(await chips.count()).toBeGreaterThanOrEqual(LISTA.length);
    for (const chip of await chips.all()) {
      expect((await caixa(chip)).height).toBeLessThanOrEqual(30);
      expect(await chip.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    }

    // No lugar do selo "Para revisar" (a aba já diz): o tempo de espera, com a data completa na dica; "em 15/12" não se repete.
    const cartao = (nome: string) => cartoes.filter({ hasText: nome });
    const espera = (nome: string) => cartao(nome).getByTestId('selo-da-atualizacao');
    const jessica = cartao('Jéssica Fictícia');
    await expect(espera('Jéssica Fictícia')).toHaveText('Enviada hoje');
    await expect(espera('Jéssica Fictícia')).toHaveAttribute('title', /^Enviada em 15\/12\/2026 às /);
    await expect(page.getByTestId('cartao-da-atualizacao').getByText('Para revisar', { exact: true })).toHaveCount(0);
    await expect(jessica.getByText('Pasta 11/12 – 13/12', { exact: true })).toBeVisible();
    await expect(jessica.getByText('1 dia com treino', { exact: true })).toBeVisible();
    await expect(jessica).not.toContainText('em 15/12');
    await expect(cartao('Lara Teste').getByText('Plano anterior', { exact: true })).toBeVisible();
    // Neutro até 2 dias; âmbar quando passa.
    const fundo = (c: Locator) => c.evaluate((el) => getComputedStyle(el).backgroundColor);
    const doSelo = (nome: string) => fundo(espera(nome).locator('xpath=./*[1]'));
    await expect(espera('Miguel Modelo')).toHaveText('Enviada há 2 dias');
    await expect(espera('Kaique Exemplo')).toHaveText('Enviada há 3 dias');
    expect(await doSelo('Miguel Modelo')).toBe(await doSelo('Jéssica Fictícia'));
    expect(await doSelo('Kaique Exemplo')).not.toBe(await doSelo('Jéssica Fictícia'));

    // Treino: um chip só por cartão, âmbar só com o ponto de poucos treinos (0 sem o ponto é neutro); sem o número, nenhum.
    const treino = (nome: string) => cartao(nome).getByTestId('chip-da-atualizacao').filter({ hasText: /treino/ });
    await expect(page.getByText(/Dias com treino registrado/)).toHaveCount(0);
    for (const a of LISTA) await expect(treino(a.nomeAluno!)).toHaveCount(typeof a.diasComTreino === 'number' ? 1 : 0);
    const ambar = await fundo(treino('Lara Teste'));
    const neutro = await fundo(treino('Kaique Exemplo'));
    expect(ambar).not.toBe(neutro);
    await expect(treino('Lara Teste')).toHaveText('Nenhum treino registrado');
    await expect(treino('Nina Amostra')).toHaveText('2 dias com treino');
    expect(await fundo(treino('Nina Amostra'))).toBe(ambar);
    await expect(cartao('Nina Amostra').getByText('Sono: 4', { exact: true })).toBeVisible();
    for (const nome of ['Lara Teste', 'Nina Amostra']) await expect(treino(nome)).toHaveAttribute('title', 'Poucos treinos registrados nesta pasta');
    await expect(treino('Giovanna')).toHaveText('Nenhum treino registrado');
    for (const nome of ['Giovanna', 'Jéssica Fictícia', 'Otávio Simulado']) expect(await fundo(treino(nome))).toBe(neutro);

    // Nome longo: até 2 linhas, o nome inteiro na dica.
    const nome = cartoes.filter({ hasText: 'Giovanna' }).getByTestId('nome-da-atualizacao');
    await expect(nome).toHaveAttribute('title', NOME_LONGO);
    const texto = nome.locator('xpath=.//*[normalize-space()][last()]');
    expect((await caixa(texto)).height).toBeLessThanOrEqual(22 * 2 + 2);
    // A espera não espreme o nome: o nome curto fica numa linha, com ela à direita no PC e embaixo no celular.
    const [doNome, daEspera] = [await caixa(jessica.getByTestId('nome-da-atualizacao')), await caixa(espera('Jéssica Fictícia'))];
    expect(doNome.height).toBeLessThanOrEqual(24);
    if (largura < 768) expect(daEspera.y).toBeGreaterThanOrEqual(doNome.y + doNome.height); else expect(daEspera.x).toBeGreaterThanOrEqual(doNome.x + doNome.width);

    // Responsável: miniatura com dica ao lado da espera; quem não tem não ganha nada.
    await expect(jessica.locator('[title="Responsável: Saraiva Fictício"]')).toHaveCount(1);
    await expect(cartao('Kaique Exemplo').locator('[title="Responsável: Marina Modelo"]')).toHaveCount(1);
    await expect(cartao('Miguel Modelo').locator('[title^="Responsável"]')).toHaveCount(0);

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // O cartão todo é o link, com o mesmo nome acessível de antes.
    await expect(page.getByRole('link', { name: /^Abrir atualização de Jéssica Fictícia, .*Para revisar, responsável Saraiva Fictício$/ })).toHaveCount(1);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

/** Itens com alturas naturais diferentes (com e sem pontos de atenção), para a altura igual não ser coincidência. */
const muitos = (n: number) => Array.from({ length: n }, (_, i) => itemDaLista(i + 1, i % 5 === 0 ? `${NOME_LONGO} ${i}` : `Aluno Fictício ${i}`, null, {
  enviadaEm: enviada(i % 4), ...pasta, diasComTreino: i, atencao: i === 1 ? [{ tipo: 'SIM', perguntaId: 'dor', limiteVigente: null, valorObservado: null, rotulo: 'Sentiu dores nos treinos' }] : [],
}));
for (const largura of [390, 1280, 1366, 1920, 2560, 3440]) {
  test(`grade: as mesmas colunas em todas as linhas e cartões iguais, com 4, 5, 13 e 14 itens (${largura}px)`, async ({ page }) => {
    for (const n of [4, 5, 13, 14]) {
      await abrir(page, largura, { itens: muitos(n) });
      const cartoes = page.getByTestId('cartao-da-atualizacao');
      await expect(cartoes).toHaveCount(n);
      // A grade começa em 1 coluna até medir a própria largura: espera o segundo cartão subir para a primeira linha.
      if (largura >= 1280) await expect.poll(async () => (await caixa(cartoes.nth(1))).y - (await caixa(cartoes.nth(0))).y).toBe(0);
      const caixas = await Promise.all((await cartoes.all()).map(caixa));
      const linhas = new Map<number, number[]>();
      for (const c of caixas) linhas.set(Math.round(c.y), [...(linhas.get(Math.round(c.y)) ?? []), Math.round(c.x)]);
      const porLinha = [...linhas.values()];
      const colunas = porLinha[0].length;
      if (largura >= 1280) expect(colunas).toBeGreaterThan(1); else expect(colunas).toBe(1);
      // Toda linha cheia tem o mesmo número de colunas, nas mesmas posições; só a última pode ter menos, a partir da esquerda.
      porLinha.forEach((xs, i) => {
        if (i < porLinha.length - 1) expect(xs).toHaveLength(colunas);
        xs.forEach((x, j) => expect(Math.abs(x - porLinha[0][j])).toBeLessThanOrEqual(1));
      });
      expect(porLinha).toHaveLength(Math.ceil(n / colunas));
      for (const c of caixas) {
        expect(Math.abs(c.width - caixas[0].width)).toBeLessThanOrEqual(1);
        if (colunas > 1) expect(Math.abs(c.height - caixas[0].height)).toBeLessThanOrEqual(1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
  });
}

test('responsável: a miniatura some quando a lista tem um responsável só', async ({ page }) => {
  await abrir(page, 1280, { itens: LISTA.filter((a) => a.responsavelId !== OUTRO.id), variosResponsaveis: false });
  await expect(page.locator('[title^="Responsável"]')).toHaveCount(0);
});

for (const largura of [390, 1280]) {
  test(`"Ordenar por" só em Para revisar: vai à API e à fila, e o texto diz a ordem em vigor (${largura}px)`, async ({ page }) => {
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura);
    const daLista = () => pedidos.filter((p) => p.caminho === '/atualizacoes/pagina').at(-1)!.busca;
    const ordenar = page.getByRole('radiogroup', { name: 'Ordenar por' });
    await expect(ordenar.getByRole('radio')).toHaveText(['Mais tempo esperando', 'Fim da pasta', 'Nome']);
    await expect(ordenar.getByRole('radio', { name: 'Mais tempo esperando' })).toBeChecked();
    const [grupo, ultima] = [await caixa(ordenar), await caixa(ordenar.getByRole('radio', { name: 'Nome', exact: true }))];
    expect(ultima.x + ultima.width).toBeLessThanOrEqual(Math.min(grupo.x + grupo.width, largura - 16) + 1);
    expect(daLista().get('ordem')).toBe('ENVIO');
    await expect(page.getByText('Quem espera há mais tempo primeiro.', { exact: true })).toBeVisible();
    await ordenar.getByRole('radio', { name: 'Nome', exact: true }).click();
    await expect.poll(() => daLista().get('ordem')).toBe('NOME');
    await expect(page).toHaveURL(/ordem=NOME/);
    await expect(page.getByText('Pelo nome do aluno, de A a Z.', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Abrir atualização de Jéssica/ })).toHaveAttribute('href', /&ordem=NOME/);
    await ordenar.getByRole('radio', { name: 'Mais tempo esperando' }).click();
    await expect(page).not.toHaveURL(/ordem=/);

    await page.getByRole('tab', { name: /^Atrasadas/ }).click();
    await expect.poll(() => daLista().get('situacao')).toBe('ATRASADAS');
    expect(daLista().has('ordem')).toBe(false);
    await expect(ordenar).toHaveCount(0);
    await expect(page.getByText('Pela data da atualização, da mais antiga para a mais nova.', { exact: true })).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('nas outras abas o selo fica: diz o prazo, que o nome da aba não diz', async ({ page }) => {
  const itens = [itemDaLista(1, 'Aluno Atrasado', null, { fase: 'ATRASADA', diasDeAtraso: 3, dataAtualizacao: '2026-12-12' })];
  await abrir(page, 1280, { itens, situacao: 'ATRASADAS' });
  await expect(page.getByTestId('selo-da-atualizacao')).toHaveText('Atrasada há 3 dias');
  await expect(page.getByTestId('chip-da-atualizacao')).toHaveText(['Data 12/12']);
});
