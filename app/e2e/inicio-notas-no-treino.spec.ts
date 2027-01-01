import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { AvisoDeNotaNoTreino, AvisosDeNotaNoTreino } from '../src/api/avisosDeNota';
import type { DiaDeTreino, NotasDoExercicioParaTreinadorResponse, PainelTreinador, SessoesConcluidasResponse } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type Resposta } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Bloco "Notas para ver" do Início do treinador (D7 e D15, regra `NOTA_NO_TREINO`; `treinador/painel/CartaoNotasNoTreino`):
 * entra no fim da grade, uma linha por nota sem "Visto" (aluno, exercício, dia e o trecho que a API manda), o rodapé
 * "Ver todas as notas (N)" quando sobra nota (3 alunos numa coluna, 4 em duas, 6 em três; até 2 notas por aluno), e a linha abre o "Ver treino" do dia; fechar recarrega e a nota vista sai. Treino não salvo dá aviso;
 * erro mostra "Atualizar"; sem `ALUNO_SENSIVEL_LER` ou com as regras desligadas o bloco nem existe e nada é consultado.
 * Dados fictícios; relógio em segunda, 19/10/2026. `E2E_CAPTURAS` grava as capturas com o prefixo `inicio-notas-`.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ANA_ID = 'a0000000-0000-4000-8000-000000000002';
const SESSAO_ID = 'c0000000-0000-4000-8000-000000000010';
const TRECHO = 'Pegada mais fechada hoje; o ombro reclamou na última série.';

const aviso = (id: string, alunoNome: string, data: string, extra: Partial<AvisoDeNotaNoTreino> = {}): AvisoDeNotaNoTreino => ({
  id, alunoId: alunoNome === 'Ana Fictícia' ? ANA_ID : `a0000000-0000-4000-8000-0000000001${id.padStart(2, '0').slice(-2)}`, alunoNome,
  exercicioNome: 'Supino reto', exercicioUid: 'e1', sessaoUid: 'sa', data, criadoEm: `${data}T20:${id.padStart(2, '0').slice(-2)}:00Z`, vistoEm: null,
  trecho: 'Senti o joelho na descida.', dor: false, vistoPorNome: null, ...extra,
});

/** 6 para ver (mais que os alunos de uma ou duas colunas) e 1 já vista. */
const AVISOS: AvisoDeNotaNoTreino[] = [
  aviso('1', 'Ana Fictícia', '2026-10-18', { trecho: TRECHO }),
  aviso('2', 'Bruno Fictício', '2026-10-17', { exercicioNome: 'Remada curva' }),
  aviso('3', 'Carla Fictícia', '2026-10-16'),
  aviso('4', 'Davi Fictício', '2026-10-15'),
  aviso('5', 'Elisa Fictícia', '2026-10-14'),
  aviso('6', 'Fábio Fictício', '2026-10-13', { exercicioNome: null }),
  aviso('7', 'Gabi Fictícia', '2026-10-12', { vistoEm: '2026-10-12T22:00:00Z' }),
];

/** A resposta da API: o total exato é o das não vistas, a menos que o teste diga outro (lista cortada em 50). */
const resposta = (avisos: AvisoDeNotaNoTreino[], totalParaVer = avisos.filter((a) => !a.vistoEm).length): AvisosDeNotaNoTreino => ({ avisos, totalParaVer });

const PAINEL: PainelTreinador = {
  atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 7,
  alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [],
  pastasARenovar: 0, pastasParaRenovar: [], alunosSemPastaComPeriodo: 0, alunosSemRegistroTotal: 0, alunosSemAcesso: 0, alunosInativos: 0,
  sessoesConcluidas7Dias: 6,
};

const SESSOES: SessoesConcluidasResponse = {
  totalConcluidos: 4,
  sessoes: [{
    id: SESSAO_ID, planoVersaoId: 'v1', sessaoUid: 'sa', sessaoNome: 'Treino A', data: '2026-10-18', concluida: true, resultado: 'COMPLETA',
    duracaoSegundos: 3000, comentario: null, nome: 'Peito pesado', inicioEm: '2026-10-18T10:00:00Z', esforco: 7, comNota: true, midias: 0, vistoEm: null,
  }],
};
const DIAS: DiaDeTreino[] = [{
  data: '2026-10-18',
  sessoes: [{ sessaoUid: 'sa', sessao: 'Treino A', planoVersaoId: 'v1', exercicios: [{ exercicioUid: 'e1', exercicioId: 'ex1', nome: 'Supino reto', grupoMuscular: 'Peito',
    series: [{ id: 's1', serieUid: 'su1', tipo: 'WS', trabalho: true, carga: 60, unidade: 'kg', repeticoes: 10, concluida: true, observacao: null }] }] }],
}];
const NOTAS: NotasDoExercicioParaTreinadorResponse = {
  notas: [{ id: 'n1', sessaoUid: 'sa', exercicioUid: 'e1', exercicioId: 'ex1', exercicioNome: 'Supino reto', data: '2026-10-18', texto: TRECHO }],
  regraNotaNoTreino: true,
};

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  mkdirSync(pasta, { recursive: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(pasta, `inicio-notas-${nome}.png`), fullPage: true });
}

async function preparar(page: Page, o: { largura?: number; tema?: 'CLARO' | 'ESCURO' | 'AREIA'; regras?: boolean; sensivel?: boolean; avisos?: Resposta; sessoes?: Resposta; rotas?: Record<string, Resposta> } = {}) {
  const largura = o.largura ?? 1280;
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 });
  await fixarHoje(page);
  if (o.tema) await page.addInitScript(([id, tema]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema })), [TREINADOR.id, o.tema] as const);
  const buscas: string[] = [];
  const permissoes = [...PERMISSOES_TREINADOR.filter((p) => (o.sensivel ?? true) || p !== 'ALUNO_SENSIVEL_LER'), 'REGISTRO_LER', 'REGISTRO_REAGIR'];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes, retornoHabilitado: true, regrasAtencaoHabilitada: o.regras ?? true })),
    'GET /painel': { corpo: PAINEL },
    'GET /inscricoes/contagens': { corpo: { porSituacao: { NOVA: 0, EM_CONTATO: 0, EM_NEGOCIACAO: 0 }, abertas: 0, todas: 0, retornosAtrasados: 0, retornosHoje: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alunos/aniversariantes': { corpo: [] },
    'GET /recordes/semana': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
    'GET /trocas-de-exercicio/pendentes': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, trocas: [] } },
    'GET /notas-de-exercicio/avisos': (p, route) => {
      buscas.push(p.busca.toString());
      const r = o.avisos ?? { corpo: resposta(AVISOS) };
      return typeof r === 'function' ? r(p, route) : json(route, r.corpo, r.status ?? 200);
    },
    [`GET /alunos/${ANA_ID}/sessoes-concluidas`]: o.sessoes ?? { corpo: SESSOES },
    [`GET /alunos/${ANA_ID}/execucoes`]: { corpo: DIAS },
    [`GET /alunos/${ANA_ID}/notas-de-exercicio`]: { corpo: NOTAS },
    [`GET /alunos/${ANA_ID}/trocas-de-exercicio`]: { corpo: { de: '2026-10-13', ate: '2026-10-19', trocas: [] } },
    [`PUT /alunos/${ANA_ID}/sessoes-concluidas/${SESSAO_ID}/notas/visto`]: { status: 204 },
    ...o.rotas,
  });
  return { ...api, buscas };
}

const titulo = (page: Page) => page.getByRole('heading', { name: 'Notas para ver', level: 2 });
const linhaDaAna = (page: Page) => page.getByRole('button', { name: `Ana Fictícia, Supino reto, ontem: ${TRECHO}. Ver treino` });
const semRolagemHorizontal = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO', 'AREIA'] as const) {
    const sufixo = `${largura}-${tema.toLowerCase()}`;
    // Uma coluna no celular (3 alunos), duas em 1280 (4).
    const noBloco = largura === 390 ? 3 : 4;
    test(`com notas: bloco no fim da grade, ${noBloco} alunos com trecho, "Ver todas as notas (6)", abre o treino e a nota vista sai (${sufixo})`, async ({ page }) => {
      let vista = false;
      const api = await preparar(page, {
        largura, tema,
        avisos: (_p, route) => json(route, resposta(AVISOS.map((a) => (a.id === '1' && vista ? { ...a, vistoEm: '2026-10-19T12:00:00Z' } : a)))),
      });
      await page.goto('/treinador');
      await expect(titulo(page)).toBeVisible();
      // Antes só do Treinando agora (bloco novo entra no fim da ordem de fábrica), com os 14 dias e o filtro do membro (Meus); sem o ícone de abrir tela.
      // Espera: logo depois da medida os blocos ainda podem trocar de coluna (a ordem do DOM acompanha).
      await expect(page.getByRole('heading', { level: 2 }).nth(-2)).toHaveText('Notas para ver');
      await expect(page.getByRole('heading', { level: 2 }).last()).toHaveText('Treinando agora');
      await expect(page.getByText('Últimos 14 dias · Só os meus alunos', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Abrir Notas para ver' })).toHaveCount(0);
      expect(api.buscas).toEqual(['meus=true']);

      await expect(linhaDaAna(page)).toBeVisible();
      await expect(page.getByText(`“${TRECHO}”`, { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: /Ver treino$/ })).toHaveCount(noBloco);
      await expect(page.getByText('Gabi Fictícia')).toHaveCount(0);
      const verTodas = page.getByRole('button', { name: 'Ver todas as notas (6)', exact: true });
      await expect(verTodas).toHaveText('Ver todas as notas (6)');
      // Alvo de toque mínimo de 44 px.
      expect((await caixaParada(linhaDaAna(page)))!.height).toBeGreaterThanOrEqual(44);
      await semRolagemHorizontal(page);
      await titulo(page).scrollIntoViewIfNeeded();
      await capturar(page, sufixo);

      await verTodas.click();
      const lista = page.getByRole('dialog', { name: 'Notas para ver' });
      await expect(lista.getByText('6 notas · últimos 14 dias', { exact: true })).toBeVisible();
      await expect(lista.getByRole('button', { name: /Ver treino$/ })).toHaveCount(6);
      await expect(lista.getByRole('button', { name: 'Fábio Fictício, Exercício fora do plano, há 6 dias: Senti o joelho na descida.. Ver treino' })).toBeVisible();
      await capturar(page, `${sufixo}-todas`);

      // Da lista, a linha fecha a lista e abre o treino.
      await lista.getByRole('button', { name: `Ana Fictícia, Supino reto, ontem: ${TRECHO}. Ver treino` }).click();
      const treino = page.getByRole('dialog', { name: 'Peito pesado' });
      await expect(treino.getByText(TRECHO)).toBeVisible();
      await expect(page.getByRole('dialog', { name: 'Notas para ver' })).toHaveCount(0);
      await expect.poll(() => api.pedidos.some((p) => p.metodo === 'PUT' && p.caminho.endsWith('/notas/visto'))).toBe(true);
      vista = true;
      await capturar(page, `${sufixo}-ver-treino`);
      await treino.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(treino).toHaveCount(0);
      // Ao fechar, o bloco recarrega, a nota vista sai, a do aluno seguinte entra e a contagem cai.
      await expect(linhaDaAna(page)).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Ver treino$/ })).toHaveCount(noBloco);
      await expect(page.getByRole('button', { name: /^Ver todas/ })).toHaveText('Ver todas as notas (5)');
      expect(api.buscas.length).toBe(2);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

test('vazio: todas vistas, o bloco diz que não há nota para ver', async ({ page }) => {
  const api = await preparar(page, { largura: 390, avisos: { corpo: resposta([AVISOS[6]]) } });
  await page.goto('/treinador');
  await expect(titulo(page)).toBeVisible();
  await expect(page.getByText('Nenhuma nota para ver nos últimos 14 dias.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Ver treino$/ })).toHaveCount(0);
  await titulo(page).scrollIntoViewIfNeeded();
  await capturar(page, 'vazio-390-claro');
  expect(api.errosDaPagina).toEqual([]);
});

for (const largura of [390, 1280]) {
  test(`erro da rota: "Não carregou." com "Atualizar", que busca outra vez (${largura}px)`, async ({ page }) => {
    let vezes = 0;
    const api = await preparar(page, {
      largura,
      avisos: (_p, route) => (++vezes === 1 ? json(route, erroApi(500, 'Erro interno.', 'ERRO_INTERNO').corpo, 500) : json(route, resposta(AVISOS))),
    });
    await page.goto('/treinador');
    await expect(titulo(page)).toBeVisible();
    const atualizar = page.getByRole('button', { name: 'Atualizar Notas para ver' });
    await expect(page.getByText('Não carregou.', { exact: true })).toBeVisible();
    await titulo(page).scrollIntoViewIfNeeded();
    await capturar(page, `erro-${largura}-claro`);
    // O "Atualizar" do alerta (o ícone da faixa tem o mesmo nome).
    await atualizar.last().click();
    await expect(linhaDaAna(page)).toBeVisible();
    expect(vezes).toBe(2);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('treino ainda não salvo: aviso na tela, nada abre e a nota continua', async ({ page }) => {
  const api = await preparar(page, { largura: 390, sessoes: { corpo: { totalConcluidos: 0, sessoes: [] } satisfies SessoesConcluidasResponse } });
  await page.goto('/treinador');
  await linhaDaAna(page).click();
  await expect(page.getByText('Esse treino ainda não foi salvo pelo aluno. A nota aparece aqui até ele salvar.')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(linhaDaAna(page)).toBeVisible();
  await capturar(page, 'sem-treino-390-claro');
  expect(api.errosDaPagina).toEqual([]);
});

test('sem ALUNO_SENSIVEL_LER: sem bloco e sem consulta', async ({ page }) => {
  const api = await preparar(page, { sensivel: false });
  await page.goto('/treinador');
  await expect(page.getByRole('heading', { name: 'Treinos', level: 2 })).toBeVisible();
  await expect(titulo(page)).toHaveCount(0);
  expect(api.buscas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('regras de atenção desligadas: sem bloco e sem consulta', async ({ page }) => {
  const api = await preparar(page, { regras: false });
  await page.goto('/treinador');
  await expect(page.getByRole('heading', { name: 'Treinos', level: 2 })).toBeVisible();
  await expect(titulo(page)).toHaveCount(0);
  expect(api.buscas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

/** No PC o "Marcar todas" está no topo do modal; no celular, em "Mais ações". */
async function marcarTodas(page: Page, largura: number) {
  if (largura < 768) await page.getByRole('button', { name: 'Mais ações das notas' }).click();
  await page.getByRole('button', { name: /^Marcar todas como vistas/ }).click();
}

const NOTA_LONGA = 'Fiz o supino com a pegada mais fechada e senti dor no ombro direito a partir da terceira série, então reduzi a carga e parei na quarta; amanhã conto como ficou depois do gelo e do alongamento.';
/** O que a lista de avisos traz da nota longa: só o trecho (D7), cortado no servidor. */
const TRECHO_DA_NOTA_LONGA = 'Fiz o supino com a pegada mais fechada e senti dor no ombro direito a partir da…';

for (const largura of [390, 1280]) {
  test(`dor primeiro, grupo por aluno, trecho no cartão e nota inteira buscada ao pedir no modal (${largura}px)`, async ({ page }) => {
    const avisos = [
      aviso('1', 'Ana Fictícia', '2026-10-18', { trecho: TRECHO_DA_NOTA_LONGA, dor: true }),
      aviso('2', 'Ana Fictícia', '2026-10-18', { exercicioNome: 'Remada curva', exercicioUid: 'e2', trecho: 'Subi a carga' }),
      aviso('3', 'Bruno Fictício', '2026-10-19', { trecho: 'Treino leve' }),
      aviso('4', 'Carla Fictícia', '2026-10-13', { trecho: 'Quase não consegui, o joelho travou', dor: true }),
      aviso('5', 'Davi Fictício', '2026-10-15'),
      aviso('6', 'Elisa Fictícia', '2026-10-14'),
      aviso('7', 'Fábio Fictício', '2026-10-12'),
    ];
    const api = await preparar(page, {
      largura, avisos: { corpo: resposta(avisos) },
      rotas: { [`GET /alunos/${ANA_ID}/notas-de-exercicio`]: { corpo: { ...NOTAS, notas: [{ ...NOTAS.notas[0], texto: NOTA_LONGA }] } } },
    });
    await page.goto('/treinador');
    await expect(titulo(page)).toBeVisible();
    // Ana tem dor (e duas notas no dia, num cartão só), Carla também; Bruno, sem dor, vem depois mesmo sendo mais novo. Cabem 3 alunos no celular e 4 em 1280.
    await expect(page.getByText('2 notas', { exact: true })).toBeVisible();
    await expect(page.getByText('Dor', { exact: true })).toHaveCount(2);
    await expect(page.getByRole('button', { name: /Ver treino$/ })).toHaveCount(largura === 390 ? 4 : 5);
    const nomes = await page.getByRole('button', { name: /Ver treino$/ }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')!.split(',')[0]));
    expect(nomes).toEqual(['Ana Fictícia', 'Ana Fictícia', 'Carla Fictícia', 'Bruno Fictício', ...(largura === 390 ? [] : ['Davi Fictício'])]);
    await semRolagemHorizontal(page);
    await titulo(page).scrollIntoViewIfNeeded();
    await capturar(page, `dor-${largura}`);

    await page.getByRole('button', { name: /^Ver todas/ }).click();
    const lista = page.getByRole('dialog', { name: 'Notas para ver' });
    // Só as notas de dor contam em cima; a outra da Ana (no cartão dela) conta em "Outras notas" e a soma é o total do topo.
    await expect(lista.getByRole('heading', { name: 'Precisa de atenção (2)' })).toBeVisible();
    await expect(lista.getByRole('heading', { name: 'Outras notas (5)' })).toBeVisible();
    await expect(lista.getByText('7 notas · últimos 14 dias', { exact: true })).toBeVisible();
    await expect(lista.getByText('1 delas está acima, no cartão de quem também tem nota de dor.')).toBeVisible();
    // A lista traz só o trecho: a nota inteira só vem da ficha depois do "Ver nota inteira" (D7), e só nas notas cortadas.
    await expect(lista.getByText(`“${TRECHO_DA_NOTA_LONGA}”`, { exact: true })).toBeVisible();
    await expect(lista.getByText(NOTA_LONGA)).toHaveCount(0);
    expect(api.pedidos.filter((p) => p.caminho === `/alunos/${ANA_ID}/notas-de-exercicio`)).toHaveLength(0);
    await expect(lista.getByRole('button', { name: 'Ver nota inteira' })).toHaveCount(1);
    await lista.getByRole('button', { name: 'Ver nota inteira' }).click();
    await expect(lista.getByText(`“${NOTA_LONGA}”`, { exact: true })).toBeVisible();
    await expect(lista.getByRole('button', { name: 'Ver nota inteira' })).toHaveCount(0);
    await capturar(page, `dor-${largura}-todas`);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`marcar como vista: sai da lista, o aviso oferece Desfazer e "Marcar todas" confirma (${largura}px)`, async ({ page }) => {
    const vistas = new Set<string>();
    const rota = (id: string, marcar: boolean): [string, Resposta] => [`${marcar ? 'PUT' : 'DELETE'} /notas-de-exercicio/avisos/${id}/visto`, (_p, route) => {
      if (marcar) vistas.add(id);
      else vistas.delete(id);
      return route.fulfill({ status: 204 });
    }];
    const api = await preparar(page, {
      largura,
      avisos: (_p, route) => json(route, resposta(AVISOS.map((a) => (vistas.has(a.id) ? { ...a, vistoEm: '2026-10-19T12:00:00Z', vistoPorNome: 'Saraiva' } : a)))),
      rotas: {
        ...Object.fromEntries(AVISOS.flatMap((a) => [rota(a.id, true), rota(a.id, false)])),
        'POST /notas-de-exercicio/avisos/vistas': (p, route) => {
          for (const id of (p.corpo as { ids: string[] }).ids) vistas.add(id);
          return json(route, { marcadas: (p.corpo as { ids: string[] }).ids.length, mantidasPorDor: [] });
        },
      },
    });
    await page.goto('/treinador');
    await expect(linhaDaAna(page)).toBeVisible();
    const marcar = page.getByRole('button', { name: 'Marcar como vista: Ana Fictícia' });
    expect((await caixaParada(marcar))!.height).toBeGreaterThanOrEqual(44);
    await marcar.click();
    await expect(linhaDaAna(page)).toHaveCount(0);
    await expect(page.getByText('Nota marcada como vista.')).toBeVisible();
    expect(api.pedidos.some((p) => p.metodo === 'PUT' && p.caminho === '/notas-de-exercicio/avisos/1/visto')).toBe(true);
    await capturar(page, `vista-${largura}`);
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect(linhaDaAna(page)).toBeVisible();
    await expect.poll(() => api.pedidos.some((p) => p.metodo === 'DELETE' && p.caminho === '/notas-de-exercicio/avisos/1/visto')).toBe(true);

    // Marcar todas: confirmação curta, uma chamada só e a lista esvazia.
    await page.getByRole('button', { name: /^Ver todas/ }).click();
    await marcarTodas(page, largura);
    const confirmacao = page.getByRole('alertdialog', { name: 'Marcar todas como vistas?' });
    await expect(confirmacao).toBeVisible();
    await confirmacao.getByRole('button', { name: 'Marcar 6' }).click();
    await expect(page.getByText('6 notas marcadas como vistas.')).toBeVisible();
    expect(api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/notas-de-exercicio/avisos/vistas')).toHaveLength(1);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280, 1366, 1920, 2560, 3440]) {
  test(`nome longo não empurra o horário, que fica na linha de baixo do nome (${largura}px)`, async ({ page }) => {
    const longo = 'Maximiliano Fictício de Albuquerque Cavalcanti Vasconcelos da Silva Sauro';
    const api = await preparar(page, { largura, avisos: { corpo: resposta([aviso('1', 'Ana Fictícia', '2026-10-18'), aviso('2', longo, '2026-10-18')]) } });
    await page.goto('/treinador');
    for (const [aluno, hora] of [['Ana Fictícia', '17:01'], [longo, '17:02']]) {
      const nome = page.getByText(aluno, { exact: true });
      const quando = page.getByText(`Ontem · ${hora}`, { exact: true });
      await expect(nome).toBeVisible();
      const [n, q] = [(await caixaParada(nome))!, (await caixaParada(quando))!];
      expect(Math.abs(q.x - n.x)).toBeLessThanOrEqual(1);
      expect(Math.round(q.y - (n.y + n.height))).toBeGreaterThanOrEqual(0);
      expect(q.y - (n.y + n.height)).toBeLessThanOrEqual(4);
      // Na fonte do app, com algarismos da mesma largura: nada em mono.
      expect(await quando.evaluate((e) => [e, ...e.querySelectorAll('*')].map((x) => getComputedStyle(x)).every((c) => !/mono/i.test(c.fontFamily) && c.fontVariantNumeric === 'tabular-nums'))).toBe(true);
    }
    await semRolagemHorizontal(page);
    expect(api.errosDaPagina).toEqual([]);
  });
}

/** Muitas notas, com conteúdos de alturas diferentes: Ana com dor (nota que só fala dela depois do trecho) e outra nota no mesmo dia. */
const MUITAS: AvisoDeNotaNoTreino[] = [
  aviso('1', 'Ana Fictícia', '2026-10-18', { trecho: 'Subi a carga' }),
  aviso('2', 'Ana Fictícia', '2026-10-18', { exercicioNome: 'Remada curva', exercicioUid: 'e2', trecho: 'Treino bom hoje, subi a carga em todas as séries e descansei o tempo certo…', dor: true }),
  aviso('3', 'Bruno Fictício', '2026-10-17', { trecho: 'Quase não consegui, o joelho travou', dor: true }),
  ...['Carla', 'Davi', 'Elisa', 'Fábio', 'Gabi', 'Heitor', 'Iara', 'João', 'Karen', 'Luís', 'Mara', 'Nando', 'Olga', 'Pedro'].flatMap((n, i) => {
    const data = `2026-10-${String(17 - (i % 8)).padStart(2, '0')}`;
    const notas = [aviso(String(10 + i * 2), `${n} Fictíci${i % 2 ? 'o' : 'a'}`, data, { trecho: i % 3 ? 'Boa' : TRECHO })];
    if (i % 4 === 0) notas.push(aviso(String(11 + i * 2), notas[0].alunoNome, data, { exercicioNome: 'Remada curva', trecho: 'Senti mais as costas, vou manter a mesma carga na próxima semana' }));
    return notas;
  }),
];
const PARA_VER = MUITAS.length;

/** API com estado, com a regra do servidor: o lote nunca marca nota de dor. */
async function prepararComEstado(page: Page, largura: number) {
  const vistas = new Set<string>();
  const api = await preparar(page, {
    largura,
    avisos: (_p, route) => json(route, resposta(MUITAS.map((a) => (vistas.has(a.id) ? { ...a, vistoEm: '2026-10-19T12:02:00Z', vistoPorNome: 'Saraiva' } : a)))),
    rotas: {
      ...Object.fromEntries(MUITAS.flatMap((a) => [
        [`PUT /notas-de-exercicio/avisos/${a.id}/visto`, ((_p, route) => { vistas.add(a.id); return route.fulfill({ status: 204 }); }) satisfies Resposta],
        [`DELETE /notas-de-exercicio/avisos/${a.id}/visto`, ((_p, route) => { vistas.delete(a.id); return route.fulfill({ status: 204 }); }) satisfies Resposta],
      ])),
      'POST /notas-de-exercicio/avisos/vistas': (p, route) => {
        const { ids } = p.corpo as { ids: string[] };
        const mantidasPorDor = ids.filter((id) => MUITAS.find((a) => a.id === id)!.dor);
        const marcadas = ids.filter((id) => !mantidasPorDor.includes(id));
        for (const id of marcadas) vistas.add(id);
        return json(route, { marcadas: marcadas.length, mantidasPorDor });
      },
    },
  });
  await page.goto('/treinador');
  await expect(titulo(page)).toBeVisible();
  return { api, vistas, lista: page.getByRole('dialog', { name: 'Notas para ver' }) };
}

/** O vão entre um cartão e o de baixo na mesma coluna, em todas as colunas. */
const vaosEntreCartoes = (alvo: Locator) => alvo.getByRole('listitem').evaluateAll((els) => {
  const caixas = els.map((e) => e.getBoundingClientRect());
  const colunas = [...new Set(caixas.map((c) => Math.round(c.left)))].sort((a, b) => a - b);
  return {
    colunas: colunas.length,
    vaos: colunas.flatMap((x) => {
      const pilha = caixas.filter((c) => Math.round(c.left) === x).sort((a, b) => a.top - b.top);
      return pilha.slice(1).map((c, i) => Math.round(c.top - pilha[i].bottom));
    }),
  };
});

for (const largura of [390, 1280]) {
  test(`marcar todas mantém as de dor, com busca vale só para a tela, e Desfazer devolve (${largura}px)`, async ({ page }) => {
    const { api, vistas, lista } = await prepararComEstado(page, largura);
    await page.getByRole('button', { name: `Ver todas as notas (${PARA_VER})` }).click();
    await expect(lista.getByRole('radio')).toHaveText([`Para ver ${PARA_VER}`, 'Só dor 2', 'Já vistas']);

    // Busca (sem acento): o lote leva só a nota sem dor da Ana.
    await lista.getByRole('searchbox', { name: 'Buscar pelo nome do aluno' }).fill('ana fic');
    await expect(lista.getByText(`2 de ${PARA_VER} notas · últimos 14 dias`)).toBeVisible();
    await capturar(page, `modal-busca-${largura}`);
    await marcarTodas(page, largura);
    const confirmacao = page.getByRole('alertdialog', { name: 'Marcar todas como vistas?' });
    await expect(confirmacao.getByText('Marcar 1 como vista (a de dor continua na lista). Só as desta busca. Vale para a equipe toda.')).toBeVisible();
    await confirmacao.getByRole('button', { name: 'Marcar 1' }).click();
    await expect(page.getByText('Nota marcada como vista.')).toBeVisible();
    expect([...vistas]).toEqual(['1']);
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect.poll(() => vistas.size).toBe(0);

    // Sem busca: todas menos as 2 de dor.
    await lista.getByRole('searchbox').fill('');
    await marcarTodas(page, largura);
    await expect(confirmacao.getByText(`Marcar ${PARA_VER - 2} como vistas (as 2 de dor continuam na lista). Vale para a equipe toda.`)).toBeVisible();
    await capturar(page, `modal-confirmar-${largura}`);
    await confirmacao.getByRole('button', { name: `Marcar ${PARA_VER - 2}` }).click();
    await expect(lista.getByText('2 notas · últimos 14 dias', { exact: true })).toBeVisible();
    await expect(lista.getByText('Dor', { exact: true })).toHaveCount(2);
    // A tela muda antes de a API responder: o que foi gravado se espera.
    await expect.poll(() => [vistas.has('2'), vistas.has('3'), vistas.size]).toEqual([false, false, PARA_VER - 2]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`já vistas: quem viu e quando; voltar para a lista atualiza o contador do Início; o ✓ marca uma nota só (${largura}px)`, async ({ page }) => {
    const { api, vistas, lista } = await prepararComEstado(page, largura);
    // Cartão da Ana com duas notas: o botão diz quantas, e o ✓ marca só aquela.
    await expect(page.getByRole('button', { name: 'Marcar as 2 como vistas: Ana Fictícia' })).toBeVisible();
    await page.getByRole('button', { name: 'Marcar como vista: Ana Fictícia, Supino reto' }).click();
    const verTodas = page.getByRole('button', { name: /^Ver todas as/ });
    await expect(verTodas).toHaveText(`Ver todas as notas (${PARA_VER - 1})`);
    await expect.poll(() => [...vistas]).toEqual(['1']);

    await verTodas.click();
    await lista.getByRole('radio', { name: 'Já vistas' }).click();
    await expect(lista.getByText('Vista por Saraiva · hoje 09:02')).toBeVisible();
    await expect(lista.getByText('1 nota vista · últimos 14 dias')).toBeVisible();
    await capturar(page, `modal-vistas-${largura}`);
    await lista.getByRole('button', { name: 'Voltar para a lista: Ana Fictícia, Supino reto' }).click();
    await expect(lista.getByText('Nenhuma nota vista nos últimos 14 dias.')).toBeVisible();
    await capturar(page, `modal-vistas-vazio-${largura}`);
    await lista.getByRole('button', { name: 'Fechar', exact: true }).click();
    await expect(verTodas).toHaveText(`Ver todas as notas (${PARA_VER})`);
    await expect.poll(() => vistas.size).toBe(0);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 820, 1280, 1366, 1920, 2560, 3440]) {
  test(`modal: topo fixo, soma dos grupos = total, vão igual entre os cartões e sem rolagem horizontal (${largura}px)`, async ({ page }) => {
    const { api, lista } = await prepararComEstado(page, largura);
    // Cartão do Início: colunas independentes com o mesmo vão em todas.
    const bloco = page.getByRole('list').filter({ has: page.getByRole('button', { name: 'Marcar as 2 como vistas: Ana Fictícia' }) }).last();
    await expect(bloco).toBeVisible();
    await expect.poll(async () => new Set((await vaosEntreCartoes(bloco)).vaos)).toEqual(new Set([8]));
    await titulo(page).scrollIntoViewIfNeeded();
    await capturar(page, `cartao-${largura}`);

    // Quadro a quadro: do primeiro em que aparece em diante, o topo não sai do lugar enquanto as colunas são medidas (o clique se perderia).
    await page.evaluate(() => {
      const alturas = ((window as unknown as { topos: number[] }).topos = []) as number[];
      const fim = performance.now() + 1500;
      const passo = () => {
        const t = document.querySelector('[data-testid="topo-das-notas"]');
        if (t) alturas.push(Math.round(t.getBoundingClientRect().top));
        if (performance.now() < fim) requestAnimationFrame(passo);
      };
      requestAnimationFrame(passo);
    });
    await page.getByRole('button', { name: /^Ver todas as/ }).click();
    const topo = lista.getByTestId('topo-das-notas');
    await page.waitForTimeout(800);
    const topos = await page.evaluate(() => (window as unknown as { topos: number[] }).topos);
    expect(topos.length).toBeGreaterThan(5);
    expect(Math.max(...topos) - Math.min(...topos)).toBeLessThanOrEqual(2);
    await expect(topo.getByText(`${PARA_VER} notas · últimos 14 dias`, { exact: true })).toBeVisible();
    const total = async (nome: RegExp) => Number(/\((\d+)\)/.exec((await lista.getByRole('heading', { name: nome }).textContent())!)![1]);
    expect((await total(/^Precisa de atenção/)) + (await total(/^Outras notas/))).toBe(PARA_VER);
    expect(await total(/^Precisa de atenção/)).toBe(2);

    // Dois cartões por linha a partir de ~900 px de modal; um só abaixo e no celular. "Precisa de atenção" vem antes, na largura toda.
    const outras = lista.getByTestId('notas-outras');
    const atencao = lista.getByTestId('notas-atencao');
    await expect.poll(async () => (await vaosEntreCartoes(outras)).colunas).toBe(largura >= 1280 ? 2 : 1);
    // Em `poll`: a alvenaria fica invisível até medir os cartões, e antes disso eles ainda estão sobrepostos.
    await expect.poll(async () => new Set((await vaosEntreCartoes(outras)).vaos)).toEqual(new Set([8]));
    const [a, o] = [(await caixaParada(atencao))!, (await caixaParada(outras))!];
    expect(Math.abs(a.width - o.width)).toBeLessThanOrEqual(1);
    expect(a.y + a.height).toBeLessThan(o.y);
    // Na Ana a nota de dor vem antes da outra.
    await expect(atencao.getByRole('button', { name: /^Ana Fictícia.*Ver treino$/ }).first()).toHaveAttribute('aria-label', /Remada curva/);
    if (largura >= 1280) {
      expect((await caixaParada(lista))!.width).toBeLessThanOrEqual(1100);
      // Uma linha só: resumo, filtro, busca e "Marcar todas" na mesma altura.
      const centro = async (l: Locator) => { const c = (await caixaParada(l))!; return c.y + c.height / 2; };
      const meio = await centro(topo.getByText(/notas · últimos/));
      for (const l of [topo.getByRole('radio').first(), topo.getByRole('searchbox'), topo.getByRole('button', { name: 'Marcar todas como vistas' })]) {
        expect(Math.abs((await centro(l)) - meio)).toBeLessThanOrEqual(2);
      }
    }
    await capturar(page, `modal-${largura}`);

    // Só a lista rola: o topo fica onde estava.
    const antes = (await caixaParada(topo))!.y;
    await outras.getByRole('listitem').last().scrollIntoViewIfNeeded();
    expect((await caixaParada(topo))!.y).toBe(antes);
    await expect(topo.getByRole('searchbox')).toBeInViewport();
    await semRolagemHorizontal(page);
    expect(await lista.evaluate((d) => [d, ...d.querySelectorAll('*')].filter((e) => ['auto', 'scroll'].includes(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1).length)).toBe(0);
    await capturar(page, `modal-${largura}-rolado`);

    // Filtrar não faz o topo pular de lugar.
    await lista.getByRole('radio', { name: 'Só dor 2' }).click();
    await expect(lista.getByRole('heading', { name: /^Outras notas/ })).toHaveCount(0);
    expect(Math.abs((await caixaParada(topo))!.y - antes)).toBeLessThanOrEqual(2);
    // Nem deixa a lista curta rolada, com o título da seção cortado sob o topo.
    await expect.poll(async () => (await lista.getByRole('heading', { name: /^Precisa de atenção/ }).boundingBox())!.y - (await topo.boundingBox())!.y - (await topo.boundingBox())!.height).toBeGreaterThan(8);
    await capturar(page, `modal-${largura}-so-dor`);
    expect(api.errosDaPagina).toEqual([]);
  });
}

/** Cartões com 1, 2, 3 e 5 notas misturados; o das 5 tem 3 de dor, mais antigas que as outras duas. */
const MISTURADAS: AvisoDeNotaNoTreino[] = [
  ['Ana Fictícia', 1, 0], ['Bruno Fictício', 3, 0], ['Carla Fictícia', 2, 0], ['Davi Fictício', 5, 3], ['Elisa Fictícia', 1, 0], ['Fábio Fictício', 2, 0], ['Gabi Fictícia', 3, 0],
].flatMap(([nome, notas, deDor], a) => Array.from({ length: Number(notas) }, (_, i) => aviso(String(a * 10 + 10 + i), String(nome), '2026-10-18', {
  alunoId: `b0000000-0000-4000-8000-00000000000${a}`, exercicioNome: `Exercício ${i + 1}`, exercicioUid: `m${i}`,
  criadoEm: `2026-10-18T${20 - a}:0${9 - i}:00Z`, trecho: i % 2 ? 'Boa' : TRECHO, dor: i >= Number(notas) - Number(deDor),
})));

for (const largura of [390, 1280, 1366, 1920, 2560, 3440]) {
  test(`cartões com 1, 2, 3 e 5 notas: vão igual, coluna pela ordem, dor à vista e "+1 nota" abre no aluno (${largura}px)`, async ({ page }) => {
    const api = await preparar(page, { largura, avisos: { corpo: resposta(MISTURADAS) } });
    // Sem o Treinando agora: ele dividiria a linha com as Notas, que em 3440 não teriam largura para as 3 colunas daqui.
    await page.addInitScript(([id]) => localStorage.setItem(`treinos:${id}:preferencias`,
      JSON.stringify({ painelDoInicio: { ordem: [], escondidos: ['treinando'], meus: {} } })), [TREINADOR.id] as const);
    await page.goto('/treinador');
    const bloco = page.getByRole('list').filter({ has: page.getByRole('button', { name: 'Marcar as 5 como vistas: Davi Fictício' }) }).last();
    const cartoes = bloco.getByRole('listitem');
    await expect(bloco).toBeVisible();
    // Davi (dor) na frente; 3 alunos numa coluna, 4 em duas, 6 em três, e o vão de 8 em todas.
    await expect.poll(async () => new Set((await vaosEntreCartoes(bloco)).vaos)).toEqual(new Set([8]));
    // Até medir a própria largura as colunas ficam invisíveis, numa pilha só.
    await expect(bloco.locator('> div')).toHaveCSS('opacity', '1');
    const { colunas } = await vaosEntreCartoes(bloco);
    if (largura === 390) expect(colunas).toBe(1);
    if (largura === 3440) expect(colunas).toBe(3);
    await expect(cartoes).toHaveCount({ 1: 3, 2: 4, 3: 6 }[colunas]!);
    // Pela ordem: o cartão i está na coluna i % colunas, e a primeira linha começa no mesmo topo.
    const caixas = await cartoes.evaluateAll((els) => els.map((e) => ({ x: Math.round(e.getBoundingClientRect().left), y: Math.round(e.getBoundingClientRect().top) })));
    const xs = [...new Set(caixas.map((c) => c.x))].sort((a, b) => a - b);
    expect(caixas.map((c) => xs.indexOf(c.x))).toEqual(caixas.map((_, i) => i % colunas));
    expect(new Set(caixas.slice(0, colunas).map((c) => c.y)).size).toBe(1);

    // As 3 de dor do Davi aparecem (passam do limite de 2) e as outras 2 ficam no "+2 notas"; o Bruno tem 2 e "+1 nota".
    const davi = cartoes.first();
    await expect(davi.getByText('Dor', { exact: true })).toHaveCount(3);
    await expect(davi.getByRole('button', { name: /Ver treino$/ })).toHaveCount(3);
    await expect(davi.getByRole('button', { name: '+2 notas: ver todas de Davi Fictício' })).toBeVisible();
    const bruno = cartoes.filter({ hasText: 'Bruno Fictício' });
    await expect(bruno.getByRole('button', { name: /Ver treino$/ })).toHaveCount(2);
    // Borda âmbar só no cartão com dor.
    const borda = (l: Locator) => l.evaluate((e) => getComputedStyle(e).borderTopColor);
    expect(await borda(davi)).not.toBe(await borda(bruno));

    // Alinhamentos: o ícone do "Marcar" com o texto da nota, o "Ver todas" com a borda dos cartões; ✓ com 44.
    const esquerda = async (l: Locator) => (await caixaParada(l))!.x;
    const textoDaNota = await esquerda(bruno.getByText('Exercício 1', { exact: true }));
    expect(Math.abs((await esquerda(bruno.getByRole('button', { name: /^Marcar as 3/ }).locator('svg'))) - textoDaNota)).toBeLessThanOrEqual(1);
    const verTodas = page.getByRole('button', { name: `Ver todas as notas (${MISTURADAS.length})` });
    expect(Math.abs((await esquerda(verTodas.getByText(/^Ver todas/))) - (await esquerda(davi)))).toBeLessThanOrEqual(1);
    const visto = (await caixaParada(bruno.getByRole('button', { name: 'Marcar como vista: Bruno Fictício, Exercício 1' })))!;
    expect(Math.min(visto.width, visto.height)).toBeGreaterThanOrEqual(44);
    await semRolagemHorizontal(page);
    await titulo(page).scrollIntoViewIfNeeded();
    await capturar(page, `misturadas-${largura}`);

    // "+1 nota" abre o modal no Bruno, com as 3; limpar a busca traz todos.
    await bruno.getByRole('button', { name: '+1 nota: ver todas de Bruno Fictício' }).click();
    const lista = page.getByRole('dialog', { name: 'Notas para ver' });
    await expect(lista.getByRole('searchbox')).toHaveValue('Bruno Fictício');
    await expect(lista.getByRole('button', { name: /Ver treino$/ })).toHaveCount(3);
    await capturar(page, `mais-uma-${largura}`);
    await lista.getByRole('searchbox').fill('');
    await expect(lista.getByRole('button', { name: /Ver treino$/ })).toHaveCount(MISTURADAS.length);
    expect(api.errosDaPagina).toEqual([]);
  });
}

const verTodasAsNotas = (page: Page) => page.getByRole('button', { name: /^Ver todas as notas/ });
/** `n` alunos, uma nota curta cada (cartões da mesma altura); as de dor são as mais antigas. */
const NOMES = ['Ana', 'Bruno', 'Carla', 'Davi', 'Elisa', 'Fábio', 'Gabi'];
const umaPorAluno = (n: number, deDor = 0) => Array.from({ length: n }, (_, i) => aviso(String(i), `${NOMES[i % 7]} ${i} Fictício`, '2026-10-18', {
  alunoId: `b0000000-0000-4000-8000-0000000000${String(i).padStart(2, '0')}`, criadoEm: `2026-10-18T${String(20 - Math.floor(i / 6)).padStart(2, '0')}:${59 - (i % 6) * 5}:00Z`,
  trecho: 'Boa', dor: i >= n - deDor,
}));

for (const largura of [360, 390, 430, 1280, 1366, 1920, 2560, 3440]) {
  test(`rodapé: só com mais notas do que as mostradas, total exato, dentro do quadro e alinhado (${largura}px)`, async ({ page }) => {
    let atual = resposta([]);
    const api = await preparar(page, { largura, avisos: (_p, route) => json(route, atual) });
    // 63 para ver com a resposta cortada em 50: o total é o da API, nunca "50+".
    for (const [n, total] of [[0, 0], [1, 1], [6, 6], [7, 7], [45, 45], [50, 63]] as const) {
      atual = resposta(umaPorAluno(n), total);
      await page.goto('/treinador');
      await expect(titulo(page)).toBeVisible();
      if (!n) {
        await expect(page.getByText('Nenhuma nota para ver nos últimos 14 dias.', { exact: true })).toBeVisible();
        await expect(verTodasAsNotas(page)).toHaveCount(0);
        continue;
      }
      const bloco = page.getByRole('list').filter({ has: page.getByRole('button', { name: /Ver treino$/ }) }).last();
      await expect(bloco.locator('> div')).toHaveCSS('opacity', '1');
      const mostradas = await bloco.getByRole('listitem').count();
      expect(mostradas).toBeLessThanOrEqual(6);
      if (total <= mostradas) {
        await expect(verTodasAsNotas(page)).toHaveCount(0);
        continue;
      }
      await expect(verTodasAsNotas(page)).toHaveText(`Ver todas as notas (${total})`);
      const [quadro, lista, rodape, botao, texto] = await Promise.all([
        page.getByTestId('cartao').filter({ has: titulo(page) }), bloco, page.getByTestId('rodape-ver-todos').filter({ has: verTodasAsNotas(page) }),
        verTodasAsNotas(page), verTodasAsNotas(page).getByText(/^Ver todas/),
      ].map(async (l) => (await caixaParada(l))!));
      // 16 px acima e abaixo da linha; a borda do quadro fica longe do botão.
      expect(Math.abs(rodape.y - (lista.y + lista.height) - 16)).toBeLessThanOrEqual(1);
      expect(Math.abs(botao.y - rodape.y - 1 - 16)).toBeLessThanOrEqual(1);
      expect(quadro.y + quadro.height - (botao.y + botao.height)).toBeGreaterThanOrEqual(16);
      expect(botao.height).toBeGreaterThanOrEqual(44);
      // Texto e botão na borda esquerda dos cartões, a linha na largura deles.
      expect(Math.abs(texto.x - lista.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(botao.x - lista.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(rodape.width - lista.width)).toBeLessThanOrEqual(1);
      await semRolagemHorizontal(page);
    }
    await verTodasAsNotas(page).scrollIntoViewIfNeeded();
    await capturar(page, `rodape-${largura}`);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`cartão com dor tem a altura e a borda dos vizinhos, vem primeiro e as linhas começam juntas (${largura}px)`, async ({ page }) => {
    const api = await preparar(page, { largura, avisos: { corpo: resposta(umaPorAluno(8, 2)) } });
    await page.goto('/treinador');
    const bloco = page.getByRole('list').filter({ has: page.getByRole('button', { name: /Ver treino$/ }) }).last();
    await expect(bloco.locator('> div')).toHaveCSS('opacity', '1');
    const cartoes = await bloco.getByRole('listitem').evaluateAll((els) => els.map((e) => {
      const c = e.getBoundingClientRect();
      const s = getComputedStyle(e);
      return { x: Math.round(c.left), y: c.top, altura: c.height, borda: s.borderTopWidth, cor: s.borderTopColor, nome: e.textContent! };
    }));
    // As duas de dor são as mais antigas e vêm na frente, a mais nova delas primeiro.
    expect(cartoes.slice(0, 2).map((c) => /(\d) Fictício/.exec(c.nome)![1])).toEqual(['6', '7']);
    expect(new Set(cartoes.map((c) => c.borda)).size).toBe(1);
    expect(cartoes[0].cor).not.toBe(cartoes[2].cor);
    expect(Math.max(...cartoes.map((c) => c.altura)) - Math.min(...cartoes.map((c) => c.altura))).toBeLessThan(0.5);
    const colunas = new Set(cartoes.map((c) => c.x)).size;
    for (let i = 0; i < cartoes.length; i += colunas) {
      for (const c of cartoes.slice(i, i + colunas)) expect(Math.abs(c.y - cartoes[i].y)).toBeLessThan(0.5);
    }
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`rodapé: anel de foco só pelo teclado, inteiro dentro do quadro, e apagado depois de clicar e fechar (${largura}px)`, async ({ page }) => {
    const api = await preparar(page, { largura, avisos: { corpo: resposta(umaPorAluno(9)) } });
    await page.goto('/treinador');
    const botao = verTodasAsNotas(page);
    const realce = botao.getByTestId('realce-do-ver-todos');
    const lista = page.getByRole('dialog', { name: 'Notas para ver' });
    const TRANSPARENTE = 'rgba(0, 0, 0, 0)';
    // Até medir a largura as colunas ficam invisíveis e o cartão ainda é montado de novo: rolar antes pega um botão que já saiu.
    await expect(page.getByRole('list').filter({ has: page.getByRole('button', { name: /Ver treino$/ }) }).last().locator('> div')).toHaveCSS('opacity', '1');
    await caixaParada(botao);
    await botao.scrollIntoViewIfNeeded();
    await expect(realce).toHaveCSS('border-top-color', TRANSPARENTE);
    await expect(realce).toHaveCSS('background-color', TRANSPARENTE);
    await botao.hover();
    await expect(realce).not.toHaveCSS('background-color', TRANSPARENTE);

    // Mouse: abre, fecha, o foco volta ao botão e nada fica aceso.
    await botao.click();
    await lista.getByRole('button', { name: 'Fechar', exact: true }).click();
    await expect(lista).toHaveCount(0);
    await page.mouse.move(0, 0);
    await expect(botao).toBeFocused();
    await expect(realce).toHaveCSS('border-top-color', TRANSPARENTE);
    await expect(realce).toHaveCSS('background-color', TRANSPARENTE);
    // O anel do navegador (`global.css`) também não: só o desenho da peça.
    const contorno = () => botao.evaluate((e) => { const s = getComputedStyle(e); return s.outlineStyle === 'none' || s.outlineWidth === '0px'; });
    expect(await contorno()).toBe(true);

    // Teclado: o anel acende, cabe no quadro e não toca a linha; Enter abre, Esc fecha e o anel volta.
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(botao).toBeFocused();
    await expect(realce).not.toHaveCSS('border-top-color', TRANSPARENTE);
    expect(await contorno()).toBe(true);
    const [quadro, anel, rodape] = await Promise.all([page.getByTestId('cartao').filter({ has: titulo(page) }), realce, page.getByTestId('rodape-ver-todos').filter({ has: botao })]
      .map(async (l) => (await caixaParada(l))!));
    expect(anel.x).toBeGreaterThan(quadro.x + 1);
    expect(anel.x + anel.width).toBeLessThan(quadro.x + quadro.width - 1);
    expect(anel.y).toBeGreaterThan(rodape.y + 1);
    expect(anel.y + anel.height).toBeLessThan(quadro.y + quadro.height - 1);
    await capturar(page, `rodape-foco-${largura}`);
    await page.keyboard.press('Enter');
    await expect(lista).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(lista).toHaveCount(0);
    await expect(botao).toBeFocused();
    await expect(realce).not.toHaveCSS('border-top-color', TRANSPARENTE);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1366]) {
  test(`o funil abre o filtro: o período busca de novo e o contador diz quantos filtros valem (${largura}px)`, async ({ page }) => {
    const api = await preparar(page, { largura });
    await page.goto('/treinador');
    // Sem rolar antes: o cartão remonta enquanto o Início carrega, e o clique já espera e rola.
    await page.getByRole('button', { name: 'Filtrar as notas: só os meus alunos, últimos 14 dias', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Filtrar as notas' });
    await folha.getByRole('radio', { name: 'Últimos 7 dias' }).click();
    await expect.poll(() => api.buscas.at(-1)).toBe('meus=true&dias=7');
    await capturar(page, `filtro-${largura}`);
    await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
    await expect(folha).toHaveCount(0);
    await expect(page.getByTestId('bloco-do-inicio-notas').getByText('Últimos 7 dias · Só os meus alunos', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Filtrar as notas: só os meus alunos, últimos 7 dias', exact: true })).toBeVisible();
    // O contador (Meus + Período) fica por cima do funil, fora do botão.
    await expect(page.getByTestId('bloco-do-inicio-notas').getByText('2', { exact: true })).toBeVisible();
    await semRolagemHorizontal(page);
    await capturar(page, `periodo-${largura}`);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`tocar na linha abre o treino já no exercício da nota, mesmo no fim de um treino longo (${largura}px)`, async ({ page }) => {
    const nomes = ['Agachamento livre', 'Leg press', 'Cadeira extensora', 'Mesa flexora', 'Stiff', 'Panturrilha em pé', 'Desenvolvimento', 'Elevação lateral',
      'Remada baixa', 'Puxada alta', 'Rosca direta', 'Tríceps na polia', 'Crucifixo', 'Abdominal', 'Supino reto'];
    const longo: DiaDeTreino[] = [{
      ...DIAS[0], sessoes: [{
        ...DIAS[0].sessoes[0], exercicios: nomes.map((nome, i) => ({
          ...DIAS[0].sessoes[0].exercicios[0], exercicioUid: nome === 'Supino reto' ? 'e1' : `x${i}`, exercicioId: `ex${i}`, nome,
          series: [1, 2, 3].map((n) => ({ ...DIAS[0].sessoes[0].exercicios[0].series[0], id: `s${i}-${n}`, serieUid: `su${i}-${n}` })),
        })),
      }],
    }];
    const api = await preparar(page, { largura, rotas: { [`GET /alunos/${ANA_ID}/execucoes`]: { corpo: longo } } });
    await page.goto('/treinador');
    await linhaDaAna(page).click();
    const treino = page.getByRole('dialog', { name: 'Peito pesado' });
    await expect(treino.getByText(TRECHO)).toBeInViewport();
    // O treino é mais alto que a janela: sem a rolagem, o primeiro exercício é que estaria à vista.
    await expect(treino.getByText('Agachamento livre', { exact: true })).not.toBeInViewport();
    await capturar(page, `rolou-${largura}`);
    expect(api.errosDaPagina).toEqual([]);
  });
}
