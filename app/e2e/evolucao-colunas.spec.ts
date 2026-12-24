import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type Page, type Route } from '@playwright/test';

import type { AvaliacaoFisica } from '../src/api/avaliacaoFisicaTipos';
import type { AlunoDetalhe, DiaDeTreino, FotoDaLinha, RegistroPeso } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { ALUNO, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Ficha do aluno › Evolução em duas colunas equilibradas (28/11, pedido do Gustavo; desde 15/12 a alvenaria pela altura
 * medida, `aluno/inicio/ColunasMedidas`, texto B de `docs/planos/ficha-do-aluno-abcd-14-12.md`): Peso abre a esquerda,
 * Avaliação física a direita, Progresso por exercício e Fotos onde as colunas terminam mais perto. Em 1920 (uma coluna) a ordem é
 * Peso, Avaliação, Progresso, Fotos. A ordem no DOM (e no Tab) é essa ordem lógica também em duas colunas (posição
 * absoluta), e expandir, trocar Lista/Gráfico ou mostrar mais linhas não muda a distribuição nem remonta os
 * cartões (cada lista é buscada uma vez). Três alunos fictícios: sem fotos, sem avaliação e com muitas avaliações.
 * Capturas só com `E2E_CAPTURAS=<pasta>` (fora do git).
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ID = 'a0000000-0000-4000-8000-0000000000e7';
const PERMISSOES = [...PERMISSOES_TREINADOR, 'REGISTRO_LER', 'ATUALIZACAO_LER'];
const TITULOS = ['Peso', 'Avaliação física', 'Progresso por exercício', 'Fotos'] as const;
type Titulo = (typeof TITULOS)[number];

const FICHA: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: 30, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false, usoDeImagemAutorizadoEm: '2026-09-01T12:00:00Z',
};

const PESOS: RegistroPeso[] = ['2026-09-05', '2026-09-20', '2026-10-05', '2026-10-17'].map((data, i) => ({
  id: `p${i}`, data, pesoKg: 84 - i * 0.6, variacao: i ? -0.6 : null, observacao: null,
}));

const medidas = (k: number) => ({
  bracoDireito: 36 + k * 0.1, bracoEsquerdo: 35.5 + k * 0.1, peitoral: 102 - k * 0.2, cintura: 88 - k * 0.2, abdomen: 90 - k * 0.2, quadril: 101 - k * 0.1,
  coxaDireita: 58, coxaEsquerda: 57.5, panturrilhaDireita: 38, panturrilhaEsquerda: 37.5,
});
const avaliacao = (k: number): AvaliacaoFisica => {
  const data = new Date(Date.UTC(2026, 9, 15 - k * 7)).toISOString().slice(0, 10);
  return { id: `av${k}`, data, medidas: medidas(k), observacao: null, pesoKg: null, versao: 1, criadoEm: `${data}T12:00:00Z`, alteradoEm: `${data}T12:00:00Z` };
};
const DUAS_AVALIACOES = [avaliacao(0), avaliacao(4)];
const MUITAS_AVALIACOES = Array.from({ length: 30 }, (_, k) => avaliacao(k));

const serie = (n: number, carga: number, reps: number) => ({
  id: `s${n}`, serieUid: `su${n}`, tipo: 'WS', trabalho: true, carga, unidade: 'kg', repeticoes: reps, concluida: true, observacao: null,
});
const DIAS: DiaDeTreino[] = ['2026-09-29', '2026-10-06', '2026-10-13'].map((data, i) => ({
  data,
  sessoes: [{
    sessaoUid: 'sessao-a', sessao: 'Treino A', planoVersaoId: 'v1',
    exercicios: [
      { exercicioUid: 'e1', exercicioId: 'ex1', nome: 'Supino reto', grupoMuscular: 'Peito', series: [serie(1, 60 + i, 10)] },
      { exercicioUid: 'e2', exercicioId: 'ex2', nome: 'Agachamento livre', grupoMuscular: 'Pernas', series: [serie(2, 80 + i, 8)] },
    ],
  }],
}));

const FOTOS: FotoDaLinha[] = [
  { fotoId: 'f1', origem: 'ANAMNESE', origemId: 'n1', data: '2026-09-01', perguntaId: 'frente', posicao: 'Frente', ordem: 0, pesoKg: 84 },
  { fotoId: 'f2', origem: 'ATUALIZACAO', origemId: 'u1', data: '2026-10-01', perguntaId: 'frente', posicao: 'Frente', ordem: 0, pesoKg: 82.8 },
  { fotoId: 'f3', origem: 'ATUALIZACAO', origemId: 'u1', data: '2026-10-01', perguntaId: 'lado', posicao: 'Lado', ordem: 1, pesoKg: 82.8 },
];

/** JPEG mínimo de 1×1 (sem imagem de pessoa), o mesmo de `comparacao-de-fotos.spec.ts`. */
const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGf/9k=',
  'base64',
);
const jpeg = (_pedido: unknown, route: Route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: JPEG });

const CASOS = [
  { nome: 'sem-fotos', avaliacoes: DUAS_AVALIACOES, fotos: [] as FotoDaLinha[] },
  { nome: 'sem-avaliacao', avaliacoes: [] as AvaliacaoFisica[], fotos: FOTOS },
  { nome: 'muitas-avaliacoes', avaliacoes: MUITAS_AVALIACOES, fotos: FOTOS },
] as const;
type Caso = (typeof CASOS)[number];

async function abrir(page: Page, largura: number, caso: Caso, tema = 'ESCURO') {
  // Alta o bastante para a aba inteira caber na captura (a rolagem é interna à `Tela`).
  await page.setViewportSize({ width: largura, height: 2600 });
  await fixarHoje(page);
  await page.addInitScript(([id, prefs]) => {
    try {
      localStorage.removeItem('menu-lateral-recolhido');
      localStorage.setItem(`treinos:${id}:preferencias`, prefs);
    } catch { /* quadro sem armazenamento */ }
  }, [TREINADOR.id, JSON.stringify({ tema, larguraConteudo: 'AUTOMATICA', graficos: true })] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /consultoria': { corpo: { marca: null, versao: 1, diasAtualizacaoPadrao: 30 } },
    'GET /responsaveis': { corpo: [] },
    'GET /questionarios/opcoes': { corpo: [] },
    [`GET /alunos/${ID}`]: { corpo: FICHA },
    [`GET /alunos/${ID}/pesos`]: { corpo: PESOS },
    [`GET /alunos/${ID}/avaliacoes-fisicas`]: { corpo: caso.avaliacoes },
    [`GET /alunos/${ID}/execucoes`]: { corpo: DIAS },
    [`GET /alunos/${ID}/progresso`]: { corpo: [{ data: '2026-09-29', maiorCargaTrabalho: 60, repeticoes: 10 }, { data: '2026-10-13', maiorCargaTrabalho: 62, repeticoes: 10 }] },
    [`GET /alunos/${ID}/fotos`]: { corpo: caso.fotos },
    'GET /atualizacoes/{id}/fotos/{fotoId}': jpeg,
    'GET /anamneses/{id}/fotos/{fotoId}': jpeg,
  });
  await page.goto(`/treinador/alunos/${ID}?aba=evolucao`);
  await expect(page.getByRole('tab', { name: 'Evolução', exact: true })).toBeVisible();
  return api;
}

interface CaixaDoCartao { titulo: Titulo; x: number; y: number; fim: number }

const ehTitulo = (t: string): t is Titulo => (TITULOS as readonly string[]).includes(t);

/** Os quatro cartões da aba na ordem do DOM, com a caixa de cada um (o título é o primeiro `heading` do cartão). */
async function cartoesNoDom(page: Page): Promise<CaixaDoCartao[]> {
  const lidos = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-testid="cartao"]')].map((el) => {
    const r = el.getBoundingClientRect();
    return { titulo: el.querySelector('[role="heading"]')?.textContent?.trim() ?? '', x: Math.round(r.left), y: Math.round(r.top), fim: Math.round(r.bottom) };
  }));
  return lidos.flatMap(({ titulo, ...caixa }) => (ehTitulo(titulo) ? [{ titulo, ...caixa }] : []));
}

/** Espera os quatro cartões montados e parados (Progresso e Fotos montam depois de os de cima assentarem). */
async function assentados(page: Page): Promise<CaixaDoCartao[]> {
  let antes = '';
  let atual: CaixaDoCartao[] = [];
  await expect.poll(async () => {
    atual = await cartoesNoDom(page);
    const agora = JSON.stringify(atual);
    const parou = atual.length === TITULOS.length && agora === antes;
    antes = agora;
    return parou;
  }, { timeout: 15_000, intervals: [400] }).toBe(true);
  return atual;
}

const doCartao = (lista: readonly CaixaDoCartao[], titulo: Titulo): CaixaDoCartao => {
  const c = lista.find((k) => k.titulo === titulo);
  if (!c) throw new Error(`sem o cartão ${titulo}`);
  return c;
};

/** Ordem visual: por coluna (x), de cima a baixo (y). */
const ordemVisual = (lista: readonly CaixaDoCartao[]): string[] =>
  [...lista].sort((a, b) => (Math.abs(a.x - b.x) > 2 ? a.x - b.x : a.y - b.y)).map((c) => c.titulo);

/** Lado de cada cartão: `esquerda` na coluna do Peso, `direita` na outra. */
const lados = (lista: readonly CaixaDoCartao[]) => {
  const esquerda = doCartao(lista, 'Peso').x;
  return Object.fromEntries(lista.map((c) => [c.titulo, Math.abs(c.x - esquerda) <= 2 ? 'esquerda' : 'direita']));
};

async function capturar(page: Page, nome: string) {
  const base = process.env.E2E_CAPTURAS;
  if (!base) return;
  fs.mkdirSync(base, { recursive: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(base, `${nome}.png`) });
}

const buscas = (pedidos: { metodo: string; caminho: string }[], caminho: string) =>
  pedidos.filter((p) => p.metodo === 'GET' && p.caminho === caminho).length;

for (const caso of CASOS) {
  test(`1920 px, ${caso.nome}: uma coluna, Peso, Avaliação, Progresso e Fotos`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, 1920, caso);
    const cartoes = await assentados(page);
    expect(cartoes.map((c) => c.titulo)).toEqual([...TITULOS]);
    expect(new Set(cartoes.map((c) => c.x)).size).toBe(1);
    expect(ordemVisual(cartoes)).toEqual([...TITULOS]);
    await capturar(page, `evolucao-${caso.nome}-1920`);
    expect(errosDaPagina).toEqual([]);
  });

  for (const largura of [2560, 3440]) {
    test(`${largura} px, ${caso.nome}: duas colunas equilibradas, congeladas e na ordem do DOM`, async ({ page }) => {
      const { errosDaPagina, pedidos } = await abrir(page, largura, caso);
      const cartoes = await assentados(page);
      const peso = doCartao(cartoes, 'Peso');
      const avaliacaoFisica = doCartao(cartoes, 'Avaliação física');
      const progresso = doCartao(cartoes, 'Progresso por exercício');
      const fotos = doCartao(cartoes, 'Fotos');
      // Peso abre a esquerda e a Avaliação a direita, no mesmo topo.
      expect(avaliacaoFisica.x).toBeGreaterThan(peso.x);
      expect(Math.abs(avaliacaoFisica.y - peso.y)).toBeLessThanOrEqual(1);
      // Progresso e Fotos não seguem mais "cada um para a coluna mais baixa na hora" (regra de 28/11): desde 15/12 vale a
      // distribuição em que as duas colunas terminam mais perto (`dominio/colunasMedidas`, com o teste dela; o vão padrão e
      // o cartão sozinho que estica ficam no `ficha-alvenaria.spec.ts`).
      const lado = lados(cartoes);
      // Progresso e Fotos ficam abaixo do cartão que abre a coluna deles (nunca por cima).
      for (const c of [progresso, fotos]) expect(c.y).toBeGreaterThan((lado[c.titulo] === 'esquerda' ? peso : avaliacaoFisica).fim);
      // DOM (e o Tab) = a ordem lógica dos blocos (Peso, Avaliação, Progresso, Fotos), não a das colunas: desde 15/12 a aba é
      // a alvenaria `ColunasMedidas` (posição absoluta; `docs/planos/ficha-do-aluno-abcd-14-12.md`, texto B).
      expect(cartoes.map((c) => c.titulo)).toEqual([...TITULOS]);
      await capturar(page, `evolucao-${caso.nome}-${largura}`);

      // Cada lista foi buscada uma vez ao abrir (as execuções também pelo resumo de frequência da ficha, com outro período).
      expect(buscas(pedidos, `/alunos/${ID}/avaliacoes-fisicas`)).toBe(1);
      expect(buscas(pedidos, `/alunos/${ID}/fotos`)).toBe(1);
      const execucoesAntes = buscas(pedidos, `/alunos/${ID}/execucoes`);
      // Expandir o Progresso, e (com muitas) mostrar todas as avaliações: nada muda de coluna.
      const antes = lados(cartoes);
      await page.getByRole('button', { name: /^Progresso por exercício, recolhido/ }).click();
      await expect(page.getByRole('button', { name: /^Progresso por exercício, expandido/ })).toBeVisible();
      const cartaoDoPeso = page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Peso', exact: true }) }).first();
      // O Peso é largo aqui: lista e gráfico juntos, sem aba para trocar (23/12).
      await expect(cartaoDoPeso.getByRole('img', { name: /^Gráfico de peso/ })).toBeVisible();
      await expect(cartaoDoPeso.getByRole('tab', { name: 'Gráfico', exact: true })).toHaveCount(0);
      if (caso.nome === 'muitas-avaliacoes') await page.getByRole('button', { name: `Mostrar todas (${MUITAS_AVALIACOES.length})` }).click();
      const depois = await assentados(page);
      expect(lados(depois)).toEqual(antes);
      expect(depois.map((c) => c.titulo)).toEqual(cartoes.map((c) => c.titulo));
      // Nenhum cartão remontou: nenhuma lista foi buscada de novo.
      expect(buscas(pedidos, `/alunos/${ID}/avaliacoes-fisicas`)).toBe(1);
      expect(buscas(pedidos, `/alunos/${ID}/fotos`)).toBe(1);
      expect(buscas(pedidos, `/alunos/${ID}/execucoes`)).toBe(execucoesAntes);
      await capturar(page, `evolucao-${caso.nome}-${largura}-expandido`);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('2560 px, tema claro, sem avaliação: captura', async ({ page }) => {
  test.skip(!process.env.E2E_CAPTURAS, 'só com E2E_CAPTURAS');
  await abrir(page, 2560, CASOS[1], 'CLARO');
  await assentados(page);
  await capturar(page, 'evolucao-sem-avaliacao-2560-claro');
});

async function larguraDoPeso(page: Page): Promise<number> {
  await assentados(page);
  const caixa = await page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Peso', exact: true }) }).first().boundingBox();
  if (!caixa) throw new Error('sem o cartão Peso');
  return caixa.width;
}

test('2560 px: mudar a largura (ainda em duas colunas) redistribui sem perder cartão', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 2560, CASOS[2]);
  const larguraAntes = await larguraDoPeso(page);
  await page.setViewportSize({ width: 3440, height: 2600 });
  const cartoes = await assentados(page);
  // A coluna ficou mais larga de fato (senão o teste não provaria a redistribuição).
  expect(await larguraDoPeso(page)).toBeGreaterThan(larguraAntes + 100);
  expect(cartoes.map((c) => c.titulo).sort()).toEqual([...TITULOS].sort());
  expect(cartoes.map((c) => c.titulo)).toEqual([...TITULOS]);
  expect(lados(cartoes)['Avaliação física']).toBe('direita');
  expect(errosDaPagina).toEqual([]);
});
