import { expect, test, type Page } from '@playwright/test';

import type { ConsultoriaResponse } from '../src/api/tipos';
import { CICLO_MAXIMO, LARGURA_DA_ESQUERDA, larguraDoBloco, PREVIA_MAXIMA, PREVIA_MINIMA } from '../src/dominio/colunasDoAcompanhamento';
import { ESCURO } from '../src/tema/tokens';
import { erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Configurações › Padrões do acompanhamento (28/11, colunas e exemplos ao vivo; regra `dominio/colunasDoAcompanhamento`,
 * pela área útil ao lado do menu aberto (240) e da coluna de Configurações (300)): uma coluna abaixo de 900 (390, e 1280
 * de janela, que mede 708: o ciclo recolhe), duas de 900 a 1439 (1920 mede ~1348: Atualização e Peso em 460 e o ciclo
 * aberto, com a prévia embaixo das fases) e três a partir de 1440 (2560 e 3440, de ~2012 de janela em diante: a prévia
 * "Como a aluna vê" numa coluna de 360 a 440, fixa ao rolar; em 3440 o bloco para em 2268 e fica
 * centralizado, com o cabeçalho e o rodapé de salvar da mesma largura). Atalhos do prazo como botão comum (preenchem o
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

async function abrir(page: Page, largura: number, altura: number, put: Parameters<typeof simularApi>[1] = {}) {
  await page.clock.setFixedTime(new Date('2026-11-28T12:00:00-03:00'));
  await page.setViewportSize({ width: largura, height: altura });
  await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), TREINADOR.id);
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
const caixaDe = async (page: Page, testId: string) => (await page.getByTestId(testId).boundingBox())!;
/** A barra "Alterações não salvas": o ancestral grudado do texto. */
const caixaDoRodape = (page: Page) => page.evaluate(() => {
  let el: HTMLElement | null = [...document.querySelectorAll('div')].find((d) => d.textContent === 'Alterações não salvas' && d.children.length === 0) ?? null;
  while (el && getComputedStyle(el).position !== 'sticky') el = el.parentElement;
  const r = el?.getBoundingClientRect();
  return r ? { x: r.x, width: r.width } : null;
});

test('1920: duas colunas; atalho do prazo preenche e foca o campo, com o exemplo do período; vazio diz que não há padrão', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1920, 1080);
  const esquerda = await caixaDe(page, 'coluna-da-esquerda');
  const ciclo = await caixaDe(page, 'coluna-do-ciclo');
  expect(Math.abs(esquerda.width - LARGURA_DA_ESQUERDA)).toBeLessThan(1);
  expect(Math.abs(ciclo.x - (esquerda.x + esquerda.width + 24))).toBeLessThan(1);
  expect(Math.abs(ciclo.y - esquerda.y)).toBeLessThan(1);
  // De 900 de área em diante o ciclo não recolhe: título comum, campos à vista; abaixo de 1440 a prévia fica embaixo das fases (sem 3ª coluna).
  await expect(tituloDoCiclo(page)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Ciclo menstrual: textos das fases/ })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Lútea', exact: true })).toBeVisible();
  await expect(page.getByTestId('coluna-da-previa-da-fase')).toHaveCount(0);
  const previa = (await page.getByTestId('previa-da-fase').boundingBox())!;
  const lutea = (await page.getByRole('textbox', { name: 'Lútea', exact: true }).boundingBox())!;
  expect(previa.y).toBeGreaterThan(lutea.y + lutea.height);
  // O cabeçalho começa onde o bloco começa.
  const bloco = await caixaDe(page, 'bloco-da-tela');
  const h1 = (await page.getByRole('heading', { level: 1, name: 'Padrões do acompanhamento' }).boundingBox())!;
  expect(Math.abs(h1.x - bloco.x)).toBeLessThan(2);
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

test('1280: fora de 1 a 365 e o que não é número travam o Salvar com o motivo; o 422 da API aparece no campo', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, 900, {
    'PUT /consultoria/marca': erroApi(422, 'Dados inválidos.', 'CONSULTORIA_INVALIDA', [{ field: 'diasAtualizacaoPadrao', message: 'Prazo fictício recusado.' }]),
  });
  // 1280 de janela com o menu aberto e a coluna de Configurações mede 708 de área útil (< 900): uma coluna, e o ciclo recolhe (nasce fechado).
  const peso = (await page.getByRole('heading', { name: 'Peso', exact: true }).boundingBox())!;
  const ciclo = (await page.getByRole('button', { name: /^Ciclo menstrual: textos das fases/ }).first().boundingBox())!;
  expect(ciclo.y).toBeGreaterThan(peso.y);
  await expect(page.getByRole('textbox', { name: 'Menstrual', exact: true })).toHaveCount(0);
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

test('1920: grade 2×2 das fases e a prévia da aluna seguindo o campo em foco e os chips; o texto vai no PUT', async ({ page }) => {
  const { pedidos, errosDaPagina } = await abrir(page, 1920, 1080);
  const caixa = async (nome: string) => (await page.getByRole('textbox', { name: nome, exact: true }).boundingBox())!;
  const [menstrual, folicular, ovulatoria] = [await caixa('Menstrual'), await caixa('Folicular'), await caixa('Ovulatória')];
  expect(Math.abs(menstrual.y - folicular.y)).toBeLessThan(2);
  expect(folicular.x).toBeGreaterThan(menstrual.x + menstrual.width);
  expect(ovulatoria.y).toBeGreaterThan(menstrual.y + menstrual.height);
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
  const peso = await page.getByRole('heading', { name: 'Peso', exact: true }).boundingBox();
  const ciclo = await page.getByRole('button', { name: /^Ciclo menstrual: textos das fases/ }).first().boundingBox();
  expect(peso && ciclo && ciclo.y > peso.y).toBe(true);
  await abrirCiclo(page);
  const menstrual = (await page.getByRole('textbox', { name: 'Menstrual', exact: true }).boundingBox())!;
  const folicular = (await page.getByRole('textbox', { name: 'Folicular', exact: true }).boundingBox())!;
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

test('2560: três colunas (460 | ciclo | prévia de 360 a 440, fixa ao rolar); chips trocam a fase na coluna ao lado', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 2560, 1200);
  const [esquerda, ciclo, previa] = [await caixaDe(page, 'coluna-da-esquerda'), await caixaDe(page, 'coluna-do-ciclo'), await caixaDe(page, 'coluna-da-previa-da-fase')];
  expect(Math.abs(esquerda.width - LARGURA_DA_ESQUERDA)).toBeLessThan(1);
  expect(Math.abs(ciclo.x - (esquerda.x + esquerda.width + 24))).toBeLessThan(1);
  expect(Math.abs(previa.x - (ciclo.x + ciclo.width + 24))).toBeLessThan(1);
  expect(previa.width).toBeGreaterThanOrEqual(PREVIA_MINIMA - 0.5);
  expect(previa.width).toBeLessThanOrEqual(PREVIA_MAXIMA + 0.5);
  expect(Math.abs(previa.y - esquerda.y)).toBeLessThan(1);
  // A grade 2×2 cabe lado a lado no ciclo flexível; a prévia mora só na coluna ao lado, com título próprio.
  const menstrual = (await page.getByRole('textbox', { name: 'Menstrual', exact: true }).boundingBox())!;
  const folicular = (await page.getByRole('textbox', { name: 'Folicular', exact: true }).boundingBox())!;
  expect(Math.abs(menstrual.y - folicular.y)).toBeLessThan(2);
  await expect(page.getByTestId('previa-da-fase')).toHaveCount(1);
  const coluna = page.getByTestId('coluna-da-previa-da-fase');
  await expect(coluna.getByRole('heading', { name: 'Como a aluna vê', exact: true })).toBeVisible();
  expect(await coluna.evaluate((e) => getComputedStyle(e.firstElementChild as HTMLElement).position)).toBe('sticky');
  // Foco no campo e chip: a mesma fase nas duas pontas.
  await page.getByRole('textbox', { name: 'Ovulatória', exact: true }).focus();
  await expect(coluna.getByText('Fase ovulatória', { exact: true })).toBeVisible();
  await coluna.getByRole('radiogroup', { name: 'Fase na prévia' }).getByRole('radio', { name: 'Menstrual', exact: true }).click();
  await expect(coluna.getByText('Fase menstrual', { exact: true })).toBeVisible();
  // O rodapé de salvar tem a largura do bloco (as três colunas), não a da tela.
  await page.getByRole('button', { name: '7 dias', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Salvar padrões', exact: true })).toBeVisible();
  const bloco = await caixaDe(page, 'bloco-da-tela');
  const rodape = (await caixaDoRodape(page))!;
  expect(Math.abs(rodape.x - bloco.x)).toBeLessThan(1);
  expect(Math.abs(rodape.width - bloco.width)).toBeLessThan(1);
  expect(Math.abs(esquerda.x - bloco.x)).toBeLessThan(1);
  expect(Math.abs(previa.x + previa.width - (bloco.x + bloco.width))).toBeLessThan(1);
  expect(errosDaPagina).toEqual([]);
});

test('3440: colunas no máximo e o bloco centralizado, com o cabeçalho e o rodapé da mesma largura', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 3440, 1440);
  const bloco = await caixaDe(page, 'bloco-da-tela');
  expect(Math.abs(bloco.width - larguraDoBloco(true))).toBeLessThan(1);
  const [ciclo, previa] = [await caixaDe(page, 'coluna-do-ciclo'), await caixaDe(page, 'coluna-da-previa-da-fase')];
  expect(Math.abs(ciclo.width - CICLO_MAXIMO)).toBeLessThan(1);
  expect(Math.abs(previa.width - PREVIA_MAXIMA)).toBeLessThan(1);
  // Margem igual dos dois lados dentro do conteúdo da tela.
  const margens = await page.getByTestId('bloco-da-tela').evaluate((e) => {
    const b = e.getBoundingClientRect(); const p = (e.parentElement as HTMLElement).getBoundingClientRect();
    return { esquerda: b.left - p.left, direita: p.right - b.right };
  });
  expect(margens.esquerda).toBeGreaterThan(100);
  expect(Math.abs(margens.esquerda - margens.direita)).toBeLessThan(1);
  const h1 = (await page.getByRole('heading', { level: 1, name: 'Padrões do acompanhamento' }).boundingBox())!;
  expect(Math.abs(h1.x - bloco.x)).toBeLessThan(2);
  await page.getByRole('radio', { name: 'Aumentar', exact: true }).click();
  const rodape = (await caixaDoRodape(page))!;
  expect(Math.abs(rodape.x - bloco.x)).toBeLessThan(1);
  expect(Math.abs(rodape.width - bloco.width)).toBeLessThan(1);
  expect(errosDaPagina).toEqual([]);
});
