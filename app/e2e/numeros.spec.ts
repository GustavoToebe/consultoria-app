import { expect, test, type Page } from '@playwright/test';

import type { NumerosDaConsultoria } from '../src/api/tipos';
import { erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Números (plano larguras-das-telas, decisão 2; números (19/11)): indicadores no topo (4 por linha, 2 + 2 ou 1), mês em
 * MM/AAAA e duas colunas no PC largo, "Mês a mês" à esquerda e "Equipe hoje" à direita, com a mesma altura, e o glossário
 * "Como contamos" (recolhido, 14/12) numa linha própria embaixo, na largura toda; mais estreito empilham nessa ordem e no
 * celular as tabelas viram cartões. Nada rola na horizontal.
 * Contagens e nomes de membros fictícios.
 */
const NUMEROS: NumerosDaConsultoria = {
  meses: ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'].map((mes, i) => ({
    mes, parcial: i === 5, alunosAtivos: 30 + i, atualizacoesNoPrazo: 20 + i, atualizacoesAtrasadas: i === 0 ? null : i,
  })),
  equipe: [
    { usuarioId: 'u1', nome: 'Ana Fictícia', alunosAtivos: 32, limiteDeAlunos: 30, atualizacoesAtrasadas: 2, atualizacoesParaRevisar: 5 },
    { usuarioId: 'u2', nome: 'Bia Exemplo', alunosAtivos: 4, limiteDeAlunos: null, atualizacoesAtrasadas: 0, atualizacoesParaRevisar: 1 },
    { usuarioId: 'u3', nome: 'Carolina Nome Muito Comprido de Exemplo da Silva Fictícia', alunosAtivos: 30, limiteDeAlunos: 30, atualizacoesAtrasadas: 0, atualizacoesParaRevisar: 0 },
  ],
  semResponsavel: { alunosAtivos: 3, atualizacoesAtrasadas: 0, atualizacoesParaRevisar: 1 },
};
const SEM_EQUIPE: NumerosDaConsultoria = { ...NUMEROS, equipe: null, semResponsavel: null };

const MESES = 'Alunos ativos e atualizações de cada mês';
const EQUIPE = 'Alunos e atualizações de cada membro da equipe';
const REGRAS = /^Como contamos, /;

async function abrir(page: Page, largura: number, altura: number, opcoes: { numeros?: NumerosDaConsultoria; tamanhoTexto?: string; tema?: 'CLARO' | 'ESCURO'; veAtualizacoes?: boolean } = {}) {
  const { numeros = NUMEROS, tamanhoTexto, tema, veAtualizacoes = true } = opcoes;
  await page.setViewportSize({ width: largura, height: altura });
  if (tamanhoTexto || tema) {
    const preferencias = { ...(tamanhoTexto ? { tamanhoTexto } : {}), ...(tema ? { tema } : {}) };
    await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, p), [TREINADOR.id, JSON.stringify(preferencias)]);
  }
  const { naoTratadas, errosDaPagina } = await simularApi(page, {
    // ATUALIZACAO_LER + ALUNO_SENSIVEL_LER: o critério do painel para ver as contagens de atualização (e o motivo do "—").
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'EQUIPE_LER', ...(veAtualizacoes ? ['ATUALIZACAO_LER'] : [])] })),
    'GET /numeros': { corpo: numeros },
    // O menu conta os interessados novos e, com ATUALIZACAO_LER, as atualizações para revisar.
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
  });
  await page.goto('/treinador/numeros');
  await expect(page.getByRole('heading', { name: 'Números', level: 1 })).toBeVisible();
  await expect(page.getByText('Mês a mês', { exact: true })).toBeVisible();
  // A tela e as tabelas medem a própria largura e só então se arrumam (lado a lado, linhas ou cartões): espera os cartões
  // pararem no lugar por 300 ms antes de o teste medir.
  await page.waitForFunction(() => {
    const w = window as unknown as { __cartoes?: { medida: string; desde: number } };
    const medida = JSON.stringify([...document.querySelectorAll('[data-testid="cartao"]')].map((e) => {
      const r = e.getBoundingClientRect();
      return [r.x, r.y, r.width, r.height].map(Math.round);
    }));
    if (w.__cartoes?.medida !== medida) w.__cartoes = { medida, desde: performance.now() };
    return performance.now() - w.__cartoes.desde > 300;
  });
  return { naoTratadas, errosDaPagina };
}

const caixa = async (page: Page, rotulo: string) => {
  const c = await caixaParada(page.getByLabel(rotulo));
  if (!c) throw new Error(`${rotulo} sem caixa`);
  return c;
};
const caixaDasRegras = async (page: Page) => {
  const c = await caixaParada(page.getByRole('button', { name: REGRAS }));
  if (!c) throw new Error('Como contamos sem caixa');
  return c;
};

/** Nem a página nem as tabelas rolam ou cortam na horizontal, e nenhum título de coluna passa da própria célula. */
async function semRolagemHorizontal(page: Page, rotulos = [MESES, EQUIPE]) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  for (const rotulo of rotulos) {
    const tabela = page.getByLabel(rotulo);
    expect(await tabela.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    // Pela caixa do próprio texto (Range): alinhado à direita, o que vaza sai pela esquerda e o scrollWidth não conta.
    // Compara vizinhos, que precisam de 4 px entre si: o espaço no fim de uma linha quebrada passa um pouco da célula,
    // mas não chega a isso.
    const encostados = await tabela.locator('[role="columnheader"]').evaluateAll((els) => {
      const caixas = els.map((celula) => {
        const faixa = document.createRange();
        faixa.selectNodeContents(celula);
        return { texto: celula.textContent, caixa: faixa.getBoundingClientRect() };
      }).filter((c) => c.caixa.width > 0);
      return caixas.slice(1).map((c, i) => [caixas[i], c]).filter(([a, b]) => a.caixa.right + 4 > b.caixa.left).map(([a, b]) => `${a.texto} | ${b.texto}`);
    });
    expect(encostados).toEqual([]);
  }
}

/** Topo (y) de cada cartão de indicador, pelo rótulo acessível "rótulo: valor". */
const topos = async (page: Page, rotulos: RegExp[]) => Promise.all(rotulos.map(async (r) => (await caixaParada(page.getByLabel(r).first()))!.y));
// O mês atual do fixture é 11/2026: os títulos dizem "em novembro" (calculado do `mes` da API, não do relógio).
const INDICADORES = [/^Alunos ativos hoje: /, /^No prazo em novembro: /, /^Atrasadas em novembro: /, /^Para revisar: /];

// números (19/11): o que mudou na tela, numa largura de PC comum.
test('indicadores, mês em MM/AAAA, "Sem responsável" alinhado e "Como contamos" fechado até abrir', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280, 900);
  // Mês atual (11/2026): 35 ativos, 25 no prazo de 30, 5 atrasadas; para revisar 5 + 1 + 0 + 1.
  await expect(page.getByLabel('Alunos ativos hoje: 35')).toBeVisible();
  await expect(page.getByLabel('No prazo em novembro: 83,3%. 25 de 30 atualizações')).toBeVisible();
  await expect(page.getByLabel('Atrasadas em novembro: 5. Só as com prazo em novembro')).toBeVisible();
  await expect(page.getByLabel('Para revisar: 7. Hoje, somando a equipe')).toBeVisible();
  // 4 por linha em 1280.
  const y = await topos(page, INDICADORES);
  expect(Math.max(...y) - Math.min(...y)).toBeLessThan(2);
  const tabela = page.getByLabel(MESES);
  await expect(tabela.getByText('11/2026', { exact: true })).toBeVisible();
  await expect(tabela.getByText('06/2026', { exact: true })).toBeVisible();
  await expect(tabela.getByText('até hoje')).toHaveCount(1);
  await expect(tabela.getByText(/nov\/2026/)).toHaveCount(0);
  // "Sem responsável" não tem limite: só o número (14/12); "Bia" sem limite e "Ana" com 32 de 30.
  await expect(page.getByLabel(EQUIPE).getByLabel('3', { exact: true })).toBeVisible();
  await expect(page.getByLabel(EQUIPE).getByLabel('4, sem limite', { exact: true })).toBeVisible();
  await expect(page.getByLabel(EQUIPE).getByLabel('32 de 30', { exact: true })).toBeVisible();
  // O nome longo fica numa linha só, com o nome inteiro na dica.
  const nome = page.getByLabel(EQUIPE).getByText(/^Carolina Nome Muito/);
  expect(await nome.evaluate((e) => e.getBoundingClientRect().height)).toBeLessThan(30);
  await expect(page.locator('[title^="Carolina Nome Muito Comprido"]')).toHaveCount(1);
  // "Como contamos" é texto de consulta: nasce fechado e abre pelo botão (aria-expanded).
  const regras = page.getByRole('button', { name: REGRAS });
  await expect(regras).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('glossario-numeros')).toHaveCount(0);
  await regras.click();
  await expect(regras).toHaveAttribute('aria-expanded', 'true');
  const glossario = page.getByTestId('glossario-numeros');
  await expect(glossario.getByText('Alunos ativos no fim do mês', { exact: true })).toBeVisible();
  await expect(glossario.getByText('Na equipe, atrasadas', { exact: true })).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('indicadores sem dado e com zero: "—" com o motivo, zero sem tom, e sem a equipe "Para revisar" some', async ({ page }) => {
  const meses = NUMEROS.meses.map((m) => (m.parcial ? { ...m, atualizacoesNoPrazo: 0, atualizacoesAtrasadas: 0, alunosAtivos: null } : m));
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280, 900, { numeros: { ...SEM_EQUIPE, meses } });
  await expect(page.getByLabel('Alunos ativos hoje: —', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Alunos ativos hoje: —', { exact: true }).getByText('Sem dados')).toBeVisible();
  await expect(page.getByLabel('No prazo em novembro: —. Nenhuma atualização no mês')).toBeVisible();
  await expect(page.getByLabel('Atrasadas em novembro: 0. Só as com prazo em novembro')).toBeVisible();
  await expect(page.getByLabel(/^Para revisar: /)).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('numeros-1280-sem-dado.png') });
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

// 01/12: a API manda nulo e nulo no mês sem atualização contável (em 01/12 nada venceu ainda) e a quem não pode ver as
// atualizações; o cartão diz qual dos dois, nunca zero nem um "Sem dados" sem motivo.
test('mês atual sem atualização contável: "—" com o motivo; sem a permissão, o motivo é a permissão', async ({ page }) => {
  const meses = NUMEROS.meses.map((m) => (m.parcial ? { ...m, atualizacoesNoPrazo: null, atualizacoesAtrasadas: null } : m));
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280, 900, { numeros: { ...SEM_EQUIPE, meses } });
  await expect(page.getByLabel('No prazo em novembro: —. Nenhuma atualização enviada ou vencida até hoje', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Atrasadas em novembro: —. Nenhuma atualização enviada ou vencida até hoje. Só as com prazo em novembro', { exact: true })).toBeVisible();
  await expect(page.getByText(/sem dado no mês, não é zero/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('numeros-1280-mes-sem-atualizacao.png') });
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('sem ATUALIZACAO_LER: os cartões de atualização dizem que falta a permissão', async ({ page }) => {
  const meses = NUMEROS.meses.map((m) => ({ ...m, atualizacoesNoPrazo: null, atualizacoesAtrasadas: null }));
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280, 900, { numeros: { ...SEM_EQUIPE, meses }, veAtualizacoes: false });
  await expect(page.getByLabel('No prazo em novembro: —. Sem permissão para ver atualizações', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Atrasadas em novembro: —. Sem permissão para ver atualizações. Só as com prazo em novembro', { exact: true })).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

// Regra "sem faixa vazia" (07/12, design 4.19, mantida no plano de 08/12): sem o teto de 1440 de 02/12, o conteúdo ocupa a
// área toda ao lado do menu (240), só com o respiro lateral (28 da folga; 48 na ultralarga) de cada lado.
for (const tema of ['CLARO', 'ESCURO'] as const) {
  test(`2560 px (${tema}): o conteúdo ocupa a área toda, só com o respiro`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, 2560, 1440, { tema });
    const meses = await caixa(page, MESES);
    const equipe = await caixa(page, EQUIPE);
    expect(equipe.x).toBeGreaterThan(meses.x + meses.width);
    const esquerda = (await caixaParada(page.getByLabel(/^Alunos ativos hoje: /)))!.x;
    const indicador = (await caixaParada(page.getByLabel(/^Para revisar: /)))!;
    const direita = indicador.x + indicador.width;
    expect(esquerda - 240).toBeLessThanOrEqual(48 + 1);
    expect(2560 - direita).toBeLessThanOrEqual(48 + 20);
    // Folga de até 20: a direita inclui a faixa da barra de rolagem que o `RolagemComTopo` reserva (`scrollbar-gutter`).
    expect(Math.abs((esquerda - 240) - (2560 - direita))).toBeLessThan(20);
    expect(equipe.x + equipe.width).toBeLessThanOrEqual(direita);
    await semRolagemHorizontal(page);
    await page.screenshot({ path: test.info().outputPath(`numeros-2560-${tema.toLowerCase()}.png`) });
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('erro da API: a mensagem com "Tentar de novo" e nenhum indicador', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const { naoTratadas } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'EQUIPE_LER'] })),
    'GET /numeros': erroApi(500, 'Não foi possível carregar os números.'),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
  });
  await page.goto('/treinador/numeros');
  await expect(page.getByText('Não foi possível carregar os números.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Tentar de novo/ })).toBeVisible();
  await expect(page.getByLabel(/^Alunos ativos hoje: /)).toHaveCount(0);
  await expect(page.getByRole('button', { name: REGRAS })).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('numeros-1280-erro.png') });
  expect(naoTratadas).toEqual([]);
});

test('sem meses: o vazio explica e não há indicador nem tabela', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await (async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    const r = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES_TREINADOR })),
      'GET /numeros': { corpo: { meses: [], equipe: null, semResponsavel: null } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    });
    await page.goto('/treinador/numeros');
    return r;
  })();
  await expect(page.getByText('Sem números ainda')).toBeVisible();
  await expect(page.getByLabel(/^Alunos ativos hoje: /)).toHaveCount(0);
  await expect(page.getByLabel(MESES)).toHaveCount(0);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

// números (19/11): duas colunas sem buraco no PC largo, nos dois temas.
for (const [largura, altura, tema] of [[1920, 1080, 'ESCURO'], [1920, 1080, 'CLARO'], [1600, 900, 'CLARO']] as const) {
  test(`${largura} px (${tema}): "Mês a mês" à esquerda, "Equipe hoje" e "Como contamos" logo abaixo à direita`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura, altura, { tema });
    await expect(page.getByRole('table', { name: MESES })).toBeVisible();
    await expect(page.getByRole('table', { name: EQUIPE })).toBeVisible();
    const meses = await caixa(page, MESES);
    const equipe = await caixa(page, EQUIPE);
    expect(Math.abs(meses.y - equipe.y)).toBeLessThan(80);
    expect(equipe.x).toBeGreaterThan(meses.x + meses.width);
    const selo = await caixaParada(page.getByLabel(EQUIPE).getByText('de 30').first());
    expect(selo!.x + selo!.width).toBeLessThanOrEqual(equipe.x + equipe.width);
    // "Como contamos" (14/12) numa linha própria embaixo das duas colunas, começando na borda de "Mês a mês".
    const regras = await caixaDasRegras(page);
    expect(regras.y).toBeGreaterThan(Math.max(meses.y + meses.height, equipe.y + equipe.height));
    expect(Math.abs(regras.x - meses.x)).toBeLessThan(40);
    // Os 4 indicadores numa linha.
    const y = await topos(page, INDICADORES);
    expect(Math.max(...y) - Math.min(...y)).toBeLessThan(2);
    await semRolagemHorizontal(page);
    await page.screenshot({ path: test.info().outputPath(`numeros-${largura}-${tema.toLowerCase()}.png`), fullPage: true });
    // Aberto, o glossário fica embaixo, sem mexer nas colunas.
    await page.getByRole('button', { name: REGRAS }).click();
    await expect(page.getByTestId('glossario-numeros').getByText('Na equipe, atrasadas', { exact: true })).toBeVisible();
    expect((await caixa(page, MESES)).x).toBe(meses.x);
    await page.screenshot({ path: test.info().outputPath(`numeros-${largura}-${tema.toLowerCase()}-regras-abertas.png`), fullPage: true });
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('1920 px sem a equipe: "Como contamos" embaixo de "Mês a mês", e 3 indicadores', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1920, 1080, { numeros: SEM_EQUIPE });
  const meses = await caixa(page, MESES);
  const regras = await caixaDasRegras(page);
  expect(regras.y).toBeGreaterThan(meses.y + meses.height);
  expect(Math.abs(regras.x - meses.x)).toBeLessThan(40);
  await expect(page.getByLabel(/^Para revisar: /)).toHaveCount(0);
  const y = await topos(page, INDICADORES.slice(0, 3));
  expect(Math.max(...y) - Math.min(...y)).toBeLessThan(2);
  await semRolagemHorizontal(page, [MESES]);
  await page.screenshot({ path: test.info().outputPath('numeros-1920-sem-equipe.png'), fullPage: true });
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('1920 px com o texto extra: as tabelas pedem mais largura e empilham', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1920, 1080, { tamanhoTexto: 'EXTRA' });
  await expect(page.getByRole('table', { name: MESES })).toBeVisible();
  await expect(page.getByRole('table', { name: EQUIPE })).toBeVisible();
  const meses = await caixa(page, MESES);
  const equipe = await caixa(page, EQUIPE);
  expect(equipe.y).toBeGreaterThan(meses.y + meses.height);
  await semRolagemHorizontal(page);
  await page.screenshot({ path: test.info().outputPath('numeros-1920-texto-extra.png') });
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

// números (19/11): empilhado, a ordem é Mês a mês, Equipe hoje, Como contamos.
for (const [largura, altura, modo, tema] of [[1440, 900, 'table', 'CLARO'], [1280, 720, 'table', 'ESCURO'], [1280, 720, 'table', 'CLARO'], [1024, 768, 'table', 'CLARO'], [390, 844, 'list', 'CLARO'], [390, 844, 'list', 'ESCURO']] as const) {
  test(`${largura} px (${tema}): empilhadas (${modo === 'table' ? 'em colunas' : 'em cartões'})`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura, altura, { tema });
    await expect(page.getByRole(modo, { name: MESES })).toBeVisible();
    await expect(page.getByRole(modo, { name: EQUIPE })).toBeVisible();
    const meses = await caixa(page, MESES);
    const equipe = await caixa(page, EQUIPE);
    const regras = await caixaDasRegras(page);
    expect(equipe.y).toBeGreaterThan(meses.y + meses.height);
    expect(regras.y).toBeGreaterThan(equipe.y + equipe.height);
    await semRolagemHorizontal(page);
    // Na tabela o nome longo fica numa linha (reticências e dica); no cartão do celular, inteiro, em mais de uma linha.
    const alturaDoNome = await page.getByLabel(EQUIPE).getByText(/^Carolina Nome Muito/).evaluate((e) => e.getBoundingClientRect().height);
    if (modo === 'list') expect(alturaDoNome).toBeGreaterThan(30);
    else expect(alturaDoNome).toBeLessThan(30);
    await page.screenshot({ path: test.info().outputPath(`numeros-${largura}-${tema.toLowerCase()}.png`), fullPage: true });
    // A tela rola por dentro: a segunda captura mostra a equipe e "Como contamos" no fim.
    await page.getByRole('button', { name: REGRAS }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath(`numeros-${largura}-${tema.toLowerCase()}-fim.png`) });
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

// ---- 14/12 (`docs/planos/glossario-de-metricas-15-12.md`): glossário em linha própria, ⓘ, meses sem dado recolhidos ----

/** O texto que o ⓘ descreve (`aria-describedby`): o mesmo do balão. */
async function textoDaDica(page: Page, rotulo: string) {
  const id = await page.getByRole('button', { name: `Sobre ${rotulo}`, exact: true }).first().getAttribute('aria-describedby');
  return page.evaluate((i) => document.getElementById(i!)?.textContent, id);
}
/** As frases de antes do pedido (copiadas da `main` de 14/12), palavra por palavra. */
const ATIVOS = 'Alunos ativos no fim do mês: quem já estava cadastrado e não tinha sido inativado até o último dia do mês.';
const ATUALIZACOES = 'Atualização no prazo: enviada até a data limite. Atrasada: enviada depois dela ou ainda não enviada com a data já vencida.';
const DA_EQUIPE = 'Equipe: situação de hoje. Alunos ativos de cada membro como responsável, com o limite ao lado; "Sem responsável" junta quem não tem responsável ou tem um que não é mais membro ativo.';
const DA_EQUIPE_ATUALIZACOES = 'Na equipe, atrasadas: ainda não enviadas, com a data limite vencida, nos últimos 6 meses. Para revisar: enviadas e ainda não revisadas, de qualquer data.';

test('o ⓘ dos cartões e das tabelas tem a definição de sempre', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1920, 1080);
  expect(await textoDaDica(page, 'Alunos ativos hoje')).toBe(ATIVOS);
  expect(await textoDaDica(page, 'No prazo em novembro')).toBe(ATUALIZACOES);
  expect(await textoDaDica(page, 'Atrasadas em novembro')).toBe(ATUALIZACOES);
  expect(await textoDaDica(page, 'Para revisar')).toBe('Para revisar: enviadas e ainda não revisadas, de qualquer data.');
  expect(await textoDaDica(page, 'Mês a mês')).toBe(`${ATIVOS} ${ATUALIZACOES}`);
  expect(await textoDaDica(page, 'Equipe hoje')).toBe(`${DA_EQUIPE} ${DA_EQUIPE_ATUALIZACOES}`);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [1920, 2560, 3440]) {
  test(`${largura} px: glossário na linha própria, recolhido; aberto ou fechado, "Mês a mês" e "Equipe hoje" com a mesma altura`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura, 1080);
    const alturas = async () => {
      const cartaoMeses = (await caixaParada(page.getByLabel(MESES).locator('xpath=ancestor::*[@data-testid="cartao"][1]')))!;
      const cartaoEquipe = (await caixaParada(page.getByLabel(EQUIPE).locator('xpath=ancestor::*[@data-testid="cartao"][1]')))!;
      return { cartaoMeses, cartaoEquipe };
    };
    const regras = page.getByRole('button', { name: REGRAS });
    await expect(regras).toHaveAttribute('aria-expanded', 'false');
    for (const aberto of [false, true]) {
      if (aberto) await regras.click();
      // As tabelas medem a própria largura e mudam de altura ao montar: mede de novo até o layout assentar.
      await expect(async () => {
        const { cartaoMeses, cartaoEquipe } = await alturas();
        expect(Math.abs(cartaoMeses.height - cartaoEquipe.height), aberto ? 'aberto' : 'fechado').toBeLessThan(2);
        expect(Math.abs(cartaoMeses.y - cartaoEquipe.y)).toBeLessThan(2);
        const g = (await regras.boundingBox())!;
        expect(g.y).toBeGreaterThan(cartaoMeses.y + cartaoMeses.height);
      }).toPass({ timeout: 10_000 });
    }
    await expect(page.getByTestId('glossario-numeros')).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('meses sem dado no início: recolhidos em "Mostrar meses sem dados (3)"; no meio, o "—" fica', async ({ page }) => {
  const meses = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'].map((mes, i) => ({
    mes, parcial: i === 5,
    alunosAtivos: i < 3 ? null : i === 4 ? null : 30 + i,
    atualizacoesNoPrazo: i < 3 || i === 4 ? null : 20 + i,
    atualizacoesAtrasadas: i < 3 || i === 4 ? null : i,
  }));
  const { naoTratadas, errosDaPagina } = await abrir(page, 1920, 1080, { numeros: { ...NUMEROS, meses } });
  const tabela = page.getByLabel(MESES);
  await expect(tabela.getByText('11/2026', { exact: true })).toBeVisible();
  // 10/2026 está no meio do histórico: fica, com "—".
  await expect(tabela.getByText('10/2026', { exact: true })).toBeVisible();
  for (const m of ['08/2026', '07/2026', '06/2026']) await expect(tabela.getByText(m, { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Mostrar meses sem dados (3)' }).click();
  for (const m of ['08/2026', '07/2026', '06/2026']) await expect(tabela.getByText(m, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Esconder meses sem dados (3)' })).toBeVisible();
  // Os números de antes, iguais: o mês atual.
  await expect(page.getByLabel('Alunos ativos hoje: 35')).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('o título "Como contamos" recebe o anel de foco padrão do app (2 px, não uma caixa)', async ({ page }) => {
  await abrir(page, 1920, 1080);
  const regras = page.getByRole('button', { name: REGRAS });
  await regras.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(regras).toBeFocused();
  const estilo = await regras.evaluate((el) => { const c = getComputedStyle(el); return { estilo: c.outlineStyle, largura: c.outlineWidth, sombra: c.boxShadow }; });
  expect(estilo.estilo).toBe('solid');
  expect(estilo.largura).toBe('2px');
  expect(estilo.sombra).toBe('none');
  await page.keyboard.press('Enter');
  await expect(regras).toHaveAttribute('aria-expanded', 'true');
});
