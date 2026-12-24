import { expect, test, type Page } from '@playwright/test';
import type { Configuracao, Receita } from '../src/api/tipos';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Metodologia da consultoria, leitura e editor (21/12; plano `docs/planos/metodologia-leitura-21-12.md`). Dados fictícios: os
 * tipos renomeados por extenso ("Feeder set", "Working set") e o Cluster chamado "Muscle Round", com a explicação padrão que
 * repete o nome no começo. Teste-guarda: chips com os valores do modelo, nome não repetido, itens e cartões com a altura do
 * conteúdo (vão fixo entre os da mesma coluna) e nenhuma área vazia de mais de ~120 px nos itens e no "Geral".
 */
const ID = 'm0000000-0000-4000-8000-000000000021';
const VAO_DAS_LISTAS = 16;
const VAZIO_MAXIMO = 120;

function metodologiaRenomeada(): Configuracao {
  const c = structuredClone(CONFIGURACAO_PADRAO);
  const [aq, fs, ws, bo, top] = c.tipos;
  fs.nome = 'Feeder set';
  fs.repeticoes = { min: 3, max: 3 };
  ws.nome = 'Working set';
  ws.esforcoPadrao = { rir: 1, rpe: null };
  bo.esforcoPadrao = null;
  top.cargaPadrao = { modo: 'ACIMA_DA_ANTERIOR', percentualMin: 5, percentualMax: 10 };
  c.tipos = [aq, fs, ws, bo, top];
  c.tecnicas = c.tecnicas.map((t) => (t.tipo === 'CLUSTER' ? { ...t, nome: 'Muscle Round' } : t));
  c.instrucoesTreino = Array.from({ length: 12 }, (_, i) => `Instrução fictícia ${i + 1}: descanse e hidrate-se.`).join('\n');
  c.rodapePdf = '';
  return c;
}

const receita = (conteudo: Configuracao): Receita =>
  ({ id: ID, tipo: 'METODOLOGIA', origem: 'CONSULTORIA', nome: 'Metodologia fictícia', descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo });

async function abrir(page: Page, conteudo: Configuracao, editar = false) {
  const r = receita(conteudo);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /exercicios': { corpo: [] },
    'GET /receitas': (p, route) => json(route, p.busca.get('tipo') === 'METODOLOGIA' ? [r] : []),
    [`GET /receitas/${ID}`]: (_p, route) => json(route, r),
  });
  await page.goto(`/treinador/planejamento/modelo/${ID}${editar ? '/editar' : ''}`);
  return api;
}

/** "Geral": em cada coluna, quanto sobra entre a base do último texto ou campo e a base da coluna. */
function vaosDoGeral(page: Page) {
  return page.getByText(/^Arredondar a sugestão de carga/).first().evaluate((el) => {
    let linha: HTMLElement | null = el as HTMLElement;
    while (linha && !(getComputedStyle(linha).flexDirection === 'row' && linha.children.length >= 2 && linha.getBoundingClientRect().width > 600)) linha = linha.parentElement;
    if (!linha) return [];
    return Array.from(linha.children).map((coluna) => {
      const folhas = Array.from(coluna.querySelectorAll('*')).filter((x) => x.children.length === 0 && x.getBoundingClientRect().height > 0);
      return coluna.getBoundingClientRect().bottom - Math.max(...folhas.map((x) => x.getBoundingClientRect().bottom));
    });
  });
}

/** Colunas das listas: cada coluna, os cartões (topo e base) e a base do último item de cada cartão. */
function medirColunas(page: Page) {
  return page.locator('[data-colunas-livres="sim"]').last().evaluate((raiz) => Array.from(raiz.children).map((coluna) =>
    Array.from(coluna.children).map((cartao) => {
      const r = cartao.getBoundingClientRect();
      const itens = Array.from(cartao.querySelectorAll('[role="listitem"], [aria-expanded]'));
      const base = Math.max(...itens.map((i) => i.getBoundingClientRect().bottom), r.top);
      return { topo: r.top, base: r.bottom, esquerda: r.left, baseDoConteudo: base };
    })));
}

function conferirColunas(colunas: Awaited<ReturnType<typeof medirColunas>>) {
  expect(colunas.flat()).toHaveLength(3);
  const topo = colunas[0][0].topo;
  for (const coluna of colunas) {
    expect(Math.abs(coluna[0].topo - topo)).toBeLessThanOrEqual(1);
    // Vão fixo entre os cartões da mesma coluna (nunca espalhado para as colunas terminarem juntas).
    for (let i = 1; i < coluna.length; i++) expect(Math.abs(coluna[i].topo - coluna[i - 1].base - VAO_DAS_LISTAS)).toBeLessThanOrEqual(1);
    // Cada cartão com a altura do conteúdo: da base do último item até a base do cartão, só o respiro do cartão.
    for (const cartao of coluna) expect(cartao.base - cartao.baseDoConteudo).toBeLessThan(48);
  }
}

for (const largura of [390, 1280, 1366, 1920, 2560, 3440]) {
  test(`leitura: chips, nome sem repetir, colunas pelo conteúdo e "Geral" sem vão (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    const api = await abrir(page, metodologiaRenomeada());
    await expect(page.getByText('Tipos de série · 5', { exact: true })).toBeVisible();

    // Chips da prescrição padrão, com os valores do modelo, na ordem repetições, carga e esforço.
    const chips = async (nome: string) => page.getByRole('list', { name: `Prescrição padrão de ${nome}`, exact: true }).getByRole('listitem').allInnerTexts();
    expect(await chips('Aquecimento')).toEqual(['10 a 15 reps']);
    expect(await chips('Feeder set')).toEqual(['3 reps', '85% da Working set']);
    expect(await chips('Working set')).toEqual(['3 a 6 reps', 'carga de trabalho', '1 RIR']);
    expect(await chips('Back off')).toEqual(['6 a 8 reps', '85% da Working set']);
    expect(await chips('Top set')).toEqual(['6 a 8 reps', '5% a 10% acima', 'até a falha']);
    // Combinações com o tamanho.
    for (const [nome, tamanho] of [['Superset', '2 exercícios'], ['Tri-set', '3 exercícios'], ['Giant set', '4+ exercícios'], ['Circuito', '3+ exercícios · voltas']]) {
      expect(await page.getByRole('list', { name: `Tamanho de ${nome}`, exact: true }).getByRole('listitem').allInnerTexts()).toEqual([tamanho]);
    }

    // O nome do item não se repete no começo da explicação (só na exibição: o texto gravado continua com ele).
    for (const prefixo of [/^Feeder set:/, /^Working set:/, /^Muscle Round:/]) await expect(page.getByText(prefixo)).toHaveCount(0);
    const explicacao = page.getByText(/^Série de reconhecimento\. Aumente a carga/);
    await expect(explicacao).toBeVisible();
    await expect(page.getByText(/^A série é dividida em blocos de repetições/)).toBeVisible();
    // Largura toda e ao menos 13 px.
    expect(await explicacao.evaluate((e) => [getComputedStyle(e).maxWidth, parseFloat(getComputedStyle(e).fontSize) >= 13])).toEqual(['none', true]);

    // "Geral": rodapé vazio diz "Sem rodapé"; instruções longas em 6 linhas com "Ver tudo"; nenhum vão > 120 entre as colunas.
    await expect(page.getByText('Sem rodapé', { exact: true })).toBeVisible();
    await expect(page.getByText('Atingir o topo da faixa', { exact: true })).toBeVisible();
    const fins = await Promise.all([page.getByText('Atingir o topo da faixa', { exact: true }), page.getByRole('button', { name: 'Ver tudo das instruções do treino' }), page.getByText('Sem rodapé', { exact: true })]
      .map((l) => caixaParada(l)));
    // A base da última peça de cada coluna (agrupadas pela posição na horizontal): nenhuma acaba mais de 120 px antes da outra.
    const basesPorColuna = new Map<number, number>();
    for (const b of fins) basesPorColuna.set(Math.round(b!.x / 8), Math.max(basesPorColuna.get(Math.round(b!.x / 8)) ?? 0, b!.y + b!.height));
    const bases = [...basesPorColuna.values()];
    if (largura >= 1366) expect(bases.length).toBeGreaterThan(1);
    if (bases.length > 1) expect(Math.max(...bases) - Math.min(...bases)).toBeLessThanOrEqual(VAZIO_MAXIMO);
    await page.getByRole('button', { name: 'Ver tudo das instruções do treino' }).click();
    await expect(page.getByText(/Instrução fictícia 12:/)).toBeVisible();

    // Listas em colunas pelo conteúdo: 1 no celular, 3 nas telas largas, nunca esticadas.
    const colunas = await medirColunas(page);
    if (largura === 390) expect(colunas).toHaveLength(1);
    if (largura >= 1920) expect(colunas).toHaveLength(3);
    conferirColunas(colunas);
    // Itens sem área vazia interna: a base de cada item fica perto da base do seu último texto.
    const vazios = await page.locator('[role="listitem"]').evaluateAll((itens) => itens.filter((i) => i.querySelector('[role="list"]') !== null || i.parentElement?.getAttribute('role') === 'list')
      .map((i) => i.getBoundingClientRect().bottom - Math.max(...Array.from(i.querySelectorAll('div[dir="auto"]')).map((t) => t.getBoundingClientRect().bottom))));
    expect(Math.max(...vazios)).toBeLessThan(VAZIO_MAXIMO);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`leitura: com os nomes padrão (FS, WS, Cluster) o rótulo do texto padrão também sai (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await abrir(page, structuredClone(CONFIGURACAO_PADRAO));
    await expect(page.getByText('Tipos de série · 5', { exact: true })).toBeVisible();
    for (const prefixo of [/^Feeder set:/, /^Working set:/, /^Muscle Round:/]) await expect(page.getByText(prefixo)).toHaveCount(0);
    await expect(page.getByText(/^Série de reconhecimento\. Aumente a carga/)).toBeVisible();
    await expect(page.getByText(/^A série é dividida em blocos de repetições/)).toBeVisible();
    expect(await page.getByRole('list', { name: 'Prescrição padrão de FS', exact: true }).getByRole('listitem').allInnerTexts()).toEqual(['3 a 5 reps', '85% da WS']);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`leitura: modelo vazio mostra o vazio de cada lista e "—" no Geral (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const vazia = { ...metodologiaRenomeada(), tipos: [], tecnicas: [], combinacoes: [], instrucoesTreino: '' } as Configuracao;
    const api = await abrir(page, vazia);
    await expect(page.getByText('Nenhum tipo de série.', { exact: true })).toBeVisible();
    await expect(page.getByText("Nenhuma técnica. As séries ficam só com 'Nenhuma'.", { exact: true })).toBeVisible();
    await expect(page.getByText('Nenhuma combinação.', { exact: true })).toBeVisible();
    await expect(page.getByText('Sem rodapé', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /instruções do treino/ })).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280, 1366, 3440]) {
  test(`editor: o mesmo arranjo (Geral em grade, listas pelo conteúdo) e o resumo sem o nome repetido (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    const api = await abrir(page, metodologiaRenomeada(), true);
    await expect(page.getByRole('button', { name: 'Salvar modelo', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Muscle Round, recolhido/ })).toBeVisible();
    await expect(page.getByText(/^Muscle Round:/)).toHaveCount(0);
    await expect(page.getByText(/^A série é dividida em blocos/)).toBeVisible();
    const colunas = await medirColunas(page);
    if (largura === 390) expect(colunas).toHaveLength(1);
    if (largura === 3440) expect(colunas).toHaveLength(3);
    conferirColunas(colunas);
    // "Geral" sem vão de mais de 120 px no fim de nenhuma coluna (as instruções crescem até a base).
    for (const vao of await vaosDoGeral(page)) expect(vao).toBeLessThan(VAZIO_MAXIMO);
    if (largura === 3440) {
      // Geral em três colunas: arredondamento, instruções e rodapé lado a lado.
      const [a, b, c] = await Promise.all([/^Arredondar a sugestão/, /^Instruções do treino/, /^Rodapé do PDF/].map((n) => caixaParada(page.getByText(n).first())));
      expect(a!.x).toBeLessThan(b!.x);
      expect(b!.x).toBeLessThan(c!.x);
      expect(Math.abs(a!.y - c!.y)).toBeLessThanOrEqual(2);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
  });
}
