import { expect, test, type Locator, type Page } from '@playwright/test';

import type { Alimento, ConteudoDieta, ItemDieta, PlanoDetalhe, SubstitutoDieta } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, erroApi } from './api-falsa';
import { arranjoDosSubstitutos, VAO_DA_GRADE } from '../src/dominio/gradeDosSubstitutos';
import { caixaParada, esperarAssentar } from './layoutEstavel';
import { RESOLUCOES } from './sem-faixa-vazia/base';

/**
 * Substitutos do item da dieta (pedido do Gustavo, 18/12; `docs/planos/substitutos-multiselect-18-12.md`; grade de 19/12): o
 * bloco "Substitutos · N de 6" na largura toda do editor, em grade de cartões (2 colunas nas telas largas, 1 nas estreitas;
 * nome com o selo, P/C/G, quantidade com o "g", kcal com o que sobra e ✕), o aviso âmbar de parecido, arrastar para reordenar
 * na ordem de leitura, remover com Desfazer, "Adicionar substituto" como a próxima célula ou "Limite de 6 substitutos"; e a
 * folha "Adicionar substituto" com seleção múltipla. Só dados fictícios.
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000000d1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000d2';
const TACO = 'TACO 4ª ed. (2011), NEPA/UNICAMP';

const alimento = (n: number, nome: string, kcal: number, p: number, c: number, g: number, extra: Partial<Alimento> = {}): Alimento =>
  ({ id: `f0000000-0000-4000-8000-0000000003${String(n).padStart(2, '0')}`, nome, baseQuantidade: 100, baseUnidade: 'g', kcal, proteina: p, carboidrato: c, gordura: g, gramasPorUnidade: null, fonte: null, origem: 'MANUAL', fatorCorrecao: null, fatorCoccao: null, grupo: 'Cereais e derivados', ...extra });
const ARROZ = alimento(1, 'Arroz fictício cozido', 128, 2.5, 28, 0.2, { fonte: TACO, origem: 'CATALOGO' });
const FEIJAO = alimento(2, 'Feijão fictício', 76, 4.8, 13.6, 0.5);
const NOME_LONGO = 'Macarrão fictício integral cozido sem sal com azeite e ervas finas da casa';
const MACARRAO = alimento(3, NOME_LONGO, 124, 4.5, 26, 0.6, { fonte: TACO, origem: 'CATALOGO' });
// Outro alimento (outro id) com o nome do atual: fica nas folhas, com o aviso âmbar (19/12).
const ARROZ_PARECIDO = alimento(4, 'Arroz cozido fictício', 130, 2.6, 28.4, 0.3);
const CANDIDATOS = ['Batata fictícia', 'Mandioca fictícia', 'Cuscuz fictício', 'Inhame fictício', 'Aipim fictício', 'Polenta fictícia']
  .map((nome, i) => alimento(10 + i, nome, 80 + i * 10, 2, 18 + i, 0.3));
const BIBLIOTECA = [ARROZ, FEIJAO, MACARRAO, ARROZ_PARECIDO, ...CANDIDATOS];

const sub = (a: Alimento, quantidade: number, kcal: number): SubstitutoDieta =>
  ({ alimentoId: a.id, nome: a.nome, quantidade, unidade: 'g', kcal, proteina: 7.2, carboidrato: 20.4, gordura: 0.8 });
const item = (substitutos: SubstitutoDieta[]): ItemDieta =>
  ({ uid: 'arroz', alimentoId: ARROZ.id, nome: ARROZ.nome, quantidade: 150, unidade: 'g', kcal: 192, proteina: 3.8, carboidrato: 42, gordura: 0.3, manual: false, substitutos });
const DOIS = [sub(FEIJAO, 255, 194), sub(MACARRAO, 155, 192)];

const detalhe = (substitutos: SubstitutoDieta[]): PlanoDetalhe<ConteudoDieta> => ({
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: {
    objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, variacoes: [], suplementacao: [], ergogenicos: null,
    refeicoes: [{ uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'aa', rotulo: 'A', itens: [item(substitutos)] }] }],
  },
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000d6', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
});

async function abrir(page: Page, largura: number, substitutos: SubstitutoDieta[] = DOIS, altura = 1000, menuRecolhido = false) {
  await page.setViewportSize({ width: largura, height: altura });
  if (menuRecolhido) await page.addInitScript(() => { try { localStorage.setItem('menu-lateral-recolhido', '1'); } catch { /* sem armazenamento */ } });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: BIBLIOTECA },
    'GET /alimentos/fatores': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: detalhe(substitutos) },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  const linha = page.getByRole('button', { name: new RegExp(`^${ARROZ.nome}, quantidade`) });
  await expect(linha).toBeVisible();
  const fechada = page.getByRole('button', { name: '12:00 · Almoço, fechado' });
  if (await fechada.count()) await fechada.click();
  await linha.click();
  await expect(linha).toHaveAttribute('aria-expanded', 'true');
  return { ...api, aberto: page.getByRole('region', { name: `Editando ${ARROZ.nome}` }) };
}

const caixa = async (l: Locator) => (await caixaParada(l))!;
type Caixa = { x: number; y: number; width: number; height: number };
/** O cartão (a célula da grade) de um substituto: a caixa arrastável em volta da `linha-do-substituto`. */
const cartao = (linha: Locator) => linha.locator('xpath=..');
const SEIS = [...DOIS, ...CANDIDATOS.slice(0, 4).map((a, i) => sub(a, 200 + i * 10, 190 - i))];
const nomesNaOrdem = async (aberto: Locator) => aberto.getByTestId('linha-do-substituto').evaluateAll((ls) => ls.map((l) => l.getAttribute('aria-label')));
const semRolagemHorizontal = async (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
/** Uma linha só: a quantidade no mesmo centro vertical do bloco do nome. */
const emUmaLinha = async (linha: Locator) => {
  const [q, n] = [await caixa(linha.getByTestId('quantidade-do-substituto')), await caixa(linha.getByTestId('bloco-do-nome'))];
  return Math.abs((q.y + q.height / 2) - (n.y + n.height / 2)) < 4;
};
/** O arranjo desenhado do cartão: uma linha só, a quantidade e a kcal empilhadas ao lado do nome, ou duas linhas. */
const arranjoDesenhado = async (linha: Locator) => {
  if (await linha.getByTestId('valores-do-substituto').count()) {
    const [v, n] = [await caixa(linha.getByTestId('valores-do-substituto')), await caixa(linha.getByTestId('bloco-do-nome'))];
    return v.x >= n.x + n.width ? 'valoresAoLado' : 'fora do lugar';
  }
  return (await emUmaLinha(linha)) ? 'umaLinha' : 'duasLinhas';
};
/**
 * Os chips P, C e G da linha: o texto de cada um inteiro (sem "…": nada mais largo que a caixa) e dentro do bloco do nome;
 * a cor da marca de cada um (o quadradinho de 8 px).
 */
const chipsDosMacros = (linha: Locator) => linha.getByTestId('macros-do-substituto').evaluate((el) => {
  const bloco = el.closest('[data-testid="bloco-do-nome"]')!.getBoundingClientRect();
  const textos = [...el.querySelectorAll<HTMLElement>('[aria-hidden="true"]')].filter((t) => /^[PCG] /.test(t.textContent ?? ''));
  const marcas = [...el.querySelectorAll<HTMLElement>('div')].filter((m) => { const r = m.getBoundingClientRect(); return r.width === 8 && r.height === 8; });
  return {
    textos: textos.map((t) => t.textContent),
    cortados: textos.filter((t) => t.scrollWidth > t.clientWidth + 1 || t.getBoundingClientRect().right > bloco.right + 1).length,
    cores: marcas.map((m) => getComputedStyle(m).backgroundColor),
  };
});
/** As cores P, C e G da linha do item na dieta (a mesma `ValoresDaDieta` da lista de alimentos), fora do bloco dos substitutos. */
const coresDosMacrosDoItem = (page: Page) => page.evaluate(() => ['P', 'C', 'G'].map((letra) => {
  const marca = [...document.querySelectorAll<HTMLElement>('div')].find((m) => {
    const r = m.getBoundingClientRect();
    return r.width === 8 && r.height === 8 && !m.closest('[data-testid="linhas-dos-substitutos"]') && (m.nextElementSibling?.textContent ?? '').startsWith(`${letra} `);
  });
  return marca ? getComputedStyle(marca).backgroundColor : null;
}));
/**
 * Os vãos DENTRO do cartão, entre o fim do conteúdo de uma peça e o começo da seguinte: numa linha só, do bloco do nome até a
 * quantidade e da kcal até o ✕; em duas, do bloco do nome até o ✕ (a linha de baixo, quantidade e kcal, começa na borda).
 */
const vaosDoCartao = (linha: Locator) => linha.evaluate((l) => {
  // O fim do conteúdo desenhado: o texto pela extensão de verdade (a caixa de um texto numa coluna estica até a borda) e as
  // peças sem texto (ícone, marca da cor) pela caixa.
  const fim = (el: Element) => {
    const direitas: number[] = [];
    const textos = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let t = textos.nextNode(); t; t = textos.nextNode()) {
      if (!(t.textContent ?? '').trim()) continue;
      const r = document.createRange();
      r.selectNodeContents(t);
      const c = r.getBoundingClientRect();
      if (c.width > 0) direitas.push(c.right);
    }
    for (const e of el.querySelectorAll('svg, div')) {
      const c = e.getBoundingClientRect();
      if (c.width > 0 && c.height > 0 && (e.tagName.toLowerCase() === 'svg' || (e.children.length === 0 && !(e.textContent ?? '').trim()))) direitas.push(c.right);
    }
    return Math.max(...direitas);
  };
  const peca = (sel: string) => l.querySelector(`[data-testid="${sel}"]`)!;
  const q = peca('quantidade-do-substituto');
  const x = [...l.querySelectorAll('[aria-label]')].find((b) => (b.getAttribute('aria-label') ?? '').startsWith('Tirar o substituto'))!;
  const inicio = (el: Element) => el.getBoundingClientRect().left;
  const nome = fim(peca('bloco-do-nome'));
  // Com a quantidade à direita do nome (linha só ou valores ao lado): nome → quantidade e kcal → ✕; senão, nome → ✕.
  const aoLado = inicio(q) > peca('bloco-do-nome').getBoundingClientRect().right;
  return aoLado ? [inicio(q) - nome, inicio(x) - fim(peca('kcal-do-substituto'))] : [inicio(x) - nome];
});
const VAO_MAXIMO_NA_LINHA = 120;

for (const largura of [1920, 1280, 390, 360]) {
  test(`${largura}: cartões com nome curto e longo, mesmo arranjo e altura, selo, título e "Adicionar" como a próxima célula`, async ({ page }) => {
    const { aberto, naoTratadas, errosDaPagina } = await abrir(page, largura);
    await expect(aberto.getByText('Substitutos · 2 de 6', { exact: true })).toBeVisible();
    const linhas = aberto.getByTestId('linha-do-substituto');
    await expect(linhas).toHaveCount(2);
    const [curta, longa] = [linhas.nth(0), linhas.nth(1)];
    // A quantidade e a kcal no mesmo lugar dentro de cada cartão (a mesma distância da borda esquerda dele), com a mesma largura.
    const [cc, cl] = [await caixa(cartao(curta)), await caixa(cartao(longa))];
    for (const coluna of ['quantidade-do-substituto', 'kcal-do-substituto']) {
      const [a, b] = [await caixa(curta.getByTestId(coluna)), await caixa(longa.getByTestId(coluna))];
      expect(Math.abs((a.x - cc.x) - (b.x - cl.x)), `${coluna} no mesmo lugar do cartão`).toBeLessThan(1);
      expect(Math.abs(a.width - b.width), `${coluna} com a mesma largura`).toBeLessThan(1);
    }
    expect(Math.abs(cc.height - cl.height), 'mesma altura').toBeLessThan(1);
    // O nome longo quebra (até 2 linhas) sem empurrar a quantidade: o nome termina antes do campo.
    const nomeLongo = await caixa(longa.getByTestId('nome-do-substituto'));
    expect(nomeLongo.height).toBeGreaterThan(30);
    expect(nomeLongo.height).toBeLessThanOrEqual(44);
    // A quantidade com o "g" dentro, e o selo da origem ao lado do nome.
    await expect(curta.getByRole('textbox', { name: `Quantidade de ${FEIJAO.nome} (g)` })).toHaveValue('255');
    await expect(curta.getByText('Consultoria', { exact: true })).toBeVisible();
    await expect(longa.getByText('TACO', { exact: true })).toBeVisible();
    await expect(curta.getByText(/^194 kcal/)).toBeVisible();
    await expect(longa.getByText('≈ mesmas calorias').first()).toBeVisible();
    // "Adicionar substituto" é a barra tracejada na largura toda, embaixo da grade, igual ao "Novo alimento" (sem vão nem área vazia).
    const adicionar = await caixa(aberto.getByRole('button', { name: `Adicionar substituto de ${ARROZ.nome}` }));
    const grade = await caixa(aberto.getByTestId('linhas-dos-substitutos'));
    const { colunas, cartao: arranjo } = arranjoDosSubstitutos(grade.width);
    const umaLinha = arranjo === 'umaLinha';
    // No PC (bloco de ~632 px em 1280, ~856 em 1920) duas colunas; no celular, uma.
    expect(colunas).toBe(largura >= 1280 ? 2 : 1);
    await barraIgualAoNovoAlimento(page, aberto, adicionar, grade);
    expect(await semRolagemHorizontal(page)).toBeLessThanOrEqual(0);
    // Uma linha só: o bloco do nome (com os chips embaixo), quantidade, kcal e ✕ no mesmo centro vertical. No cartão estreito a
    // quantidade e a kcal descem, embaixo dos chips.
    expect(await arranjoDesenhado(curta), 'arranjo do cartão').toBe(arranjo);
    if (umaLinha) {
      const centro = async (l: Locator) => { const c = await caixa(l); return c.y + c.height / 2; };
      const meio = await centro(curta.getByTestId('quantidade-do-substituto'));
      for (const l of [curta.getByTestId('bloco-do-nome'), curta.getByTestId('kcal-do-substituto'), curta.getByRole('button', { name: `Tirar o substituto ${FEIJAO.nome}` })]) {
        expect(Math.abs((await centro(l)) - meio)).toBeLessThan(4);
      }
    } else if (arranjo === 'duasLinhas') {
      const [macros, quantidade] = [await caixa(curta.getByTestId('macros-do-substituto')), await caixa(curta.getByTestId('quantidade-do-substituto'))];
      expect(quantidade.y, 'quantidade embaixo dos chips').toBeGreaterThanOrEqual(macros.y + macros.height - 1);
    }
    // Os chips P, C e G logo abaixo do nome, inteiros e com as cores dos macros da linha do item (a mesma peça).
    const chips = await chipsDosMacros(curta);
    expect(chips.textos).toEqual(['P 7,2 g', 'C 20,4 g', 'G 0,8 g']);
    expect(chips.cortados, 'nenhum macro cortado').toBe(0);
    expect(chips.cores).toEqual(await coresDosMacrosDoItem(page));
    expect(new Set(chips.cores).size, 'três cores diferentes').toBe(3);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('selecionar 3 e adicionar: caixas, contador, já adicionado marcado e desabilitado, sem o atual, ordem "Mais parecido", Manter', async ({ page }) => {
  const { aberto, naoTratadas, errosDaPagina } = await abrir(page, 1920);
  await aberto.getByRole('button', { name: `Adicionar substituto de ${ARROZ.nome}` }).click();
  const folha = page.getByRole('dialog', { name: 'Adicionar substituto' });
  await folha.getByRole('button', { name: 'Tirar filtro: Macro predominante: Carboidrato' }).click();
  await expect(folha.getByRole('radiogroup', { name: 'Ordenar por' }).getByRole('radio', { name: 'Mais parecido com o atual' })).toBeChecked();
  await expect(folha.getByRole('radiogroup', { name: 'Manter' }).getByRole('radio', { name: 'Calorias', exact: true })).toBeChecked();
  await expect(folha.getByText('Substitutos de:')).toBeVisible();
  // O próprio alimento não aparece nem conta (19/12); o parecido (outro id) fica, com o aviso âmbar; o já adicionado aparece
  // marcado e desabilitado, com o motivo.
  const opcao = (nome: string) => folha.getByRole('option', { name: new RegExp(`^${nome},`) });
  await expect(opcao(ARROZ.nome)).toHaveCount(0);
  await expect(folha.getByText(`${BIBLIOTECA.length - 1} alimentos`, { exact: true })).toBeVisible();
  await expect(opcao(ARROZ_PARECIDO.nome).getByRole('note')).toHaveText('Parecido com o alimento atual');
  await expect(opcao(ARROZ_PARECIDO.nome)).not.toHaveAttribute('aria-disabled', 'true');
  await expect(opcao(FEIJAO.nome)).toHaveAttribute('aria-disabled', 'true');
  await expect(opcao(FEIJAO.nome)).toHaveAttribute('aria-selected', 'true');
  await expect(opcao(FEIJAO.nome).getByText('Já adicionado')).toBeVisible();
  await opcao(FEIJAO.nome).click({ force: true });
  await expect(opcao(FEIJAO.nome)).toHaveAttribute('aria-selected', 'true');

  const status = folha.getByRole('status').filter({ hasText: 'selecionado' });
  await expect(status).toHaveText('Nenhum selecionado · cabem mais 4');
  const botao = folha.getByRole('button', { name: /^Adicionar (substitutos|\d+ substitutos?)$/ });
  await expect(botao).toBeDisabled();
  const [b, m, c] = CANDIDATOS;
  for (const a of [m, b, c]) await opcao(a.nome).click();
  await expect(opcao(b.nome)).toHaveAttribute('aria-selected', 'true');
  await expect(status).toHaveText('3 selecionados · cabe mais 1');
  await expect(folha.getByRole('button', { name: 'Adicionar 3 substitutos' })).toBeEnabled();
  // Tocar de novo desmarca.
  await opcao(c.nome).click();
  await expect(status).toHaveText('2 selecionados · cabem mais 2');
  await opcao(c.nome).click();
  // O rodapé fica à vista sem rolar.
  const rodape = await caixa(folha.getByRole('button', { name: 'Adicionar 3 substitutos' }));
  expect(rodape.y + rodape.height).toBeLessThanOrEqual(1000);
  await folha.getByRole('button', { name: 'Adicionar 3 substitutos' }).click();
  await expect(folha).toHaveCount(0);
  await expect(aberto.getByText('Substitutos · 5 de 6', { exact: true })).toBeVisible();
  // Na ordem da escolha, depois dos que já estavam, cada um com a quantidade pelas calorias (192 kcal ÷ kcal por 100 g, passo de 5 g).
  expect(await nomesNaOrdem(aberto)).toEqual([FEIJAO.nome, NOME_LONGO, m.nome, b.nome, c.nome]);
  await expect(aberto.getByRole('textbox', { name: `Quantidade de ${b.nome} (g)` })).toHaveValue('240');
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('limite de 6: na folha as caixas restantes ficam desabilitadas; no bloco, "Limite de 6 substitutos" no lugar do botão', async ({ page }) => {
  const quatro = [...DOIS, sub(CANDIDATOS[4], 200, 190), sub(CANDIDATOS[5], 180, 189)];
  const { aberto, naoTratadas, errosDaPagina } = await abrir(page, 1920, quatro);
  await expect(aberto.getByText('Substitutos · 4 de 6', { exact: true })).toBeVisible();
  await aberto.getByRole('button', { name: `Adicionar substituto de ${ARROZ.nome}` }).click();
  const folha = page.getByRole('dialog', { name: 'Adicionar substituto' });
  await folha.getByRole('button', { name: 'Tirar filtro: Macro predominante: Carboidrato' }).click();
  const opcao = (nome: string) => folha.getByRole('option', { name: new RegExp(`^${nome},`) });
  await opcao(CANDIDATOS[0].nome).click();
  await opcao(CANDIDATOS[1].nome).click();
  await expect(folha.getByRole('status').filter({ hasText: 'selecionado' })).toHaveText('2 selecionados · Limite de 6 substitutos');
  await expect(opcao(CANDIDATOS[2].nome)).toHaveAttribute('aria-disabled', 'true');
  await expect(opcao(CANDIDATOS[2].nome)).toHaveAccessibleName(/limite de 6 substitutos$/);
  await expect(opcao(CANDIDATOS[2].nome).getByTestId('caixa-desabilitada')).toBeVisible();
  // Desmarcar continua podendo.
  await expect(opcao(CANDIDATOS[1].nome)).not.toHaveAttribute('aria-disabled', 'true');
  await folha.getByRole('button', { name: 'Adicionar 2 substitutos' }).click();
  await expect(aberto.getByText('Substitutos · 6 de 6', { exact: true })).toBeVisible();
  await expect(aberto.getByRole('button', { name: `Adicionar substituto de ${ARROZ.nome}` })).toHaveCount(0);
  const limite = aberto.getByTestId('limite-de-substitutos');
  await expect(limite).toHaveText('Limite de 6 substitutos');
  // Embaixo da grade (a barra do "Adicionar" saiu: nenhuma barra tracejada sobra).
  const [l, lista] = [await caixa(limite), await caixa(aberto.getByTestId('linhas-dos-substitutos'))];
  expect(l.y).toBeGreaterThanOrEqual(lista.y + lista.height);
  await expect(aberto.getByTestId('adicionar-substituto')).toHaveCount(0);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('aviso âmbar de parecido: com o alimento original e com outro substituto', async ({ page }) => {
  const parecidos = [...DOIS, { alimentoId: null, nome: 'arroz FICTICIO, cozido', quantidade: 150, unidade: 'g' as const }, { alimentoId: null, nome: 'Feijao  ficticio', quantidade: 100, unidade: 'g' as const }];
  const { aberto, naoTratadas, errosDaPagina } = await abrir(page, 1920, parecidos);
  const linhas = aberto.getByTestId('linha-do-substituto');
  await expect(linhas.nth(2).getByRole('note')).toHaveText('Parecido com o alimento original');
  await expect(linhas.nth(3).getByRole('note')).toHaveText('Parecido com outro substituto');
  await expect(linhas.nth(0).getByRole('note')).toHaveText('Parecido com outro substituto');
  await expect(linhas.nth(1).getByRole('note')).toHaveCount(0);
  // Com o aviso a linha continua com a mesma altura (o nome fica em 1 linha).
  expect(Math.abs((await caixa(linhas.nth(1))).height - (await caixa(linhas.nth(2))).height)).toBeLessThan(1);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('reordenar na grade: arrastando pela alça (ordem de leitura, com Desfazer) e pelo "Mover para baixo" da alça', async ({ page }) => {
  const { aberto, naoTratadas, errosDaPagina } = await abrir(page, 1920, [...DOIS, sub(CANDIDATOS[0], 240, 192)]);
  expect(await nomesNaOrdem(aberto)).toEqual([FEIJAO.nome, NOME_LONGO, CANDIDATOS[0].nome]);
  const alcas = aberto.getByTestId('alca-de-arraste');
  await aberto.getByTestId('linha-do-substituto').nth(2).scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const de = await caixa(alcas.nth(0));
  // Em 2 colunas o terceiro cartão abre a segunda linha, à esquerda: soltar na metade direita dele põe o primeiro depois dele
  // (a ordem é a de leitura, da esquerda para a direita e de cima para baixo).
  const alvo = await caixa(aberto.getByTestId('linha-do-substituto').nth(2));
  const [ax, ay] = [alvo.x + alvo.width * 0.75, alvo.y + alvo.height / 2];
  const [x0, y0] = [de.x + de.width / 2, de.y + de.height / 2];
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (let k = 1; k <= 10; k += 1) await page.mouse.move(x0 + ((ax - x0) * k) / 10, y0 + ((ay - y0) * k) / 10);
  await page.mouse.up();
  await expect.poll(() => nomesNaOrdem(aberto)).toEqual([NOME_LONGO, CANDIDATOS[0].nome, FEIJAO.nome]);
  // Soltar não abre o "Mover".
  await expect(page.getByRole('dialog', { name: FEIJAO.nome })).toHaveCount(0);
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect.poll(() => nomesNaOrdem(aberto)).toEqual([FEIJAO.nome, NOME_LONGO, CANDIDATOS[0].nome]);
  // Sem arrastar: tocar na alça abre "Mover para cima/baixo". O clique até 400 ms depois de soltar um arraste é engolido de
  // propósito (`arrastouHaPouco`: é o clique que o navegador manda ao soltar); a pessoa não clica tão rápido, o teste sim.
  await page.waitForTimeout(500);
  await aberto.getByRole('button', { name: `Mover ${FEIJAO.nome}` }).click();
  const menu = page.getByRole('dialog', { name: FEIJAO.nome });
  await expect(menu.getByRole('button', { name: /Mover para cima/ })).toHaveCount(0);
  await menu.getByRole('button', { name: /Mover para baixo/ }).click();
  await expect.poll(() => nomesNaOrdem(aberto)).toEqual([NOME_LONGO, FEIJAO.nome, CANDIDATOS[0].nome]);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('remover sem confirmação, com Desfazer no aviso (volta na mesma posição, com o que mudou depois)', async ({ page }) => {
  const { aberto, naoTratadas, errosDaPagina } = await abrir(page, 1920, [...DOIS, sub(CANDIDATOS[0], 240, 192)]);
  await aberto.getByRole('button', { name: `Tirar o substituto ${NOME_LONGO}` }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText(`“${NOME_LONGO}” removido dos substitutos.`)).toBeVisible();
  expect(await nomesNaOrdem(aberto)).toEqual([FEIJAO.nome, CANDIDATOS[0].nome]);
  await expect(aberto.getByText('Substitutos · 2 de 6', { exact: true })).toBeVisible();
  // Uma mudança no meio não se perde com o Desfazer.
  const feijao = aberto.getByRole('textbox', { name: `Quantidade de ${FEIJAO.nome} (g)` });
  await feijao.fill('300');
  await feijao.blur();
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect.poll(() => nomesNaOrdem(aberto)).toEqual([FEIJAO.nome, NOME_LONGO, CANDIDATOS[0].nome]);
  await expect(feijao).toHaveValue('300');
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

/**
 * A barra "Adicionar substituto" é a do "Novo alimento": mesma altura, na largura toda do bloco dos substitutos, logo embaixo da
 * grade (sem área vazia: no máximo o vão da grade) ou, sem substitutos, embaixo do título.
 */
async function barraIgualAoNovoAlimento(page: Page, aberto: Locator, adicionar: Caixa, grade: Caixa | null) {
  const novo = await caixa(page.getByTestId('novo-alimento').first());
  const bloco = await caixa(aberto.getByTestId('substitutos-do-editor'));
  expect(Math.abs(adicionar.height - novo.height), 'a altura do "Novo alimento"').toBeLessThan(1);
  // Alinhada ao título "Substitutos · N de 6" (o início do conteúdo do bloco) e indo até a borda direita dele.
  const titulo = await caixa(aberto.getByText(/^Substitutos · \d de 6$/));
  expect(Math.abs(adicionar.x - titulo.x), 'começa onde o título começa').toBeLessThan(1);
  expect(bloco.x + bloco.width - (adicionar.x + adicionar.width), 'vai até a borda direita do bloco').toBeLessThan(2);
  if (grade) {
    expect(adicionar.y, 'embaixo da grade').toBeGreaterThanOrEqual(grade.y + grade.height - 1);
    expect(adicionar.y - (grade.y + grade.height), 'sem área vazia entre a grade e a barra').toBeLessThanOrEqual(VAO_DA_GRADE + 1);
  }
}

// Teste-guarda (19/12): com 1, 3 e 6 substitutos, nas larguras do PC e do celular: sem rolagem horizontal; a grade na largura
// toda do bloco (sem a metade vazia), com 2 colunas nas largas e 1 nas estreitas, células da mesma altura e "Adicionar" como
// a próxima célula; nenhum macro cortado, as cores da linha do item e nenhum vão (> 120 px) dentro do cartão. Com 3, também a
// folha "Adicionar substituto": sem rolagem horizontal e o rodapé à vista.
const LARGURAS = [...RESOLUCOES.map((r) => ({ largura: r.largura, altura: r.altura })), { largura: 360, altura: 780 }, { largura: 390, altura: 844 }, { largura: 430, altura: 932 }];
const MENUS = [false, true] as const;
for (const { largura, altura } of LARGURAS) {
  // O menu recolhido dá ~180 px a mais ao conteúdo (no celular o menu não fica ao lado).
  for (const recolhido of largura >= 1280 ? MENUS : [false]) for (const quantos of [0, 3, 6]) {
    test(`guarda ${largura}×${altura}${recolhido ? ' menu recolhido' : ''} com ${quantos}: grade sem vão nem rolagem horizontal`, async ({ page }) => {
      const { aberto, naoTratadas, errosDaPagina } = await abrir(page, largura, SEIS.slice(0, quantos), altura, recolhido);
      const cartoes = aberto.getByTestId('linha-do-substituto');
      await expect(cartoes).toHaveCount(quantos);
      expect(await semRolagemHorizontal(page), `página em ${largura}`).toBeLessThanOrEqual(0);
      const bloco = await caixa(aberto.getByTestId('substitutos-do-editor'));
      await expect(aberto.getByText(`Substitutos · ${quantos} de 6`, { exact: true })).toBeVisible();
      await expect(aberto.getByText('Nenhum', { exact: true })).toHaveCount(0);
      const adicionar = aberto.getByTestId('adicionar-substituto');
      await expect(adicionar).toHaveCount(quantos < 6 ? 1 : 0);
      if (quantos === 6) await expect(aberto.getByTestId('limite-de-substitutos')).toHaveText('Limite de 6 substitutos');
      let arranjo = 'umaLinha';
      if (quantos > 0) {
        // A grade nasce em 1 coluna (mais alta) e o cartão só escolhe o arranjo depois de medir: lista, cartões e barra são lidos da tela pronta.
        await expect.poll(async () => new Set(await cartoes.evaluateAll((ls) => ls.map((l) => Math.round(l.getBoundingClientRect().x)))).size).toBe(largura >= 1280 ? 2 : 1);
        await esperarAssentar(page, 'css:[data-testid="linha-do-substituto"]', quantos);
        const lista = await caixa(aberto.getByTestId('linhas-dos-substitutos'));
        expect(bloco.x + bloco.width - (lista.x + lista.width), 'a grade vai até a borda direita do bloco').toBeLessThan(2);
        const medida = arranjoDosSubstitutos(lista.width);
        arranjo = medida.cartao;
        const colunas = medida.colunas;
        if (largura >= 1280) expect(colunas, `2 colunas em ${largura}`).toBe(2);
        if (largura < 1280) expect(colunas, 'celular: 1 coluna').toBe(1);
        const caixas = await Promise.all((await cartoes.all()).map((c) => caixa(cartao(c))));
        const xs = [...new Set(caixas.map((c) => Math.round(c.x)))];
        expect(xs.length, `colunas em ${largura}`).toBe(Math.min(colunas, caixas.length));
        for (const [i, c] of caixas.entries()) {
          expect(Math.abs(c.height - caixas[0]!.height), `célula ${i} com a altura das outras`).toBeLessThan(1);
          expect(Math.abs(c.x - caixas[i % colunas]!.x), `célula ${i} na coluna ${i % colunas}`).toBeLessThan(1);
          if (i >= colunas) expect(c.y, `célula ${i} na linha ${Math.floor(i / colunas)}`).toBeGreaterThan(caixas[i - colunas]!.y + caixas[0]!.height - 1);
          if (i % colunas === colunas - 1 || colunas === 1) expect(lista.x + lista.width - (c.x + c.width), 'a célula da direita encosta na borda').toBeLessThan(2);
        }
        if (quantos < 6) await barraIgualAoNovoAlimento(page, aberto, await caixa(adicionar), lista);
      } else {
        await expect(aberto.getByTestId('linhas-dos-substitutos')).toHaveCount(0);
        await barraIgualAoNovoAlimento(page, aberto, await caixa(adicionar), null);
      }
      const cores = await coresDosMacrosDoItem(page);
      for (const l of await cartoes.all()) {
        const chips = await chipsDosMacros(l);
        expect(chips.cortados, `macro cortado em ${largura}`).toBe(0);
        expect(chips.cores, 'as cores da linha do item').toEqual(cores);
        expect(await arranjoDesenhado(l), `arranjo do cartão em ${largura}`).toBe(arranjo);
        const vaos = await vaosDoCartao(l);
        for (const vao of vaos) expect(vao, `vão dentro do cartão em ${largura}`).toBeLessThanOrEqual(VAO_MAXIMO_NA_LINHA);
      }
      if (quantos === 3) {
        await aberto.getByRole('button', { name: `Adicionar substituto de ${ARROZ.nome}` }).click();
        const folha = page.getByRole('dialog', { name: 'Adicionar substituto' });
        await folha.getByRole('option', { name: new RegExp(`^${CANDIDATOS[4].nome},`) }).click();
        const botao = folha.getByRole('button', { name: 'Adicionar 1 substituto' });
        await expect(botao).toBeVisible();
        const b = await caixa(botao);
        expect(b.y + b.height, `rodapé à vista em ${largura}`).toBeLessThanOrEqual(altura);
        expect(await folha.evaluate((el) => el.scrollWidth - el.clientWidth), `folha em ${largura}`).toBeLessThanOrEqual(0);
        expect(await semRolagemHorizontal(page), `página com a folha em ${largura}`).toBeLessThanOrEqual(0);
      }
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}
