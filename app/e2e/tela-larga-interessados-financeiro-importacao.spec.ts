import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';

import type { PlanoResponse } from '../src/api/financeiroTipos';
import type { IndicadoresInscricoes } from '../src/api/inscricoesTipos';
import { fixarHoje } from './aluno';
import { ALUNO, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { estadoFinanceiro, INADIMPLENTE, rotasDoFinanceiro, sessaoComFinanceiro } from './financeiro-falso';
import { resumoFalso, rotasDaTela } from './inscricoes-falsas';

/**
 * Tela larga: revisão (24/11) de Interessados, Financeiro e Importação (`docs/planos/tela-larga-revisao-interessados-financeiro-importacao.md`,
 * `docs/design-e-front.md` 4.10). Por geometria, com o menu aberto: os oito indicadores de Interessados numa linha só e as
 * duas tabelas e os limites lado a lado na ultralarga (glossário embaixo); a coluna de apoio da Visão geral do Financeiro (não em 2560 nem em "Limitada");
 * a grade dos Planos que ganha colunas sem cartão sozinho; e as etapas da importação que param em 1400 px. Relógio fixo em
 * 19/10/2026; só dados fictícios, API simulada. `CAPTURAS_TELA_LARGA` aponta uma pasta para as capturas (opcional).
 */

const PASTA = process.env.CAPTURAS_TELA_LARGA;
async function capturar(page: Page, nome: string) {
  if (!PASTA) return;
  fs.mkdirSync(PASTA, { recursive: true });
  await page.screenshot({ path: path.join(PASTA, `${nome}.png`) });
}

async function caixa(alvo: Locator) {
  const c = await alvo.boundingBox();
  if (!c) throw new Error('elemento sem caixa');
  return c;
}

const semRolagemLateral = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

async function preparar(page: Page, largura: number, larguraConteudo: 'AUTOMATICA' | 'LIMITADA' = 'AUTOMATICA') {
  await page.setViewportSize({ width: largura, height: largura > 1920 ? 1440 : 1080 });
  await fixarHoje(page);
  await page.addInitScript(([id, l]) => {
    localStorage.removeItem('menu-lateral-recolhido');
    localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO', larguraConteudo: l }));
  }, [TREINADOR.id, larguraConteudo] as const);
}

// ---------- Interessados › Indicadores ----------
const INDICADORES: IndicadoresInscricoes = {
  de: '2026-09-20', ate: '2026-10-19', entradas: 42, pessoas: 39, aceites: 9, recusadas: 5, desistencias: 3, reaberturas: 2,
  aceitesDasEntradas: 7, conversao: 7 / 42, diasAteAceite: { mediana: 4, media: 5.5 },
  porMotivo: [{ motivo: 'PRECO', quantidade: 4 }, { motivo: 'SEM_RETORNO', quantidade: 3 }],
  porOrigem: [{ origem: 'INSTAGRAM', entradas: 25, aceites: 5 }, { origem: 'INDICACAO', entradas: 17, aceites: 4 }],
};
const ROTULOS = ['Entradas', 'Pessoas', 'Aceites', 'Conversão das entradas', 'Dias até o aceite (mediana)', 'Recusadas', 'Desistências', 'Reaberturas'];
const titulo = (page: Page, nome: string) => page.getByRole('heading', { name: nome, level: 2, exact: true });

async function abrirIndicadores(page: Page, largura: number) {
  await preparar(page, largura);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...rotasDaTela(),
    'GET /inscricoes': { corpo: { itens: [resumoFalso(1)], total: 1 } },
    'GET /inscricoes/indicadores': { corpo: INDICADORES },
  });
  await page.goto('/treinador/interessados?visao=indicadores');
  await expect(page.getByText('7 de 42 já viraram aluno')).toBeVisible();
  return api;
}

const cartoesDosIndicadores = (page: Page) =>
  Promise.all(ROTULOS.map((r) => caixa(page.getByLabel(new RegExp(`^${r.replace(/[()]/g, '\\$&')}: `)).first())));

test('Interessados › Indicadores em 3440 px: os números numa linha, as tabelas e os limites lado a lado e o glossário embaixo, sem texto corrido longo', async ({ page }) => {
  const { errosDaPagina } = await abrirIndicadores(page, 3440);
  await expect(async () => {
    const cartoes = await cartoesDosIndicadores(page);
    for (const c of cartoes) expect(Math.abs(c.y - cartoes[0].y)).toBeLessThan(2);
    const [perdas, origem, glossario, limites] = await Promise.all(['Perdas por motivo', 'Entradas por origem', 'Como contamos', 'Limites dos dados'].map((n) => caixa(titulo(page, n))));
    for (const t of [origem, limites]) expect(Math.abs(t.y - perdas.y)).toBeLessThan(2);
    expect(origem.x).toBeGreaterThan(perdas.x);
    expect(limites.x).toBeGreaterThan(origem.x);
    // Sem faixa vazia (09/12): com as quatro numa linha o glossário deixava as outras três ~500 px mais curtas.
    expect(glossario.y).toBeGreaterThan(perdas.y + 40);
  }).toPass({ timeout: 10_000 });
  // A tabela de duas colunas não estica até a área toda: cada análise tem um terço dela, e ela segue em colunas.
  expect((await caixa(page.getByRole('table', { name: 'Perdas por motivo' }))).width).toBeLessThan(1100);
  await expect(page.getByRole('table', { name: 'Perdas por motivo' }).getByRole('columnheader', { name: 'Motivo' })).toBeVisible();
  // Texto corrido dos limites em ~72 caracteres.
  const paragrafo = await caixa(page.getByText(/^As datas são as de Brasília/).first());
  expect(paragrafo.width).toBeLessThanOrEqual(720);
  await semRolagemLateral(page);
  await capturar(page, 'interessados-indicadores-3440');
  expect(errosDaPagina).toEqual([]);
});

// 14/12 (`docs/planos/glossario-de-metricas-15-12.md`): os números em grupos; em 1920 e 2560 o Funil (5) numa linha e
// Saídas + Pagamento na de baixo; em 3440 os doze numa linha.
test('Interessados › Indicadores em 1920 px: o Funil numa linha, Saídas embaixo, e o glossário em faixa inteira', async ({ page }) => {
  const { errosDaPagina } = await abrirIndicadores(page, 1920);
  await expect(async () => {
    const cartoes = await cartoesDosIndicadores(page);
    expect(cartoes.filter((c) => Math.abs(c.y - cartoes[0].y) < 2)).toHaveLength(5);
    const [perdas, origem, glossario] = await Promise.all(['Perdas por motivo', 'Entradas por origem', 'Como contamos'].map((n) => caixa(titulo(page, n))));
    expect(Math.abs(origem.y - perdas.y)).toBeLessThan(2);
    expect(glossario.y).toBeGreaterThan(perdas.y + 40);
  }).toPass({ timeout: 10_000 });
  await semRolagemLateral(page);
  expect(errosDaPagina).toEqual([]);
});

test('Interessados › Indicadores em 2560 px: o Funil numa linha, Saídas embaixo; as tabelas lado a lado e o glossário em faixa inteira', async ({ page }) => {
  const { errosDaPagina } = await abrirIndicadores(page, 2560);
  await expect(async () => {
    const cartoes = await cartoesDosIndicadores(page);
    expect(cartoes.filter((c) => Math.abs(c.y - cartoes[0].y) < 2)).toHaveLength(5);
    for (const c of cartoes.slice(5)) expect(Math.abs(c.y - cartoes[5].y)).toBeLessThan(2);
    const [perdas, origem, glossario] = await Promise.all(['Perdas por motivo', 'Entradas por origem', 'Como contamos'].map((n) => caixa(titulo(page, n))));
    expect(Math.abs(origem.y - perdas.y)).toBeLessThan(2);
    expect(glossario.y).toBeGreaterThan(perdas.y + 40);
  }).toPass({ timeout: 10_000 });
  // A tabela segue em colunas (não vira cartões).
  await expect(page.getByRole('table', { name: 'Perdas por motivo' }).getByRole('columnheader', { name: 'Motivo' })).toBeVisible();
  await semRolagemLateral(page);
  expect(errosDaPagina).toEqual([]);
});

// ---------- Financeiro › Visão geral e Planos ----------
const plano = (n: number): PlanoResponse => ({
  id: `f0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, nome: `Plano ${n}`, valorCentavos: 15_000 + n * 100, periodicidade: 'MENSAL',
  arquivado: false, criadoEm: '2026-10-01T12:00:00Z', versao: 0, tempoMinimoMeses: null, regraDeSaida: null, linkDePagamento: null, incluiTreino: true, incluiDieta: true,
});
const RENOVACOES = {
  renovacoesProximasCount: 1, renovacoesProximasCentavos: 30_000, projecaoAnualCentavos: 120_000, encerraramSemRenovarCount: 1,
  encerraramSemRenovar: [{ contratacaoId: 'c1', alunoId: ALUNO.id, alunoNome: 'Aluno Fictício Um', terminoVigencia: '2026-10-16', valorCentavos: 70_000 }],
};

async function abrirFinanceiro(page: Page, largura: number, aba: string, planos = 8, larguraConteudo: 'AUTOMATICA' | 'LIMITADA' = 'AUTOMATICA') {
  await preparar(page, largura, larguraConteudo);
  const estado = estadoFinanceiro({ inadimplentes: [INADIMPLENTE], renovacoes: RENOVACOES, planos: Array.from({ length: planos }, (_, i) => plano(i + 1)) });
  const api = await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estado) });
  await page.goto(`/treinador/financeiro?aba=${aba}`);
  return api;
}

test('Financeiro › Visão geral em 3440 px: renovações, próximos, líquido e resultado do mês numa coluna de apoio ao lado da inadimplência', async ({ page }) => {
  const { errosDaPagina } = await abrirFinanceiro(page, 3440, 'visao');
  await expect(page.getByTestId('visao-com-coluna-de-apoio')).toBeVisible();
  // Em `toPass`: a barra de rolagem que entra quando os cartões carregam desloca tudo ~16 px entre uma medida e outra.
  await expect(async () => {
    const tabela = await caixa(page.getByRole('table', { name: 'Alunos com cobrança vencida' }));
    // Por proporção, sem o teto de 1800 (08/12): a coluna principal leva três partes da largura e a de apoio, uma.
    expect(tabela.width).toBeGreaterThan(1800);
    const renovacoes = await caixa(titulo(page, 'Renovações próximas'));
    const proximos = await caixa(titulo(page, 'Próximos recebimentos'));
    const colunaDeApoio = await caixa(page.getByTestId('linha-previsoes'));
    expect(renovacoes.x).toBeGreaterThan(tabela.x + tabela.width);
    // Empilhados na coluna (não lado a lado) e alinhados à direita com os indicadores do topo.
    expect(Math.abs(proximos.x - renovacoes.x)).toBeLessThan(2);
    expect(proximos.y).toBeGreaterThan(renovacoes.y);
    const topo = await caixa(page.getByText('Valor médio por aluno').first());
    expect(colunaDeApoio.x + colunaDeApoio.width).toBeGreaterThan(topo.x);
    expect(colunaDeApoio.width).toBeGreaterThanOrEqual(480);
    expect(colunaDeApoio.width).toBeLessThan(tabela.width / 2);
  }).toPass({ timeout: 10_000 });
  await semRolagemLateral(page);
  await capturar(page, 'financeiro-visao-3440');
  expect(errosDaPagina).toEqual([]);
});

test('Financeiro › Visão geral em 2560 px: a coluna de apoio também abre (antes a tela parava em 1800 e sobravam ~490 px vazios à direita)', async ({ page }) => {
  const { errosDaPagina } = await abrirFinanceiro(page, 2560, 'visao');
  await expect(page.getByTestId('visao-com-coluna-de-apoio')).toBeVisible();
  await expect(async () => {
    const tabela = await caixa(page.getByRole('table', { name: 'Alunos com cobrança vencida' }));
    const colunaDeApoio = await caixa(page.getByTestId('linha-previsoes'));
    const topo = await caixa(page.getByText('Valor médio por aluno').first());
    expect(colunaDeApoio.x).toBeGreaterThan(tabela.x + tabela.width);
    expect(colunaDeApoio.width).toBeGreaterThanOrEqual(480);
    // Até a borda direita dos indicadores do topo: nada vazio ao lado.
    expect(colunaDeApoio.x + colunaDeApoio.width).toBeGreaterThan(topo.x + topo.width);
  }).toPass({ timeout: 10_000 });
  await semRolagemLateral(page);
  expect(errosDaPagina).toEqual([]);
});

test('Financeiro › Visão geral em 3440 px (limitada): o conteúdo para em 1800, sem espaço para a coluna de apoio, e fica em uma coluna', async ({ page }) => {
  const { errosDaPagina } = await abrirFinanceiro(page, 3440, 'visao', 8, 'LIMITADA');
  await expect(titulo(page, 'Renovações próximas')).toBeVisible();
  await expect(page.getByTestId('visao-com-coluna-de-apoio')).toHaveCount(0);
  const tabela = await caixa(page.getByRole('table', { name: 'Alunos com cobrança vencida' }));
  expect((await caixa(titulo(page, 'Renovações próximas'))).y).toBeGreaterThan(tabela.y + tabela.height);
  await semRolagemLateral(page);
  expect(errosDaPagina).toEqual([]);
});

/** Cartões na primeira linha da grade, a largura de todos e a borda esquerda da primeira e da última linha. */
const linhasDosPlanos = (page: Page) => page.getByRole('button', { name: /^Abrir plano / }).evaluateAll((els) => {
  const caixas = els.map((el) => el.getBoundingClientRect());
  const naLinha = (topo: number) => caixas.filter((c) => Math.abs(c.top - topo) < 2);
  const primeira = naLinha(caixas[0].top);
  const ultima = naLinha(caixas[caixas.length - 1].top);
  const larguras = caixas.map((c) => c.width);
  return {
    porLinha: primeira.length, variacaoDaLargura: Math.max(...larguras) - Math.min(...larguras),
    esquerdaDaPrimeira: Math.round(Math.min(...primeira.map((c) => c.left))), esquerdaDaUltima: Math.round(Math.min(...ultima.map((c) => c.left))),
  };
});

// #205 (10/12, `LARGURA_MAXIMA_DO_CARTAO` = 520 em `dominio/gradeDosPlanos`): esticar a última linha (ou descer o teto para
// fugir de um cartão sozinho) passaria de 520 px, então nesses casos a grade fica `igual`: células de largura única e a última
// linha à esquerda (`ultimaLinhaDosPlanos`). Colunas do jest: 3440 (~3044 px de grade) com 8 ou 7 planos = 6; 1920 (~1589) com 8 = 3.
const LARGURA_MAXIMA_DO_CARTAO = 520;
for (const [largura, planos, porLinha] of [[3440, 8, 6], [3440, 7, 6], [1920, 8, 3]] as const) {
  test(`Financeiro › Planos em ${largura} px com ${planos} planos: ${porLinha} na primeira linha, células iguais e a última linha à esquerda`, async ({ page }) => {
    const { errosDaPagina } = await abrirFinanceiro(page, largura, 'planos', planos);
    await expect(page.getByRole('button', { name: 'Abrir plano Plano 1' })).toBeVisible();
    await expect.poll(async () => (await linhasDosPlanos(page)).porLinha).toBe(porLinha);
    const linhas = await linhasDosPlanos(page);
    expect(linhas.variacaoDaLargura).toBeLessThanOrEqual(1);
    expect(Math.abs(linhas.esquerdaDaUltima - linhas.esquerdaDaPrimeira)).toBeLessThanOrEqual(1);
    const cartao = await caixa(page.getByRole('button', { name: 'Abrir plano Plano 1' }));
    expect(cartao.width).toBeLessThanOrEqual(LARGURA_MAXIMA_DO_CARTAO);
    await semRolagemLateral(page);
    expect(errosDaPagina).toEqual([]);
  });
}

// ---------- Importação ----------
const ANALISE = {
  abas: [
    { indice: 0, nome: 'Alunos', tipo: 'ALUNOS', linhaDoCabecalho: 1, linhas: 3, campos: { CODIGO: 0, ALUNO: 1 }, avisos: [], formato: 'TABELA', blocos: [], tipoSalvo: null },
  ],
  ligacoes: [],
  resumo: {
    alunos: 3, alunosInativos: 0, pesos: 0, pesosIniciais: 0, pesosIniciaisNoHistorico: 0, treinos: 0, exercicios: 0, refeicoes: 0, itensDeDieta: 0,
    suplementos: 0, exerciciosNaLista: 0, nomesDeExercicio: { certo: 0, provavel: 1, nenhum: 0 }, nomesDeAlimento: { certo: 0, provavel: 0, nenhum: 0 },
    prescricoes: 0, prescricoesNaoEntendidas: 0, prescricoesComSobra: 0, faixasRecuperadasDeData: 0,
  },
  problemas: [], problemasAlem: 0, problemasPorTipo: {},
  exercicios: [{ nome: 'Supino reto c/ hal.', nivel: 'PROVAVEL', sugestao: 'Supino reto com halteres', origem: 'BIBLIOTECA', nota: 0.7, ocorrencias: 3, respostaSalva: null, idSalvo: null }],
  alimentos: [], suplementos: [], situacoes: [], respostasSalvas: 0,
};

async function abrirImportacao(page: Page, largura: number) {
  await preparar(page, largura);
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'BIBLIOTECA_LER'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /importacoes': { corpo: { itens: [], total: 0, pagina: 0 } },
    'GET /exercicios': { corpo: [{ id: 'e1', nome: 'Supino reto com halteres', grupoMuscular: 'Peito' }] },
    'POST /importacoes/planilha-completa/analisar': (_p, route) => json(route, ANALISE),
    'GET /importacoes/assistidas/sessoes': { corpo: [] },
  });
}

/** Teto das etapas, medido a partir da borda esquerda do conteúdo (a do título da página). */
const TETO = 1400 + 2;

// 30/11: a planilha completa não tem mais o teto de 1400 px (o indicador de etapas ocupa a largura toda e o rodapé é fixo).
test('Importação › planilha completa em 3440 px: o passo atual das etapas e a busca não esticam, sem rolagem lateral', async ({ page }) => {
  const { errosDaPagina } = await abrirImportacao(page, 3440);
  await page.goto('/treinador/importacao/planilha-completa');
  await expect(page.getByRole('heading', { name: 'Planilha completa', level: 1 })).toBeVisible();
  await page.getByLabel('Arquivo da planilha').setInputFiles({ name: 'planilha.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('PK ficticio') });
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('button', { name: /^Tipo da aba “Alunos”/ })).toBeVisible();
  const etapa = await caixa(page.getByLabel(/^Etapa 2 de 5/));
  expect(etapa.width).toBeLessThanOrEqual(TETO);
  await page.getByRole('button', { name: 'Continuar' }).click();
  const busca = await caixa(page.getByLabel('Buscar em exercícios'));
  expect(busca.width).toBeLessThanOrEqual(640);
  await semRolagemLateral(page);
  await capturar(page, 'importacao-planilha-nomes-3440');
  expect(errosDaPagina).toEqual([]);
});

test('Importação › nova importação em 3440 px ocupa a área toda (sem teto de 1400 px); a assistida ocupa a largura toda, com a trilha das etapas no topo', async ({ page }) => {
  const { errosDaPagina } = await abrirImportacao(page, 3440);
  await page.goto('/treinador/importacao/nova');
  const h1 = await caixa(page.getByRole('heading', { level: 1 }));
  // Entrada única (26/11): o cartão do arquivo é o primeiro da etapa 1; mede a área do arquivo (o botão dela ocupa a largura).
  const planilha = await caixa(page.getByRole('button', { name: 'Escolher arquivo' }));
  expect(planilha.x).toBeLessThan(h1.x + 60);
  // Regra "sem faixa vazia" (07/12): a área do arquivo vai até o respiro da borda direita (48 px na ultralarga) mais o recuo do
  // cartão (~53 px), não para em 1400.
  expect(planilha.x + planilha.width - h1.x).toBeGreaterThan(TETO);
  expect(3440 - (planilha.x + planilha.width)).toBeLessThanOrEqual(48 + 64);
  const cancelar = await caixa(page.getByRole('button', { name: 'Cancelar' }));
  expect(cancelar.x).toBeGreaterThanOrEqual(h1.x);

  // Assistida (10/12): sem coluna lateral; a trilha das etapas e a área de soltar vão até o respiro da borda direita.
  await page.goto('/treinador/importacao/assistida');
  await expect(page.getByRole('heading', { name: '1 · Arquivos' })).toBeVisible();
  const h1b = await caixa(page.getByRole('heading', { name: 'Importação assistida', level: 1 }));
  await expect(page.getByRole('complementary', { name: 'Etapas da importação' })).toHaveCount(0);
  const trilha = await caixa(page.getByRole('list', { name: 'Etapas da importação' }));
  expect(trilha.x + trilha.width - h1b.x).toBeGreaterThan(TETO);
  expect(3440 - (trilha.x + trilha.width)).toBeLessThanOrEqual(48 + 64);
  const area = await caixa(page.getByTestId('area-de-soltar'));
  expect(3440 - (area.x + area.width)).toBeLessThanOrEqual(48 + 64);
  await semRolagemLateral(page);
  expect(errosDaPagina).toEqual([]);
});
