import { expect, test, type Page } from '@playwright/test';

import type { ConsultoriaResponse } from '../src/api/tipos';
import { LARGURA_DA_ESQUERDA, LARGURA_DA_PREVIA, VAO_DAS_COLUNAS } from '../src/dominio/colunasDoAcompanhamento';
import { ESCURO } from '../src/tema/tokens';
import { erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Configurações › Padrões do acompanhamento (28/11, colunas e exemplos ao vivo; regra `dominio/colunasDoAcompanhamento`,
 * pela área útil ao lado do menu aberto (240) e da coluna de Configurações (300)): uma coluna abaixo de 680 (390), duas iguais de 680 a 899 (1280
 * de janela mede 708: a prévia no fim da esquerda e o ciclo aberto), duas de 900 a 1307 (1760 mede ~1188: Atualização e Peso em 460 e o ciclo
 * aberto em 2×2, com a prévia embaixo das fases) e três a partir de 1308 (07/12; 1920 mede ~1348, 2560 e 3440: a prévia
 * "Como a aluna vê" numa coluna de 440, os quatro chips numa linha). Nas duas e nas três os cartões têm o mesmo topo e a mesma base,
 * e a sobra fica no fim do cartão, nunca nas caixas de texto nem na "tela" da prévia (correção de 30/11). Sem teto (30/11):
 * em Automática as colunas enchem a área (3440 sem margem dos lados); em Limitada vale o teto da `Tela`, 1800 centralizado,
 * com o cabeçalho e o rodapé de salvar na largura das colunas. Atalhos do prazo como botão comum (preenchem o
 * campo) e o exemplo do período no "hoje" de Brasília; o exemplo do peso pintado pela regra da cor da variação; a grade 2×2
 * das fases e a prévia na fase do campo em foco ou dos chips (nasce na Menstrual); o 422 no campo e o rodapé de salvar.
 * Relógio fixo em 28/11/2026 e só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ADMIN = { permissoes: [...PERMISSOES_TREINADOR, 'MARCA_ALTERAR'], perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true }, cicloHabilitado: true };
const VAZIA: ConsultoriaResponse = {
  marca: MARCA, versao: 3, diasAtualizacaoPadrao: null, metaDoPeso: 'REDUZIR',
  textosFasesCiclo: { menstrual: null, folicular: null, ovulatoria: null, lutea: null },
};
const CAMINHO = '/treinador/configuracoes/padroes-do-acompanhamento';

const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

async function abrir(page: Page, largura: number, altura: number, put: Parameters<typeof simularApi>[1] = {}, prefs: { larguraConteudo?: 'LIMITADA' } = {}) {
  await page.clock.setFixedTime(new Date('2026-11-28T12:00:00-03:00'));
  await page.setViewportSize({ width: largura, height: altura });
  await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO', ...p })), [TREINADOR.id, prefs] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, ADMIN)),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /consultoria': { corpo: VAZIA },
    'PUT /consultoria/marca': (p, route) => json(route, { ...VAZIA, ...(p.corpo as object), marca: MARCA, versao: 4 }),
    ...put,
  });
  await page.goto(CAMINHO);
  await expect(page.getByRole('heading', { level: 1, name: 'Padrões do acompanhamento' })).toBeVisible();
  return api;
}

const dias = (page: Page) => page.getByRole('textbox', { name: 'Nova atualização a cada (dias)' });
const abrirCiclo = (page: Page) => page.getByRole('button', { name: /^Ciclo menstrual: textos das fases/ }).first().click();
const corDoTexto = (page: Page, texto: string) => page.getByText(texto, { exact: true }).evaluate((e) => getComputedStyle(e).color);
const tituloDoCiclo = (page: Page) => page.getByRole('heading', { name: 'Ciclo menstrual: textos das fases', exact: true });
const caixaDe = async (page: Page, testId: string) => (await caixaParada(page.getByTestId(testId)))!;
/** A barra "Alterações não salvas": o ancestral grudado do texto. */
const caixaDoRodape = (page: Page) => page.evaluate(() => {
  let el: HTMLElement | null = [...document.querySelectorAll('div')].find((d) => d.textContent === 'Alterações não salvas' && d.children.length === 0) ?? null;
  while (el && getComputedStyle(el).position !== 'sticky') el = el.parentElement;
  const r = el?.getBoundingClientRect();
  return r ? { x: r.x, width: r.width } : null;
});
const FASES = ['Menstrual', 'Folicular', 'Ovulatória', 'Lútea'] as const;
const caixasDasFases = (page: Page) => Promise.all(FASES.map(async (f) => (await caixaParada(page.getByRole('textbox', { name: f, exact: true })))!));
/** A "tela" da prévia não estica: só o recuo (12 de cada lado) e a borda em volta do cartão de dentro. */
async function conferirTelaSemSobra(page: Page) {
  const tela = await caixaDe(page, 'previa-da-fase');
  const dentro = (await caixaParada(page.getByTestId('previa-da-fase').getByTestId('cartao')))!;
  expect(tela.height - dentro.height).toBeLessThanOrEqual(2 * 12 + 2 + 1);
}
/** Os chips das fases numa linha só. */
async function conferirChipsNumaLinha(page: Page) {
  const ys = await page.getByRole('radiogroup', { name: 'Fase na prévia' }).getByRole('radio').evaluateAll((rs) => rs.map((r) => Math.round(r.getBoundingClientRect().top)));
  expect(ys).toHaveLength(4);
  expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(1);
}

test('1920: três colunas (07/12); atalho do prazo preenche e foca o campo, com o exemplo do período; vazio diz que não há padrão', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1920, 1080);
  // A `Tela` nasce na faixa compacta e se mede depois: a conta vale depois de assentar nas três colunas.
  await expect(page.getByTestId('coluna-da-previa-da-fase')).toBeVisible();
  const esquerda = await caixaDe(page, 'coluna-da-esquerda');
  const ciclo = await caixaDe(page, 'coluna-do-ciclo');
  const colunaDaPrevia = await caixaDe(page, 'coluna-da-previa-da-fase');
  expect(Math.abs(esquerda.width - LARGURA_DA_ESQUERDA)).toBeLessThan(1);
  expect(Math.abs(ciclo.x - (esquerda.x + esquerda.width + 24))).toBeLessThan(1);
  expect(Math.abs(ciclo.y - esquerda.y)).toBeLessThan(1);
  // 1920 mede ~1348 (≥ 1308): "Como a aluna vê" numa coluna de 440 ao lado do ciclo, no mesmo topo.
  expect(Math.abs(colunaDaPrevia.x - (ciclo.x + ciclo.width + 24))).toBeLessThan(1);
  expect(Math.abs(colunaDaPrevia.width - LARGURA_DA_PREVIA)).toBeLessThan(1);
  expect(Math.abs(colunaDaPrevia.y - esquerda.y)).toBeLessThan(1);
  // De 900 de área em diante o ciclo não recolhe: título comum, campos à vista; estreito, uma fase por linha.
  await expect(tituloDoCiclo(page)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Ciclo menstrual: textos das fases/ })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Lútea', exact: true })).toBeVisible();
  const [menstrual, folicular] = [(await caixaParada(page.getByRole('textbox', { name: 'Menstrual', exact: true })))!, (await caixaParada(page.getByRole('textbox', { name: 'Folicular', exact: true })))!];
  expect(folicular.y).toBeGreaterThan(menstrual.y + menstrual.height);
  // Plano sem-faixa-vazia-por-dentro de 08/12 (frente B, `previaDeTodasAsFases`): as quatro fases empilhadas, sem chips e sem esticar.
  await expect(page.getByTestId('previa-de-todas-as-fases')).toHaveCount(1);
  await expect(page.getByTestId('previa-da-fase')).toHaveCount(0);
  await expect(page.getByRole('radiogroup', { name: 'Fase na prévia' })).toHaveCount(0);
  let fimDaAnterior = -Infinity;
  for (const f of ['menstrual', 'folicular', 'ovulatoria', 'lutea']) {
    const tela = await caixaDe(page, `previa-da-fase-${f}`);
    expect(tela.y).toBeGreaterThanOrEqual(fimDaAnterior);
    expect(tela.x).toBeGreaterThanOrEqual(colunaDaPrevia.x - 1);
    expect(tela.x + tela.width).toBeLessThanOrEqual(colunaDaPrevia.x + colunaDaPrevia.width + 1);
    const dentro = (await caixaParada(page.getByTestId(`previa-da-fase-${f}`).getByTestId('cartao')))!;
    expect(tela.height - dentro.height).toBeLessThanOrEqual(2 * 12 + 2 + 1);
    fimDaAnterior = tela.y + tela.height;
  }
  // As três colunas terminam na mesma base, e as caixas das fases não esticam.
  const cartoes = [await cartoesDaColuna(page, 'coluna-da-esquerda'), await cartoesDaColuna(page, 'coluna-do-ciclo'), await cartoesDaColuna(page, 'coluna-da-previa-da-fase')];
  for (const c of cartoes.slice(1)) expect(Math.abs(c.base - cartoes[0].base)).toBeLessThan(1);
  for (const f of await caixasDasFases(page)) expect(f.height).toBeLessThan(110);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // O cabeçalho começa onde as colunas começam.
  const h1 = (await caixaParada(page.getByRole('heading', { level: 1, name: 'Padrões do acompanhamento' })))!;
  expect(Math.abs(h1.x - esquerda.x)).toBeLessThan(2);
  await expect(page.getByText('Sem padrão: você define o período em cada pasta.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '14 dias', exact: true }).click();
  // Atalho que preenche o campo (regra 17): botão comum, sem estado de escolhido; o campo recebe o valor e o foco.
  await expect(page.getByRole('button', { name: '14 dias', exact: true })).not.toHaveAttribute('aria-pressed');
  await expect(dias(page)).toHaveValue('14');
  await expect(dias(page)).toBeFocused();
  await expect(page.getByText('Uma pasta criada hoje vai de 28/11 a 11/12.', { exact: true })).toBeVisible();
  // Teclado: o atalho é botão comum (Tab chega, Enter escolhe).
  await page.getByRole('button', { name: '30 dias', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Uma pasta criada hoje vai de 28/11 a 27/12.', { exact: true })).toBeVisible();
  // O ⓘ do título leva a frase que saiu da descrição.
  await expect(page.getByRole('button', { name: 'Sobre o prazo da atualização' })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('1280: duas colunas iguais, com "Como a aluna vê" no fim da esquerda e o ciclo aberto; fora de 1 a 365 e o que não é número travam o Salvar com o motivo; o 422 da API aparece no campo', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, 900, {
    'PUT /consultoria/marca': erroApi(422, 'Dados inválidos.', 'CONSULTORIA_INVALIDA', [{ field: 'diasAtualizacaoPadrao', message: 'Prazo fictício recusado.' }]),
  });
  // 1280 de janela com o menu aberto e a coluna de Configurações mede 708 de área útil (< 900): duas colunas iguais, com o ciclo
  // aberto na direita e a prévia num cartão no fim da esquerda.
  await expect(async () => {
    const [esquerda, ciclo] = [await caixaDe(page, 'coluna-da-esquerda'), await caixaDe(page, 'coluna-do-ciclo')];
    expect(Math.abs(esquerda.width - ciclo.width)).toBeLessThan(2);
    expect(Math.abs(ciclo.x - (esquerda.x + esquerda.width) - VAO_DAS_COLUNAS)).toBeLessThan(1);
    expect(Math.abs(ciclo.y - esquerda.y)).toBeLessThan(1);
    const previa = await caixaDe(page, 'previa-da-fase');
    expect(previa.x + previa.width).toBeLessThanOrEqual(esquerda.x + esquerda.width + 1);
  }).toPass({ timeout: 10_000 });
  await expect(page.getByRole('button', { name: /^Ciclo menstrual: textos das fases/ })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Lútea', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await dias(page).fill('400');
  await expect(page.getByText('Use de 1 a 365 dias.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Salvar padrões', exact: true })).toBeDisabled();
  await dias(page).fill('1a');
  await expect(page.getByText('Use só números inteiros.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '21 dias', exact: true }).click();
  await expect(dias(page)).toHaveValue('21');
  await expect(page.getByText('Use só números inteiros.', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Salvar padrões', exact: true }).click();
  await expect(page.getByText('Prazo fictício recusado.', { exact: true })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('1920: o exemplo do peso segue a meta pela regra da cor da variação (verde e vermelho; neutro sem meta)', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1920, 1080);
  const meta = page.getByRole('radiogroup', { name: 'Meta do peso dos alunos' });
  expect(await corDoTexto(page, '▼ −0,6 kg')).toBe(rgb(ESCURO.sucesso));
  expect(await corDoTexto(page, '▲ +0,4 kg')).toBe(rgb(ESCURO.perigo));
  await meta.getByRole('radio', { name: 'Aumentar', exact: true }).click();
  expect(await corDoTexto(page, '▼ −0,6 kg')).toBe(rgb(ESCURO.perigo));
  expect(await corDoTexto(page, '▲ +0,4 kg')).toBe(rgb(ESCURO.sucesso));
  await meta.getByRole('radio', { name: 'Sem meta', exact: true }).click();
  expect(await corDoTexto(page, '▼ −0,6 kg')).toBe(rgb(ESCURO.texto));
  await expect(page.getByLabel('Desceu 0,6 kg, sem cor', { exact: true })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

// 1760 de janela mede ~1188 dentro de Configurações (duas colunas, ciclo de ~704): a grade 2×2 e a prévia embaixo das fases.
// Até 07/12 isto era em 1920, que agora abre as três colunas com o ciclo estreito (uma fase por linha).
test('1760: grade 2×2 das fases e a prévia da aluna seguindo o campo em foco e os chips; o texto vai no PUT', async ({ page }) => {
  const { pedidos, errosDaPagina } = await abrir(page, 1760, 1080);
  await expect(page.getByTestId('coluna-da-previa-da-fase')).toHaveCount(0);
  const caixa = async (nome: string) => (await caixaParada(page.getByRole('textbox', { name: nome, exact: true })))!;
  // A Tela nasce na faixa compacta e vira ultralarga no primeiro onLayout (falha de 30/11): mede de novo até assentar.
  await expect(async () => {
    const [menstrual, folicular, ovulatoria] = [await caixa('Menstrual'), await caixa('Folicular'), await caixa('Ovulatória')];
    expect(Math.abs(menstrual.y - folicular.y)).toBeLessThan(2);
    expect(folicular.x).toBeGreaterThan(menstrual.x + menstrual.width);
    expect(ovulatoria.y).toBeGreaterThan(menstrual.y + menstrual.height);
  }).toPass({ timeout: 10_000 });
  expect(await page.getByText('O app não recomenda nada por conta própria: escreva só o que você orienta.', { exact: true }).isVisible()).toBe(true);
  const previa = page.getByTestId('previa-da-fase');
  const chips = page.getByRole('radiogroup', { name: 'Fase na prévia' });
  const chip = (nome: string) => chips.getByRole('radio', { name: nome, exact: true });
  // Sem foco, nasce na Menstrual (o chip dela escolhido).
  await expect(previa.getByText('Fase menstrual', { exact: true })).toBeVisible();
  await expect(chip('Menstrual')).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('textbox', { name: 'Folicular', exact: true }).fill('Orientação fictícia da folicular.');
  await expect(previa.getByText('Fase folicular', { exact: true })).toBeVisible();
  await expect(previa.getByText('Orientação fictícia da folicular.')).toBeVisible();
  await expect(chip('Folicular')).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('textbox', { name: 'Lútea', exact: true }).focus();
  await expect(previa.getByText('Fase lútea', { exact: true })).toBeVisible();
  await expect(previa.getByText('Sem texto nesta fase: a aluna não vê orientação aqui.', { exact: true })).toBeVisible();
  // Sair do campo não troca a fase; o chip troca sem passar pelo campo (e não o foca).
  await page.getByRole('heading', { level: 1, name: 'Padrões do acompanhamento' }).click();
  await expect(previa.getByText('Fase lútea', { exact: true })).toBeVisible();
  await chip('Folicular').click();
  await expect(previa.getByText('Fase folicular', { exact: true })).toBeVisible();
  await expect(previa.getByText('Orientação fictícia da folicular.')).toBeVisible();
  await expect(chip('Folicular')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('textbox', { name: 'Folicular', exact: true })).not.toBeFocused();
  await expect(page.getByText('33/1.000', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Salvar padrões', exact: true }).click();
  await expect(page.getByText('Padrões do acompanhamento salvos.', { exact: true })).toBeVisible();
  expect(pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/consultoria/marca')?.corpo).toMatchObject({
    diasAtualizacaoPadrao: null, metaDoPeso: 'REDUZIR', nome: MARCA.nome,
    textosFasesCiclo: { menstrual: null, folicular: 'Orientação fictícia da folicular.', ovulatoria: null, lutea: null },
  });
  expect(errosDaPagina).toEqual([]);
});

test('390: uma coluna sem rolagem lateral; as fases empilhadas; o rodapé de salvar só com alteração', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 390, 844);
  await expect(page.getByRole('button', { name: 'Salvar padrões', exact: true })).toHaveCount(0);
  const peso = await caixaParada(page.getByRole('heading', { name: 'Peso', exact: true }));
  const ciclo = await caixaParada(page.getByRole('button', { name: /^Ciclo menstrual: textos das fases/ }).first());
  expect(peso && ciclo && ciclo.y > peso.y).toBe(true);
  await abrirCiclo(page);
  const menstrual = (await caixaParada(page.getByRole('textbox', { name: 'Menstrual', exact: true })))!;
  const folicular = (await caixaParada(page.getByRole('textbox', { name: 'Folicular', exact: true })))!;
  expect(folicular.y).toBeGreaterThan(menstrual.y + menstrual.height);
  await page.getByRole('button', { name: '7 dias', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Salvar padrões', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // Cancelar volta ao salvo e o rodapé some.
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(dias(page)).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Salvar padrões', exact: true })).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

/** Topo do primeiro cartão e base do último de cada coluna (a prévia da aluna tem um cartão dentro do da coluna: o de fora vem primeiro). */
const cartoesDaColuna = async (page: Page, testId: string) => {
  const cartoes = page.getByTestId(testId).getByTestId('cartao');
  const [primeiro, ultimo] = [(await caixaParada(cartoes.first()))!, (await caixaParada(cartoes.last()))!];
  return { topo: primeiro.y, base: testId === 'coluna-da-previa-da-fase' ? primeiro.y + primeiro.height : ultimo.y + ultimo.height };
};

test('2560: três colunas (460 | ciclo | prévia de 440) com os cartões do mesmo tamanho; chips numa linha trocam a fase na coluna ao lado', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 2560, 1200);
  const [esquerda, ciclo, previa] = [await caixaDe(page, 'coluna-da-esquerda'), await caixaDe(page, 'coluna-do-ciclo'), await caixaDe(page, 'coluna-da-previa-da-fase')];
  expect(Math.abs(esquerda.width - LARGURA_DA_ESQUERDA)).toBeLessThan(1);
  expect(Math.abs(ciclo.x - (esquerda.x + esquerda.width + 24))).toBeLessThan(1);
  expect(Math.abs(previa.x - (ciclo.x + ciclo.width + 24))).toBeLessThan(1);
  expect(Math.abs(previa.width - LARGURA_DA_PREVIA)).toBeLessThan(1);
  expect(Math.abs(previa.y - esquerda.y)).toBeLessThan(1);
  // A grade 2×2 cabe lado a lado no ciclo flexível; a prévia mora só na coluna ao lado, com título próprio.
  const menstrual = (await caixaParada(page.getByRole('textbox', { name: 'Menstrual', exact: true })))!;
  const folicular = (await caixaParada(page.getByRole('textbox', { name: 'Folicular', exact: true })))!;
  expect(Math.abs(menstrual.y - folicular.y)).toBeLessThan(2);
  await expect(page.getByTestId('previa-da-fase')).toHaveCount(1);
  const coluna = page.getByTestId('coluna-da-previa-da-fase');
  await expect(coluna.getByRole('heading', { name: 'Como a aluna vê', exact: true })).toBeVisible();
  // Atualização + Peso | Ciclo | Como a aluna vê: o mesmo topo e a mesma base (a linha estica e o último cartão desce).
  const cartoes = [await cartoesDaColuna(page, 'coluna-da-esquerda'), await cartoesDaColuna(page, 'coluna-do-ciclo'), await cartoesDaColuna(page, 'coluna-da-previa-da-fase')];
  for (const c of cartoes.slice(1)) {
    expect(Math.abs(c.topo - cartoes[0].topo)).toBeLessThan(1);
    expect(Math.abs(c.base - cartoes[0].base)).toBeLessThan(1);
  }
  // Os quatro chips numa linha (em 360 o "Lútea" descia sozinho) e a sobra da coluna fica no cartão, não na "tela" nem nas caixas.
  await conferirChipsNumaLinha(page);
  await conferirTelaSemSobra(page);
  for (const f of await caixasDasFases(page)) expect(f.height).toBeLessThan(110);
  // Foco no campo e chip: a mesma fase nas duas pontas.
  await page.getByRole('textbox', { name: 'Ovulatória', exact: true }).focus();
  await expect(coluna.getByText('Fase ovulatória', { exact: true })).toBeVisible();
  await coluna.getByRole('radiogroup', { name: 'Fase na prévia' }).getByRole('radio', { name: 'Menstrual', exact: true }).click();
  await expect(coluna.getByText('Fase menstrual', { exact: true })).toBeVisible();
  // O rodapé de salvar vai da primeira à última coluna.
  await page.getByRole('button', { name: '7 dias', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Salvar padrões', exact: true })).toBeVisible();
  const rodape = (await caixaDoRodape(page))!;
  expect(Math.abs(rodape.x - esquerda.x)).toBeLessThan(1);
  expect(Math.abs(rodape.x + rodape.width - (previa.x + previa.width))).toBeLessThan(1);
  expect(errosDaPagina).toEqual([]);
});

/** A caixa da linha das colunas, a do conteúdo da `Tela` (o primeiro ancestral com `max-width` em px) e a de fora dele. */
const caixasDoConteudo = (page: Page) => page.getByTestId('coluna-da-esquerda').evaluate((e) => {
  const linha = (e.parentElement as HTMLElement).getBoundingClientRect();
  let el = e.parentElement as HTMLElement | null;
  while (el && !/px$/.test(getComputedStyle(el).maxWidth)) el = el.parentElement;
  const teto = el?.getBoundingClientRect() ?? null;
  const fora = el?.parentElement?.getBoundingClientRect() ?? null;
  return { linha: { x: linha.x, largura: linha.width }, teto: teto ? { x: teto.x, largura: teto.width } : null, fora: fora ? { x: fora.x, largura: fora.width } : null };
});

test('3440 em Automática: sem teto, as colunas enchem a área; o ciclo leva a sobra com as quatro fases numa linha, sem caixa enorme', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 3440, 1440);
  // A `Tela` nasce na faixa compacta (recuo de 16) e passa à ultralarga (48) quando se mede: a conta vale depois de assentar.
  let [esquerda, previa] = [await caixaDe(page, 'coluna-da-esquerda'), await caixaDe(page, 'coluna-da-previa-da-fase')];
  await expect(async () => {
    const ciclo = await caixaDe(page, 'coluna-do-ciclo');
    [esquerda, previa] = [await caixaDe(page, 'coluna-da-esquerda'), await caixaDe(page, 'coluna-da-previa-da-fase')];
    expect(Math.abs(previa.width - LARGURA_DA_PREVIA)).toBeLessThan(1);
    // O teto antigo do ciclo era 1320 e o do bloco, 2268: agora nenhum dos dois. O ciclo leva toda a sobra da linha (em 3440,
    // 2900 ao lado do menu e de Configurações, menos o recuo de 48 dos dois lados e a barra de rolagem: 2788, ciclo em 1840).
    const { linha } = await caixasDoConteudo(page);
    expect(linha.largura).toBeGreaterThan(2268);
    expect(Math.abs(ciclo.width - (linha.largura - LARGURA_DA_ESQUERDA - LARGURA_DA_PREVIA - 2 * VAO_DAS_COLUNAS))).toBeLessThan(1);
    expect(ciclo.width).toBeGreaterThan(1320);
    // Da coluna da prévia até a borda da janela, só o recuo da `Tela` (48 na ultralarga) e a barra de rolagem.
    const sobra = 3440 - (previa.x + previa.width);
    expect(sobra).toBeGreaterThanOrEqual(48);
    expect(sobra).toBeLessThan(80);
  }).toPass({ timeout: 10_000 });
  // As quatro fases numa linha (30/11: em 2×2 cada caixa passava de 900 px), cada uma com até ~930.
  const fases = await caixasDasFases(page);
  for (const f of fases) {
    expect(Math.abs(f.y - fases[0].y)).toBeLessThan(2);
    expect(f.width).toBeLessThanOrEqual(930);
  }
  await conferirChipsNumaLinha(page);
  await conferirTelaSemSobra(page);
  const h1 = (await caixaParada(page.getByRole('heading', { level: 1, name: 'Padrões do acompanhamento' })))!;
  expect(Math.abs(h1.x - esquerda.x)).toBeLessThan(2);
  await page.getByRole('radio', { name: 'Aumentar', exact: true }).click();
  const rodape = (await caixaDoRodape(page))!;
  expect(Math.abs(rodape.x - esquerda.x)).toBeLessThan(1);
  expect(Math.abs(rodape.x + rodape.width - (previa.x + previa.width))).toBeLessThan(1);
  expect(errosDaPagina).toEqual([]);
});

test('3440 em Limitada: o teto é o da Tela (1800, centralizado), com o cabeçalho e o rodapé na largura das colunas', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 3440, 1440, {}, { larguraConteudo: 'LIMITADA' });
  const [esquerda, previa] = [await caixaDe(page, 'coluna-da-esquerda'), await caixaDe(page, 'coluna-da-previa-da-fase')];
  const { linha, teto, fora } = await caixasDoConteudo(page);
  expect(teto && fora).toBeTruthy();
  expect(Math.abs(teto!.largura - 1800)).toBeLessThan(1);
  expect(Math.abs(linha.largura - 1800)).toBeLessThan(1);
  // Margem igual dos dois lados.
  expect(Math.abs((teto!.x - fora!.x) - (fora!.x + fora!.largura - (teto!.x + teto!.largura)))).toBeLessThan(2);
  // A prévia é sempre 440; o ciclo fica com 1800 − 460 − 440 − 48 = 852, na grade 2×2.
  expect(Math.abs(previa.width - LARGURA_DA_PREVIA)).toBeLessThan(1);
  const h1 = (await caixaParada(page.getByRole('heading', { level: 1, name: 'Padrões do acompanhamento' })))!;
  expect(Math.abs(h1.x - esquerda.x)).toBeLessThan(2);
  await page.getByRole('radio', { name: 'Aumentar', exact: true }).click();
  const rodape = (await caixaDoRodape(page))!;
  expect(Math.abs(rodape.x - esquerda.x)).toBeLessThan(1);
  expect(Math.abs(rodape.x + rodape.width - (previa.x + previa.width))).toBeLessThan(1);
  expect(errosDaPagina).toEqual([]);
});

/** Captura da tela inteira: a rolagem é da `Tela`, então a janela cresce até a altura do conteúdo (no mínimo a dela). */
async function capturaInteira(page: Page, caminho: string) {
  const janela = page.viewportSize()!;
  const conteudo = await page.evaluate(() => Math.max(...[...document.querySelectorAll('div')].map((d) => d.scrollHeight)));
  await page.setViewportSize({ width: janela.width, height: Math.min(2600, Math.max(janela.height, conteudo)) });
  await page.waitForTimeout(300);
  await page.screenshot({ path: caminho });
  await page.setViewportSize(janela);
}

// Capturas do pedido de 30/11 (fora do git), nas quatro larguras e nos dois temas, com textos fictícios em duas fases.
for (const largura of [1280, 1366, 1920, 2560, 3440]) for (const tema of ['CLARO', 'ESCURO'] as const) {
  test(`captura ${largura} px ${tema.toLowerCase()}`, async ({ page }) => {
    const pasta = process.env.E2E_CAPTURAS;
    test.skip(!pasta, 'só com E2E_CAPTURAS');
    await page.clock.setFixedTime(new Date('2026-11-28T12:00:00-03:00'));
    await page.setViewportSize({ width: largura, height: largura === 3440 ? 1440 : 1080 });
    await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
    const comTextos: ConsultoriaResponse = {
      ...VAZIA, diasAtualizacaoPadrao: 14,
      textosFasesCiclo: { menstrual: 'Orientação fictícia da menstrual.', folicular: 'Orientação fictícia da folicular.', ovulatoria: null, lutea: null },
    };
    await simularApi(page, {
      ...(await sessao(page, TREINADOR, ADMIN)),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /consultoria': { corpo: comTextos },
    });
    await page.goto(CAMINHO);
    await expect(page.getByRole('heading', { level: 1, name: 'Padrões do acompanhamento' })).toBeVisible();
    await page.waitForTimeout(400);
    await capturaInteira(page, `${pasta}/padroes-${largura}-${tema.toLowerCase()}.png`);
  });
}

/**
 * Passo 4 de `docs/planos/atualizacoes-recorrentes-11-12.md`: "Atualizações de toda pasta nova" (a lista padrão), com a mesma
 * linha e o mesmo formulário da Folha da pasta, sem "Numa data". Fica só na tela até o "Salvar padrões"; o PUT só leva
 * `atualizacoesPadrao` quando a lista mudou (ausente mantém a gravada) e não mexe nos outros campos. Dados fictícios.
 */
const COM_LISTA: ConsultoriaResponse = { ...VAZIA, atualizacoesPadrao: [{ tipo: 'FIM', semanas: null, questionarioId: null }] };
const OPCOES = [{ id: 'q0000000-0000-4000-8000-000000000001', nome: 'Padrão', padrao: true }, { id: 'q0000000-0000-4000-8000-000000000002', nome: 'Check-in semanal', padrao: false }];
const cartaoDaLista = (page: Page) => page.getByText('Atualizações de toda pasta nova', { exact: true });
async function abrirComLista(page: Page, largura: number, extras: Parameters<typeof simularApi>[1] = {}) {
  return abrir(page, largura, 900, {
    'GET /consultoria': { corpo: COM_LISTA },
    'GET /questionarios/opcoes': { corpo: OPCOES },
    'PUT /consultoria/marca': (p, route) => json(route, { ...COM_LISTA, ...(p.corpo as object), marca: MARCA, versao: 4 }),
    ...extras,
  });
}

for (const largura of [390, 1280]) {
  test(`${largura}: lista padrão — adicionar "Toda semana" com questionário e salvar manda a lista e os outros campos como estão`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrirComLista(page, largura);
    await expect(cartaoDaLista(page)).toBeVisible();
    await expect(page.getByText('No fim do período', { exact: true })).toBeVisible();
    await expect(page.getByText('Questionário: O mesmo do aluno', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Adicionar atualização à lista' }).click();
    const folha = page.getByRole('dialog', { name: 'Adicionar atualização' });
    // Sem data avulsa na lista padrão e sem um segundo "No fim do período".
    await expect(folha.getByRole('radio', { name: 'A cada N semanas' })).toBeVisible();
    await expect(folha.getByRole('radio', { name: 'Todo mês' })).toBeVisible();
    await expect(folha.getByRole('radio', { name: 'Numa data' })).toHaveCount(0);
    await expect(folha.getByRole('radio', { name: 'No fim do período' })).toHaveCount(0);
    await expect(folha.getByRole('textbox', { name: /A cada quantas semanas/ })).toHaveValue('1');
    await folha.getByRole('textbox', { name: /A cada quantas semanas/ }).fill('13');
    await expect(folha.getByText('Use de 1 a 12 semanas.').first()).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Adicionar atualização', exact: true })).toBeDisabled();
    await folha.getByRole('textbox', { name: /A cada quantas semanas/ }).fill('1');
    await folha.getByRole('button', { name: /^Questionário/ }).click();
    await page.getByRole('option', { name: 'Check-in semanal', exact: true }).click();
    await folha.getByRole('button', { name: 'Adicionar atualização', exact: true }).click();
    await expect(folha).toHaveCount(0);
    await expect(page.getByText('Toda semana', { exact: true })).toBeVisible();
    await expect(page.getByText('Questionário: Check-in semanal', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Salvar padrões', exact: true }).click();
    await expect(page.getByText('Padrões do acompanhamento salvos.')).toBeVisible();
    const put = pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/consultoria/marca');
    expect(put?.corpo).toMatchObject({
      diasAtualizacaoPadrao: null, metaDoPeso: 'REDUZIR', versao: 3,
      atualizacoesPadrao: [{ tipo: 'FIM', semanas: null, questionarioId: null }, { tipo: 'SEMANAS', semanas: 1, questionarioId: OPCOES[1].id }],
    });
    expect(errosDaPagina).toEqual([]);
  });
}

test('1280: semanas ilegíveis travam o "Adicionar" só enquanto a frequência é "A cada N semanas"', async ({ page }) => {
  const { errosDaPagina } = await abrirComLista(page, 1280);
  await page.getByRole('button', { name: 'Adicionar atualização à lista' }).click();
  const folha = page.getByRole('dialog', { name: 'Adicionar atualização' });
  const adicionar = folha.getByRole('button', { name: 'Adicionar atualização', exact: true });
  await folha.getByRole('textbox', { name: /A cada quantas semanas/ }).fill('1,5');
  await expect(adicionar).toBeDisabled();
  // O campo some sem avisar a validade: o botão não pode ficar preso no motivo das semanas.
  await folha.getByRole('radio', { name: 'Todo mês' }).click();
  await expect(folha.getByRole('textbox', { name: /A cada quantas semanas/ })).toHaveCount(0);
  await expect(adicionar).toBeEnabled();
  await folha.getByRole('radio', { name: 'A cada N semanas' }).click();
  await expect(folha.getByRole('textbox', { name: /A cada quantas semanas/ })).toHaveValue('1');
  await expect(adicionar).toBeEnabled();
  await folha.getByRole('radio', { name: 'Todo mês' }).click();
  await adicionar.click();
  await expect(folha).toHaveCount(0);
  await expect(page.getByText('Todo mês', { exact: true })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('1280: lista padrão — salvar outro campo não manda a lista; remover e Cancelar volta a gravada', async ({ page }) => {
  const { pedidos, errosDaPagina } = await abrirComLista(page, 1280);
  await page.getByRole('button', { name: 'Remover atualização do fim do período' }).click();
  await expect(page.getByText('A pasta nova nasce sem atualização.')).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(page.getByText('No fim do período', { exact: true })).toBeVisible();
  await dias(page).fill('21');
  await page.getByRole('button', { name: 'Salvar padrões', exact: true }).click();
  await expect(page.getByText('Padrões do acompanhamento salvos.')).toBeVisible();
  const put = pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/consultoria/marca');
  expect(put?.corpo).toMatchObject({ diasAtualizacaoPadrao: 21 });
  expect(put?.corpo).not.toHaveProperty('atualizacoesPadrao');
  expect(errosDaPagina).toEqual([]);
});

test('1280: lista padrão — o 422 da API em atualizacoesPadrao aparece no cartão; sem a lista na resposta, o cartão não existe', async ({ page }) => {
  const { errosDaPagina } = await abrirComLista(page, 1280, {
    'PUT /consultoria/marca': erroApi(422, 'Confira a atualização.', 'ATUALIZACAO_ITEM_INVALIDO', [{ field: 'atualizacoesPadrao', message: 'Use até 10 atualizações.' }]),
  });
  await page.getByRole('button', { name: 'Remover atualização do fim do período' }).click();
  await page.getByRole('button', { name: 'Salvar padrões', exact: true }).click();
  await expect(page.getByText('Use até 10 atualizações.', { exact: true })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('1280: sem atualizacoesPadrao na resposta (API antiga), o cartão da lista padrão não aparece', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, 900);
  await expect(page.getByRole('heading', { name: 'Peso', exact: true })).toBeVisible();
  await expect(cartaoDaLista(page)).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});
