import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { AvisoDeNotaNoTreino, AvisosDeNotaNoTreino } from '../src/api/avisosDeNota';
import type { DiaDeTreino, NotasDoExercicioParaTreinadorResponse, PainelTreinador, SessoesConcluidasResponse } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type Resposta } from './api-falsa';

/**
 * Bloco "Notas para ver" do Início do treinador (D7 e D15, regra `NOTA_NO_TREINO`; `treinador/painel/CartaoNotasNoTreino`):
 * entra no fim da grade, uma linha por nota sem "Visto" (aluno, exercício, dia e o trecho que a API manda), "Ver todas (N)"
 * acima de 5 (Médio), e a linha abre o "Ver treino" do dia; fechar recarrega e a nota vista sai. Treino não salvo dá aviso;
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
  trecho: 'Senti o joelho na descida.', ...extra,
});

/** 6 para ver (uma a mais que o Médio) e 1 já vista. */
const AVISOS: AvisoDeNotaNoTreino[] = [
  aviso('1', 'Ana Fictícia', '2026-10-18', { trecho: TRECHO }),
  aviso('2', 'Bruno Fictício', '2026-10-17', { exercicioNome: 'Remada curva' }),
  aviso('3', 'Carla Fictícia', '2026-10-16'),
  aviso('4', 'Davi Fictício', '2026-10-15'),
  aviso('5', 'Elisa Fictícia', '2026-10-14'),
  aviso('6', 'Fábio Fictício', '2026-10-13', { exercicioNome: null }),
  aviso('7', 'Gabi Fictícia', '2026-10-12', { vistoEm: '2026-10-12T22:00:00Z' }),
];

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

async function preparar(page: Page, o: { largura?: number; tema?: 'CLARO' | 'ESCURO' | 'AREIA'; regras?: boolean; sensivel?: boolean; avisos?: Resposta; sessoes?: Resposta } = {}) {
  const largura = o.largura ?? 1280;
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 });
  await fixarHoje(page);
  if (o.tema) await page.addInitScript(([id, tema]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema })), [TREINADOR.id, o.tema] as const);
  const buscas: string[] = [];
  const permissoes = [...PERMISSOES_TREINADOR.filter((p) => (o.sensivel ?? true) || p !== 'ALUNO_SENSIVEL_LER'), 'REGISTRO_LER'];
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
      const r = o.avisos ?? { corpo: { avisos: AVISOS } satisfies AvisosDeNotaNoTreino };
      return typeof r === 'function' ? r(p, route) : json(route, r.corpo, r.status ?? 200);
    },
    [`GET /alunos/${ANA_ID}/sessoes-concluidas`]: o.sessoes ?? { corpo: SESSOES },
    [`GET /alunos/${ANA_ID}/execucoes`]: { corpo: DIAS },
    [`GET /alunos/${ANA_ID}/notas-de-exercicio`]: { corpo: NOTAS },
    [`GET /alunos/${ANA_ID}/trocas-de-exercicio`]: { corpo: { de: '2026-10-13', ate: '2026-10-19', trocas: [] } },
    [`PUT /alunos/${ANA_ID}/sessoes-concluidas/${SESSAO_ID}/notas/visto`]: { status: 204 },
  });
  return { ...api, buscas };
}

const titulo = (page: Page) => page.getByRole('heading', { name: 'Notas para ver', level: 2 });
const linhaDaAna = (page: Page) => page.getByRole('button', { name: `Ana Fictícia, Supino reto, ontem: ${TRECHO}. Ver treino` });
const semRolagemHorizontal = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO', 'AREIA'] as const) {
    const sufixo = `${largura}-${tema.toLowerCase()}`;
    test(`com notas: bloco no fim da grade, 5 linhas com trecho, "Ver todas (6)", abre o treino e a nota vista sai (${sufixo})`, async ({ page }) => {
      let vista = false;
      const api = await preparar(page, {
        largura, tema,
        avisos: (_p, route) => json(route, { avisos: AVISOS.map((a) => (a.id === '1' && vista ? { ...a, vistoEm: '2026-10-19T12:00:00Z' } : a)) }),
      });
      await page.goto('/treinador');
      await expect(titulo(page)).toBeVisible();
      // Último bloco da grade, com os 14 dias e o filtro do membro (Meus); sem o ícone de abrir tela.
      // Espera: logo depois da medida os blocos ainda podem trocar de coluna (a ordem do DOM acompanha).
      await expect(page.getByRole('heading', { level: 2 }).last()).toHaveText('Notas para ver');
      await expect(page.getByText('Últimos 14 dias · Só os meus alunos', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Abrir Notas para ver' })).toHaveCount(0);
      expect(api.buscas).toEqual(['meus=true']);

      await expect(linhaDaAna(page)).toBeVisible();
      await expect(page.getByText(`“${TRECHO}”`, { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: /Ver treino$/ })).toHaveCount(5);
      await expect(page.getByText('Gabi Fictícia')).toHaveCount(0);
      const verTodas = page.getByRole('button', { name: 'Ver todas as 6 notas para ver' });
      await expect(verTodas).toHaveText('Ver todas (6)');
      // Alvo de toque mínimo de 44 px.
      expect((await linhaDaAna(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await semRolagemHorizontal(page);
      await titulo(page).scrollIntoViewIfNeeded();
      await capturar(page, sufixo);

      await verTodas.click();
      const lista = page.getByRole('dialog', { name: 'Notas para ver' });
      await expect(lista.getByText('6 notas para ver · Últimos 14 dias', { exact: true })).toBeVisible();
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
      // Ao fechar, o bloco recarrega e a nota vista sai; as outras 5 cabem no bloco e o "Ver todas" some.
      await expect(linhaDaAna(page)).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Ver treino$/ })).toHaveCount(5);
      await expect(page.getByRole('button', { name: /^Ver todas/ })).toHaveCount(0);
      expect(api.buscas.length).toBe(2);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

test('vazio: todas vistas, o bloco diz que não há nota para ver', async ({ page }) => {
  const api = await preparar(page, { largura: 390, avisos: { corpo: { avisos: [AVISOS[6]] } } });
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
      avisos: (_p, route) => (++vezes === 1 ? json(route, erroApi(500, 'Erro interno.', 'ERRO_INTERNO').corpo, 500) : json(route, { avisos: AVISOS })),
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
