import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AnterioresDoPacote, PainelAluno, ProgressoPonto, RecordesDoPacote, Sessao } from '../src/api/tipos';
import { ALUNO, sessao, simularApi } from './api-falsa';
import { fixarHoje, linhaFechada, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { caixaParada } from './layoutEstavel';

/**
 * Exercício do aluno na web larga (27/11, contêiner do treinador; `aluno/exercicio/colunasDoExercicio`): com espaço, o
 * exercício à esquerda fixo ao rolar (nome, meta com o Histórico e as seções Descanso, Vídeo embutido e "Como fazer" aberto,
 * 380/420/440 pela faixa) e a carga de trabalho com as séries numa coluna só, na ordem, ocupando o resto na faixa normal; da
 * larga em diante as séries param em 880 (ou menos, até 640) e o resto vira a coluna do próximo exercício e do histórico
 * aberto (em duas a partir de 752). A barra fixa (Anterior à esquerda, Próximo à direita) fica na largura das séries. Abaixo
 * de 972 px úteis (celular, 1024 com o menu aberto ou minimizado) nada muda. Só dados fictícios. `E2E_CAPTURAS` (ou
 * `CAPTURAS`, pasta fora do repositório) liga o teste das capturas.
 */

const CARGA = { modo: 'CARGA_TRABALHO' as const, percentualMin: null, percentualMax: null };

/** Três exercícios; o do meio tem vídeo, explicação, exercício da biblioteca (Histórico) e seis séries com descanso. */
function sessoes(comVideo: boolean, titulo = 'Remada curvada de teste'): Sessao[] {
  const s = sessaoFalsa('lay', 'Treino de layout', 1, 3);
  s.exercicios[1] = {
    ...s.exercicios[1], uid: 'meio', exercicioId: 'ex-meio', nome: titulo,
    alternativas: [{ exercicioId: 'alternativa-ficticia', nome: 'Remada com halteres', videoUrl: null }],
    videoUrl: comVideo ? 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' : null, observacao: 'Tronco firme e cotovelos junto ao corpo.',
    series: Array.from({ length: 6 }, (_, i) => ({ uid: `meio-s${i + 1}`, tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: CARGA, esforco: null, descansoSegundos: 90 })),
  };
  return [s];
}

const PONTOS: ProgressoPonto[] = [
  { data: '2026-09-28', maiorCargaTrabalho: 55, repeticoes: 10 },
  { data: '2026-10-05', maiorCargaTrabalho: 57.5, repeticoes: 9 },
  { data: '2026-10-12', maiorCargaTrabalho: 60, repeticoes: 8 },
];
/** A última vez e os recordes do exercício do meio (vêm no pacote, com "Concluir treino" ligado): o histórico com conteúdo real. */
const RECORDES: RecordesDoPacote = {
  ate: '2026-10-19',
  exercicios: { 'ex-meio': { maiorCarga: 62.5, maiorVolume: 600, repeticoesPorCarga: [{ carga: 60, repeticoes: 10 }, { carga: 62.5, repeticoes: 6 }] } },
};
const ANTERIORES: AnterioresDoPacote = {
  ate: '2026-10-19',
  exercicios: { 'ex-meio': { data: '2026-10-12', series: Array.from({ length: 6 }, (_, i) => ({ tipo: 'WORKING' as const, ordem: i + 1, carga: 60, repeticoes: 8, etapas: null })) } },
};
const PASTA = process.env.E2E_CAPTURAS ?? process.env.CAPTURAS;

const marcar = (page: Page) => page.getByRole('checkbox', { name: /^Marcar série \d como feita/ });
/** O cartão de cada série (aberta, fechada ou feita): na sanfona só a aberta tem o ✓, então posição e contagem vêm do cartão. */
const cartoes = (page: Page) => page.locator('[data-testid^="serie-"]:not([data-testid$="-faixa"])');
const apoio = (page: Page) => page.getByRole('complementary', { name: 'Sobre o exercício' });
const extras = (page: Page) => page.getByRole('complementary', { name: 'Próximo exercício e histórico' });
const semRolagemDeLado = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

interface Opcoes { tema?: 'ESCURO' | 'CLARO'; altura?: number; menuMinimizado?: boolean; comVideo?: boolean; exercicio?: string; titulo?: string; series?: number }

async function abrir(page: Page, largura: number, opcoes: Opcoes = {}) {
  const { tema = 'ESCURO', altura = 1080, menuMinimizado = false, comVideo = true, exercicio = 'meio', titulo = 'Remada curvada de teste', series = 6 } = opcoes;
  await page.setViewportSize({ width: largura, height: altura });
  await page.addInitScript(([id, t, min]) => {
    try {
      localStorage.setItem('menu-lateral-recolhido', min ? '1' : '0');
      localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t }));
    } catch { /* sem armazenamento */ }
  }, [ALUNO.id, tema, menuMinimizado] as const);
  await fixarHoje(page);
  const base = await sessaoDeAlunoComTreino(page, sessoes(comVideo, exercicio === 'meio' ? titulo : undefined));
  const painel = (base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo;
  const api = await simularApi(page, {
    ...base,
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'GET /aluno/painel': { corpo: { ...painel, recordes: RECORDES, anteriores: ANTERIORES } },
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } },
    'GET /aluno/exercicios/demonstracoes': { corpo: [] },
    'GET /aluno/progresso': { corpo: PONTOS },
    // Notas do exercício (30/11; o AlunoProvider as busca com o retorno ligado): sem nota.
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
  });
  await page.goto(`/aluno/sessao/lay/${exercicio}?data=2026-10-19`);
  await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
  await expect(cartoes(page)).toHaveCount(series);
  return api;
}

const caixa = async (l: Locator) => {
  await expect(l).toBeVisible();
  let b: Awaited<ReturnType<Locator['boundingBox']>> = null;
  await expect.poll(async () => (b = await l.boundingBox()) !== null).toBe(true);
  return b!;
};

test('capturas: a matriz da 0.5, escuro e claro em 1280, 1920 e 3440, sem vídeo, sem histórico e com o descanso contando', async ({ page }) => {
  test.skip(!PASTA, 'Só com E2E_CAPTURAS (pasta fora do repositório).');
  test.setTimeout(300_000);
  const pasta = PASTA!;
  const casos: ({ nome: string; largura: number } & Opcoes)[] = [
    { nome: '390', largura: 390, altura: 844 },
    { nome: '1024-menu-aberto', largura: 1024, altura: 768 },
    { nome: '1024-menu-minimizado', largura: 1024, altura: 768, menuMinimizado: true },
    { nome: '1280-escuro', largura: 1280, altura: 720 },
    { nome: '1280-claro', largura: 1280, altura: 720, tema: 'CLARO' },
    { nome: '1536', largura: 1536, altura: 864 },
    { nome: '1920-escuro', largura: 1920 },
    { nome: '1920-claro', largura: 1920, tema: 'CLARO' },
    { nome: '2560', largura: 2560, altura: 1440 },
    { nome: '3440-escuro', largura: 3440, altura: 1440 },
    { nome: '3440-claro', largura: 3440, altura: 1440, tema: 'CLARO' },
    { nome: '3440-sem-historico', largura: 3440, altura: 1440, exercicio: 'laye1', titulo: 'Exercício laye1', series: 3 },
  ];
  for (const c of casos) {
    await abrir(page, c.largura, c);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${pasta}/exercicio-${c.nome}.png` });
  }
  await abrir(page, 1920, { comVideo: false });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${pasta}/exercicio-1920-sem-video.png` });
  await abrir(page, 1920);
  await page.getByRole('button', { name: /^Descanso 1:30/ }).click();
  await page.getByRole('button', { name: /^Descanso do plano/ }).click();
  await expect(page.getByRole('button', { name: 'Pular descanso' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${pasta}/exercicio-1920-descanso-contando.png` });
});

/** A largura da coluna do exercício pela faixa da área e se a 3ª coluna (próximo e histórico) abre, por janela com o menu aberto. */
const CASOS = [
  { largura: 1280, apoio: 380, terceira: false },
  { largura: 1536, apoio: 380, terceira: false },
  { largura: 1920, apoio: 420, terceira: true },
  { largura: 2560, apoio: 420, terceira: true },
  { largura: 3440, apoio: 440, terceira: true },
];

for (const { largura, apoio: larguraDoApoio, terceira } of CASOS) {
  test(`${largura}: exercício à esquerda, séries numa coluna só${terceira ? ', próximo e histórico à direita' : ' até a borda'} e a barra na largura das séries`, async ({ page }) => {
    const { errosDaPagina, naoTratadas } = await abrir(page, largura);
    // O primeiro desenho é o empilhado (sem medida ainda): espera as colunas assentarem.
    await expect.poll(async () => Math.round((await caixa(apoio(page))).width)).toBe(larguraDoApoio);
    const lateral = await caixa(apoio(page));
    // O exercício: nome, Histórico e as seções Descanso e nota (com o Concluir treino ligado a seção ganha a Nota), Vídeo (embutido) e Como fazer (aberto), sem os botões que abriam folha.
    await expect(apoio(page).getByRole('heading', { level: 1, name: 'Remada curvada de teste' })).toBeVisible();
    // Com o histórico aberto na 3ª coluna, o botão que abria a folha sai.
    await expect(apoio(page).getByRole('button', { name: 'Histórico de Remada curvada de teste' })).toHaveCount(terceira ? 0 : 1);
    for (const secao of ['Descanso e nota', 'Vídeo', 'Como fazer']) await expect(apoio(page).getByRole('heading', { name: secao, exact: true })).toBeVisible();
    await expect(apoio(page).getByRole('button', { name: /^Descanso 1:30/ })).toBeVisible();
    await expect(apoio(page).getByRole('button', { name: 'Assistir aqui: Remada curvada de teste' })).toBeVisible();
    await expect(apoio(page).getByRole('button', { name: 'Abrir no YouTube: Remada curvada de teste' })).toBeVisible();
    await expect(apoio(page).getByText('Tronco firme e cotovelos junto ao corpo.')).toBeVisible();
    await expect(apoio(page).getByText('Foco em controle, não em carga.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Como fazer Remada curvada de teste' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Vídeo de Remada curvada de teste' })).toHaveCount(0);
    // As séries: uma coluna, na ordem, à direita do exercício.
    const series = await Promise.all((await cartoes(page).all()).map(caixa));
    expect(new Set(series.map((s) => Math.round(s.x))).size).toBe(1);
    for (let i = 1; i < series.length; i++) expect(series[i].y).toBeGreaterThan(series[i - 1].y);
    const coluna = await caixa(page.getByRole('heading', { name: /^Séries 0 de 6 feitas/ }));
    expect(coluna.x).toBeGreaterThanOrEqual(lateral.x + lateral.width + 31);
    const carga = await caixa(page.getByRole('textbox', { name: 'Carga de trabalho de hoje, em quilos', exact: true }));
    expect(carga.x).toBeGreaterThan(lateral.x + lateral.width);
    const cartao = await caixa(page.getByTestId('coluna-das-series'));
    // O topo da rota se alinha ao bloco: a borda direita dele é a do conteúdo (sem faixa vazia à direita).
    const progresso = await caixa(page.getByRole('progressbar', { name: /^Exercícios completos/ }));
    const direitaDoBloco = progresso.x + progresso.width;
    if (terceira) {
      // Séries até 880; o próximo (o cartão da lista do dia) e o histórico aberto ocupam o resto, até a borda.
      expect(cartao.width).toBeLessThanOrEqual(880 + 1);
      expect(cartao.width).toBeGreaterThanOrEqual(640 - 1);
      await expect.poll(async () => (await extras(page).count())).toBe(1);
      const terceiraColuna = await caixa(extras(page));
      expect(terceiraColuna.x).toBeGreaterThanOrEqual(cartao.x + cartao.width + 31);
      expect(Math.abs(terceiraColuna.x + terceiraColuna.width - direitaDoBloco)).toBeLessThanOrEqual(2);
      await expect(extras(page).getByRole('heading', { name: 'Próximo exercício', exact: true })).toBeVisible();
      const cartaoDoProximo = await caixa(extras(page).getByRole('link', { name: /^Abrir Exercício laye3/ }));
      // O cartão do próximo não quebra em várias linhas (o cartão inteiro baixo).
      expect(cartaoDoProximo.height).toBeLessThan(140);
      await expect(extras(page).getByRole('heading', { name: 'Histórico', exact: true })).toBeVisible();
      await expect(extras(page).getByText('12/10/2026', { exact: true })).toBeVisible();
      await expect(extras(page).getByRole('heading', { name: 'Carga por data', exact: true })).toHaveCount(terceiraColuna.width >= 752 ? 1 : 0);
    } else {
      await expect(extras(page)).toHaveCount(0);
      expect(Math.abs(cartao.x + cartao.width - direitaDoBloco)).toBeLessThanOrEqual(2);
    }
    // Barra fixa: Anterior à esquerda e Próximo à direita, na largura da coluna das séries (a folga cobre a barra de rolagem).
    const anterior = await caixa(page.getByRole('button', { name: /^Anterior: / }));
    const proximo = await caixa(page.getByRole('button', { name: /^Próximo: / }));
    const direitaDasSeries = cartao.x + cartao.width;
    await expect.poll(async () => Math.abs((await caixa(page.getByRole('button', { name: /^Anterior: / }))).x - cartao.x)).toBeLessThanOrEqual(1);
    expect(proximo.x).toBeGreaterThan(anterior.x + anterior.width);
    expect(Math.abs(proximo.x + proximo.width - direitaDasSeries)).toBeLessThanOrEqual(1);
    // O exercício começa na altura das séries (sem o deslocamento do topo grudado) e o topo da rota se alinha ao bloco.
    expect(Math.abs(lateral.y - cartao.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(progresso.x - lateral.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(anterior.y - proximo.y)).toBeLessThanOrEqual(2);
    // Um Anterior só (o do fim da coluna foi para a barra); a Lista do dia continua no fim da coluna.
    await expect(page.getByRole('button', { name: /^Anterior: / })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Lista do dia' })).toHaveCount(1);
    expect(await semRolagemDeLado(page)).toBe(true);
    expect(errosDaPagina).toEqual([]);
    expect(naoTratadas).toEqual([]);
  });
}

test('1920: com o descanso contando, o cronômetro fica na coluna das séries', async ({ page }) => {
  await abrir(page, 1920);
  await page.getByRole('button', { name: /^Descanso 1:30/ }).click();
  await page.getByRole('button', { name: /^Descanso do plano/ }).click();
  const pular = await caixa(page.getByRole('button', { name: 'Pular descanso' }));
  const menos = await caixa(page.getByRole('button', { name: 'Diminuir 15 segundos' }));
  const cartao = await caixa(page.getByTestId('coluna-das-series'));
  expect(Math.abs(menos.x - cartao.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(pular.x + pular.width - (cartao.x + cartao.width))).toBeLessThanOrEqual(1);
});

test('3440: exercício sem histórico (livre) leva só o próximo, na largura da coluna do exercício, e as séries ficam com o resto', async ({ page }) => {
  const { errosDaPagina, naoTratadas } = await abrir(page, 3440, { altura: 1440, exercicio: 'laye1', titulo: 'Exercício laye1', series: 3 });
  await expect.poll(async () => Math.round((await caixa(extras(page))).width)).toBe(440);
  await expect(extras(page).getByRole('link', { name: /^Abrir Remada curvada de teste/ })).toBeVisible();
  await expect(extras(page).getByRole('heading', { name: 'Histórico', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Histórico de / })).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
  expect(naoTratadas).toEqual([]);
});

test('1920: o último exercício, livre, não tem próximo nem histórico: duas colunas, as séries até a borda', async ({ page }) => {
  const { errosDaPagina, naoTratadas } = await abrir(page, 1920, { exercicio: 'laye3', titulo: 'Exercício laye3', series: 3 });
  await expect(apoio(page)).toBeVisible();
  await expect(extras(page)).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
  expect(naoTratadas).toEqual([]);
});

test('3440 × 1440: rolando até o fim das séries, o exercício e a 3ª coluna continuam à vista', async ({ page }) => {
  await abrir(page, 3440, { altura: 1440 });
  await expect(extras(page)).toBeVisible();
  const lista = page.getByRole('button', { name: 'Lista do dia' });
  const serie = await caixa(cartoes(page).first());
  await page.mouse.move(serie.x, serie.y);
  await page.mouse.wheel(0, 20_000);
  await expect(lista).toBeInViewport();
  await expect(extras(page).getByRole('heading', { name: 'Próximo exercício', exact: true })).toBeInViewport();
  await expect(apoio(page).getByRole('heading', { level: 1, name: 'Remada curvada de teste' })).toBeInViewport();
});

test('1280 × 720: o exercício fica fixo ao rolar pelas séries', async ({ page }) => {
  await abrir(page, 1280, { altura: 720 });
  // O primeiro desenho das colunas é o empilhado: espera o apoio assentar ao lado antes de medir.
  await expect.poll(async () => Math.round((await caixa(apoio(page))).width)).toBe(380);
  const quinta = cartoes(page).nth(4);
  await quinta.scrollIntoViewIfNeeded();
  await expect(quinta).toBeInViewport();
  await expect(apoio(page).getByRole('heading', { level: 1, name: 'Remada curvada de teste' })).toBeInViewport();
  await expect(apoio(page).getByRole('button', { name: /^Descanso 1:30/ })).toBeInViewport();
});

for (const [largura, altura] of [[1280, 720], [1366, 640]]) {
  test(`${largura} × ${altura}: no fim das séries o nome e o Descanso continuam à vista`, async ({ page }) => {
    await abrir(page, largura, { altura });
    // Rola até o fim de verdade (a roda sobre as séries), não só até o botão aparecer.
    const lista = page.getByRole('button', { name: 'Lista do dia' });
    // Antes da primeira medida as séries ocupam o lugar da coluna de apoio: a roda cairia nela e rolaria o nome para fora.
    await expect.poll(async () => Math.round((await caixa(apoio(page))).width)).toBe(380);
    const serie = await caixa(cartoes(page).first());
    await page.mouse.move(serie.x, serie.y);
    // A página ainda cresce enquanto os dados chegam: gira a roda de novo até o fim de verdade.
    await expect(async () => {
      await page.mouse.wheel(0, 20_000);
      await expect(lista).toBeInViewport({ ratio: 1, timeout: 1000 });
    }).toPass();
    await expect(apoio(page).getByRole('heading', { level: 1, name: 'Remada curvada de teste' })).toBeInViewport({ ratio: 1 });
    await expect(apoio(page).getByRole('button', { name: /^Descanso 1:30/ })).toBeInViewport({ ratio: 1 });
    // A coluna não passa da área que rola: o fim dela (o texto do Como fazer) se alcança rolando a própria coluna.
    const ultimo = apoio(page).getByText('Foco em controle, não em carga.');
    await ultimo.scrollIntoViewIfNeeded();
    await expect(ultimo).toBeInViewport({ ratio: 1 });
  });
}

for (const caso of [{ largura: 390, menu: '' }, { largura: 1024, menu: 'aberto' }, { largura: 1024, menu: 'minimizado' }]) {
  test(`${caso.largura}${caso.menu ? `, menu ${caso.menu}` : ''}: o desenho de sempre, sem coluna de apoio`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, caso.largura, { menuMinimizado: caso.menu === 'minimizado' });
    await expect(apoio(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Vídeo de Remada curvada de teste' })).toBeVisible();
    // O recado do treinador fica na tela (30/12), não atrás do Guia, que segue com o "Como fazer".
    await expect(page.getByText('Tronco firme e cotovelos junto ao corpo.')).toBeVisible();
    await page.getByRole('button', { name: 'Como fazer Remada curvada de teste' }).click();
    await expect(page.getByRole('dialog').getByText('Foco em controle, não em carga.')).toBeVisible();
    await expect(page.getByRole('dialog').getByText('Tronco firme e cotovelos junto ao corpo.')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const series = await Promise.all((await cartoes(page).all()).map(caixa));
    expect(new Set(series.map((s) => Math.round(s.x))).size).toBe(1);
    await expect(page.getByRole('button', { name: /^Anterior: / })).toHaveCount(1);
    expect(await semRolagemDeLado(page)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });
}

/**
 * Sanfona das séries (15/12; `aluno/LinhaDaSerie`, `LinhaFechadaDaSerie`): só a aberta (a primeira não feita ou a pendente
 * tocada) tem campos; as outras pendentes são uma linha fechada (`aria-expanded` falso) e a feita fecha numa linha com o
 * resumo, o lápis e o ✓. O bloco da carga de trabalho é outra sanfona, independente da série aberta.
 */
test.describe('sanfona das séries', () => {
  const campoDaCarga = (page: Page, n: number) => page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true });
  const campoDasReps = (page: Page, n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
  const ok = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });

  test('390: as pendentes fora de foco não têm campos e abrem ao toque, fechando a anterior', async ({ page }) => {
    await abrir(page, 390);
    // Só a série 1 (a primeira não feita) tem campos e ✓; as outras cinco são linhas fechadas.
    await expect(marcar(page)).toHaveCount(1);
    await expect(campoDaCarga(page, 1)).toBeVisible();
    for (const n of [2, 3, 4, 5, 6]) {
      await expect(campoDaCarga(page, n)).toHaveCount(0);
      await expect(linhaFechada(page, n)).toHaveAttribute('aria-expanded', 'false');
    }
    await expect(linhaFechada(page, 1)).toHaveCount(0);
    // O toque na 4 abre a 4 e fecha a 1, que vira linha fechada.
    await linhaFechada(page, 4).click();
    await expect(campoDaCarga(page, 4)).toBeVisible();
    await expect(campoDasReps(page, 4)).toBeVisible();
    await expect(ok(page, 4)).toBeVisible();
    await expect(campoDaCarga(page, 1)).toHaveCount(0);
    await expect(linhaFechada(page, 1)).toBeVisible();
    await expect(linhaFechada(page, 4)).toHaveCount(0);
    await expect(marcar(page)).toHaveCount(1);
  });

  test('390: marcar a aberta fora de ordem devolve a sanfona à primeira não feita', async ({ page }) => {
    await abrir(page, 390);
    await linhaFechada(page, 3).click();
    await campoDaCarga(page, 3).fill('60');
    await campoDasReps(page, 3).fill('8');
    await ok(page, 3).click();
    // A 3 fecha feita (resumo, lápis e ✓ marcado) e a aberta volta a ser a 1; a 2 continua fechada.
    await expect(ok(page, 3)).toBeChecked();
    await expect(page.getByRole('button', { name: 'Editar série 3', exact: true })).toBeVisible();
    await expect(campoDaCarga(page, 3)).toHaveCount(0);
    await expect(campoDaCarga(page, 1)).toBeVisible();
    await expect(linhaFechada(page, 2)).toBeVisible();
    await expect(linhaFechada(page, 1)).toHaveCount(0);
  });

  test('390: a série feita fecha numa linha com o resumo, Editar e o ✓; Editar abre com "Editando", Salvar e Cancelar', async ({ page }) => {
    await abrir(page, 390);
    const cartao = page.getByTestId('serie-meio-s1');
    await campoDaCarga(page, 1).fill('60');
    await campoDasReps(page, 1).fill('8');
    await ok(page, 1).click();
    await expect(cartao.getByLabel('Série 1 feita: 60 kg × 8', { exact: true })).toBeVisible();
    await expect(cartao.getByRole('button', { name: 'Editar série 1', exact: true })).toBeVisible();
    await expect(cartao.getByRole('checkbox', { name: /^Marcar série 1 como feita/ })).toBeChecked();
    await expect(campoDaCarga(page, 1)).toHaveCount(0);
    // Sem o selo "Feita" na linha fechada (o ✓ verde já diz) e a 2 virou a aberta.
    await expect(cartao.getByText('Feita', { exact: true })).toHaveCount(0);
    await expect(campoDaCarga(page, 2)).toBeVisible();
    // Editar: os campos voltam com o selo "Editando"; o ✓ vira "Salvar" e o rodapé traz o "Cancelar".
    await cartao.getByRole('button', { name: 'Editar série 1', exact: true }).click();
    await expect(cartao.getByText('Editando', { exact: true })).toBeVisible();
    await expect(campoDaCarga(page, 1)).toHaveValue('60');
    const salvar = cartao.getByRole('button', { name: 'Salvar série 1', exact: true });
    await expect(salvar).toHaveText('Salvar');
    await expect(page.getByTestId('rodape-da-serie-1').getByRole('button', { name: 'Cancelar edição da série 1', exact: true })).toBeVisible();
    await expect(cartao.getByRole('checkbox')).toHaveCount(0);
    await salvar.click();
    await expect(cartao.getByLabel('Série 1 feita: 60 kg × 8', { exact: true })).toBeVisible();
    await expect(cartao.getByText('Editando', { exact: true })).toHaveCount(0);
  });

  test('390: o bloco da carga de trabalho minimiza e reabre sem mexer na série aberta', async ({ page }) => {
    await abrir(page, 390);
    // Sem registro anterior o bloco nasce aberto, mas já pode minimizar.
    const cargaDeHoje = page.getByRole('textbox', { name: 'Carga de trabalho de hoje, em quilos', exact: true });
    await expect(cargaDeHoje).toBeVisible();
    await page.getByRole('button', { name: 'Minimizar a carga de trabalho de hoje', exact: true }).click();
    const minimizado = page.getByRole('button', { name: /^Carga de trabalho de hoje, .*expandir para alterar$/ });
    await expect(minimizado).toHaveAttribute('aria-expanded', 'false');
    await expect(minimizado).toHaveAccessibleName(/sem registro anterior/);
    await expect(cargaDeHoje).toHaveCount(0);
    // Abrir outra série não reabre o bloco.
    await linhaFechada(page, 2).click();
    await expect(campoDaCarga(page, 2)).toBeVisible();
    await expect(minimizado).toBeVisible();
    await expect(cargaDeHoje).toHaveCount(0);
    // Reabrir o bloco não fecha a série 2.
    await minimizado.click();
    await expect(cargaDeHoje).toBeVisible();
    await expect(page.getByRole('button', { name: 'Minimizar a carga de trabalho de hoje', exact: true })).toHaveAttribute('aria-expanded', 'true');
    await expect(campoDaCarga(page, 2)).toBeVisible();
    await expect(linhaFechada(page, 1)).toBeVisible();
  });
});


const NOMES_LONGOS = [
  'Remada baixa sentada',
  'Remada baixa sentada com pegada neutra e apoio no peito'.slice(0, 50),
  'Remada baixa sentada com pegada neutra e apoio no peito na máquina articulada unilateral com pausa'.slice(0, 90),
];

for (const largura of [360, 390, 430]) {
  for (const nome of NOMES_LONGOS) {
    test(`exibe o título integral (${nome.length} caracteres) e ação de troca em ${largura}px`, async ({ page }) => {
      await abrir(page, largura, { comVideo: false, titulo: nome, altura: 844 });
      const titulo = page.getByRole('heading', { name: nome, exact: true });
      await expect(titulo).toHaveText(nome);
      // O título é remontado quando os dados chegam: medir o nó que acabou de sair dá `NaN`; mede de novo.
      await expect(async () => {
        const forma = await titulo.evaluate((elemento) => {
          const css = getComputedStyle(elemento);
          return { linhas: Math.round(elemento.getBoundingClientRect().height / Number.parseFloat(css.lineHeight)),
            corte: css.textOverflow, sobra: elemento.scrollWidth - elemento.clientWidth };
        });
        expect(forma.linhas).toBeLessThanOrEqual(4);
        expect(forma.corte).not.toBe('ellipsis');
        expect(forma.sobra).toBeLessThanOrEqual(1);
      }).toPass();
      expect(await semRolagemDeLado(page)).toBe(true);
      const trocar = page.getByRole('button', { name: 'Trocar exercício', exact: true });
      const alvo = await caixa(trocar);
      expect(alvo.width).toBeGreaterThanOrEqual(44);
      expect(alvo.height).toBeGreaterThanOrEqual(44);
      await trocar.click();
      await expect(page.getByRole('dialog', { name: 'Trocar só hoje' })).toBeVisible();
    });
  }
}

/**
 * O vídeo no celular (30/12): o botão "Vídeo" abre por cima do treino, sem sair do app. O player do YouTube só monta em
 * "Assistir aqui"; fechar (também pelo teclado) volta ao mesmo ponto, com o digitado, e o descanso seguiu contando.
 */
test('390: o vídeo abre no treino e fechar volta ao mesmo ponto, com o digitado e o descanso contando', async ({ page, context }) => {
  await context.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>player de teste</p>' }));
  const { errosDaPagina } = await abrir(page, 390, { altura: 640 });
  const carga = page.getByRole('textbox', { name: 'Carga da série 1, em quilos', exact: true });
  await carga.fill('57,5');
  await page.getByRole('button', { name: /^Descanso 1:30/ }).click();
  await page.getByRole('dialog', { name: 'Iniciar descanso' }).getByRole('button', { name: 'Descanso do plano: 1 min 30 s' }).click();
  await expect(page.getByLabel('90 segundos restantes', { exact: true })).toBeVisible();

  // Um ponto rolado em que o botão continua à vista (abaixo do topo fixo): o clique não rola por conta própria.
  const botao = page.getByRole('button', { name: 'Vídeo de Remada curvada de teste' });
  const rolagem = (para?: number) => botao.evaluate((el, alvo) => {
    let n = el.parentElement!;
    while (n.parentElement && !(n.scrollHeight > n.clientHeight && /auto|scroll/.test(getComputedStyle(n).overflowY))) n = n.parentElement;
    if (alvo != null) n.scrollTop = alvo;
    return n.scrollTop;
  }, para);
  await rolagem(60);
  await caixaParada(botao);
  const antes = await rolagem();
  expect(antes).toBe(60);

  const folha = page.getByRole('dialog', { name: 'Vídeo, Remada curvada de teste' });
  await botao.click();
  await expect(folha).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Abrir no YouTube: Remada curvada de teste' })).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
  if (PASTA) await page.screenshot({ path: `${PASTA}/video-no-treino-390-capa.png` });
  await page.clock.setFixedTime(new Date('2026-10-19T12:00:30-03:00'));
  await folha.getByRole('button', { name: 'Assistir aqui: Remada curvada de teste' }).click();
  await expect(page.locator('iframe')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  if (PASTA) await page.screenshot({ path: `${PASTA}/video-no-treino-390.png` });
  // O foco está no player: Shift+Tab volta ao X e Enter fecha.
  await page.keyboard.press('Shift+Tab');
  await expect(folha.getByRole('button', { name: 'Fechar', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(folha).toHaveCount(0);
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect(botao).toBeFocused();
  await caixaParada(botao);
  expect(await rolagem()).toBe(antes);
  await expect(carga).toHaveValue('57,5');
  await expect(page.getByLabel('60 segundos restantes', { exact: true })).toBeVisible();

  // O voltar do navegador, com o player montado, fecha só o vídeo.
  await botao.click();
  await folha.getByRole('button', { name: 'Assistir aqui: Remada curvada de teste' }).click();
  await expect(page.locator('iframe')).toHaveCount(1);
  await page.goBack();
  await expect(folha).toHaveCount(0);
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect(carga).toHaveValue('57,5');
  await caixaParada(botao);
  expect(await rolagem()).toBe(antes);

  // Sem rede: só o aviso, o treino segue.
  await context.setOffline(true);
  await botao.click();
  await expect(page.getByText('O vídeo precisa de internet.')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await context.setOffline(false);
  await botao.click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await semRolagemDeLado(page)).toBe(true);
  expect(errosDaPagina).toEqual([]);
});
