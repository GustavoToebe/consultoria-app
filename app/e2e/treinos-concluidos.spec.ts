import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe, DiaDeTreino, PaginaDeTreinosConcluidos, PainelTreinador, TreinoConcluidoDaLista } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { ALUNO, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Frente 5 (`docs/planos/treinos-concluidos-10-12.md`): o quadro "Concluídos" do Início abre a lista de todos os treinos
 * concluídos nos últimos 7 dias, no mesmo escopo do bloco e com o mesmo número; os filtros vão à API; a linha abre o registro só
 * de leitura (com os recordes do treino) e dali "Abrir ficha do aluno". A API falsa filtra como a de verdade. Dados fictícios;
 * relógio em segunda, 19/10/2026. As imagens dos temas ficam só na pasta de resultados do teste.
 */
const ANA = 'a0000000-0000-4000-8000-000000000002';
const BIA = 'a0000000-0000-4000-8000-000000000003';
const TAG = 'b0000000-0000-4000-8000-000000000001';
const VERSAO = 'v0000000-0000-4000-8000-000000000001';

const PAINEL: PainelTreinador = {
  atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 2,
  alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [],
  pastasARenovar: 0, pastasParaRenovar: [], alunosSemPastaComPeriodo: 0, alunosSemRegistroTotal: 0, alunosSemAcesso: 0, alunosInativos: 0,
  sessoesConcluidas7Dias: 3,
};

function treino(id: string, aluno: { id: string; nome: string }, data: string, extra: Partial<TreinoConcluidoDaLista> = {}, sessao: Partial<TreinoConcluidoDaLista['sessao']> = {}): TreinoConcluidoDaLista {
  return {
    aluno,
    sessao: {
      id, planoVersaoId: VERSAO, sessaoUid: 'sessao-costas', sessaoNome: 'Costas', data, concluida: true, resultado: 'COMPLETA',
      duracaoSegundos: null, comentario: null, nome: null, inicioEm: null, esforco: null, comNota: false, midias: 0, vistoEm: null, restrito: false, ...sessao,
    },
    sessaoDiaSemana: 1, seriesFeitas: 6, seriesPrevistas: 6, recordes: [], comObservacao: false, ...extra,
  };
}

const T1 = treino('s0000000-0000-4000-8000-000000000001', { id: ANA, nome: ALUNO.nome }, '2026-10-19', {
  seriesFeitas: 8, seriesPrevistas: 9, comObservacao: true,
  recordes: [{ exercicioId: 'e1', exercicioNome: 'Remada baixa na polia', recordes: [{ tipo: 'MAIOR_CARGA', carga: 65, repeticoes: 10, valor: 65 }] }],
}, { inicioEm: '2026-10-19T10:00:00Z', duracaoSegundos: 3120, comNota: true, comentario: 'Comentário fictício' });
// Só comentário geral, sem nota: com a D15 a API também marca `comObservacao` (quem vê tem ALUNO_SENSIVEL_LER).
const T2 = treino('s0000000-0000-4000-8000-000000000002', { id: BIA, nome: 'Bia Fictícia' }, '2026-10-18', { sessaoDiaSemana: 3, comObservacao: true },
  { sessaoNome: 'Pernas', comentario: 'Comentário fictício da Bia' });
const T3 = treino('s0000000-0000-4000-8000-000000000003', { id: ANA, nome: ALUNO.nome }, '2026-10-16', { seriesFeitas: 4 }, { sessaoNome: 'Peito', resultado: 'PARCIAL' });
const TODOS = [T1, T2, T3];

const FICHA: AlunoDetalhe = {
  id: ANA, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null,
  endereco: null, ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null,
  anonimizado: false, emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false, sexo: null,
};

const DIA: DiaDeTreino[] = [{
  data: '2026-10-19',
  sessoes: [{
    sessaoUid: 'sessao-costas', sessao: 'Costas', planoVersaoId: VERSAO,
    exercicios: [{
      exercicioUid: 'ex1', exercicioId: 'e1', nome: 'Remada baixa na polia',
      series: [{ id: 'x1', serieUid: 'ws', tipo: 'WS', trabalho: true, carga: 65, unidade: 'kg', repeticoes: 10, concluida: true, observacao: null }],
    }],
  }],
}];

/** A mesma regra da API: escopo, filtros de aluno, tag, recorde e observação, depois a página (0) e o tamanho. */
function pagina(busca: URLSearchParams): PaginaDeTreinosConcluidos {
  const daTag = busca.get('tagId') === TAG ? [BIA] : null;
  const filtrados = TODOS
    .filter((t) => !busca.get('alunoId') || t.aluno.id === busca.get('alunoId'))
    .filter((t) => !daTag || daTag.includes(t.aluno.id))
    .filter((t) => busca.get('comRecorde') !== 'true' || t.recordes.length > 0)
    .filter((t) => busca.get('comObservacao') !== 'true' || t.comObservacao);
  const tamanho = Number(busca.get('tamanho') ?? 20);
  const p = Number(busca.get('pagina') ?? 0);
  return {
    de: '2026-10-13', ate: '2026-10-19', totalDoPeriodo: TODOS.length, total: filtrados.length, pagina: p, tamanho,
    alunos: [{ id: ANA, nome: ALUNO.nome }, { id: BIA, nome: 'Bia Fictícia' }], itens: filtrados.slice(p * tamanho, (p + 1) * tamanho),
  };
}

async function treinador(page: Page, tema?: 'AREIA' | 'ESCURO') {
  await fixarHoje(page);
  if (tema) await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  const buscas: string[] = [];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'REGISTRO_LER'], retornoHabilitado: true })),
    'GET /painel': { corpo: PAINEL },
    'GET /recordes/semana': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 1, series: [] } },
    'GET /trocas-de-exercicio/pendentes': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, trocas: [] } },
    'GET /treinos-concluidos': (p, route) => {
      buscas.push(p.busca.toString());
      return json(route, pagina(p.busca));
    },
    'GET /tags-de-alunos': { corpo: [{ id: TAG, nome: 'Turma da manhã', cor: '#6B7280', totalAlunos: 1, versao: 1 }] },
    [`GET /alunos/${ANA}/execucoes`]: { corpo: DIA },
    [`GET /alunos/${ANA}/notas-de-exercicio`]: {
      corpo: { notas: [{ id: 'n1', planoVersaoId: VERSAO, sessaoUid: 'sessao-costas', exercicioUid: 'ex1', exercicioId: 'e1', exercicioNome: 'Remada baixa na polia', data: '2026-10-19', texto: 'Nota fictícia do aluno', vistoEm: null }], regraNotaNoTreino: null },
    },
    [`PUT /alunos/${ANA}/sessoes-concluidas/${T1.sessao.id}/notas/visto`]: (_p, route) => route.fulfill({ status: 204 }),
    [`GET /alunos/${ANA}/trocas-de-exercicio`]: { corpo: { de: '2026-10-13', ate: '2026-10-19', trocas: [] } },
    [`GET /alunos/${ANA}`]: { corpo: FICHA },
    [`GET /alunos/${ANA}/pastas`]: { corpo: [] },
    [`GET /alunos/${ANA}/pesos`]: { corpo: [] },
    [`GET /alunos/${ANA}/agua`]: { corpo: [] },
    [`GET /alunos/${ANA}/sessoes-concluidas`]: { corpo: { totalConcluidos: 0, sessoes: [] } },
    [`GET /alunos/${ANA}/recordes/semana`]: { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
  });
  return { ...api, buscas };
}

const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const linha = (page: Page, inicio: string) => page.getByRole('button', { name: new RegExp(`^${inicio}`) });

for (const largura of [390, 1280]) {
  test(`Início → "Concluídos" abre a lista com o mesmo número, filtros, registro e ficha (${largura} px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await treinador(page);
    await page.goto('/treinador');

    await page.getByRole('link', { name: /^Sessões concluídas nos últimos 7 dias, completas e parciais: 3/ }).click();
    // O treinador sem acesso total vê o bloco em "Meus": a lista abre no mesmo escopo.
    await expect(page).toHaveURL(/\/treinador\/treinos-concluidos\?meus=true$/);
    await expect(page.getByRole('heading', { name: 'Treinos concluídos dos últimos 7 dias', level: 1 })).toBeVisible();
    await expect(page.getByText('3 treinos concluídos · Só os meus alunos')).toBeVisible();
    expect(api.buscas.at(-1)).toBe('meus=true&pagina=0&tamanho=20');
    // Mais recente primeiro, com sessão, quando, duração, séries e selos.
    const nomes = await page.getByRole('list').last().getByRole('button').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
    expect(nomes.map((n) => n.split(',')[0])).toEqual([ALUNO.nome, 'Bia Fictícia', ALUNO.nome]);
    await expect(linha(page, `${ALUNO.nome}, Segunda · Costas, concluído em 19/10 às 07:52, duração 52 min, 8 de 9 séries, 1 recorde, com observação\\.`)).toBeVisible();
    await expect(page.getByText('1 recorde', { exact: true })).toBeVisible();
    await expect(page.getByText('Observação', { exact: true })).toHaveCount(2);
    await expect(linha(page, 'Bia Fictícia, Quarta · Pernas, .*, com observação\\.')).toBeVisible();
    await expect(page.getByText('Quarta · Pernas')).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);

    // Filtros: só com recorde, depois o aluno; cada um vai à API e volta à primeira página.
    await page.getByRole('button', { name: /^Só com recorde/ }).click();
    await expect(page.getByText('1 de 3 treinos concluídos · Só os meus alunos')).toBeVisible();
    expect(api.buscas.at(-1)).toBe('meus=true&comRecorde=true&pagina=0&tamanho=20');
    await page.getByRole('button', { name: /^Só com recorde/ }).click();
    await page.getByRole('button', { name: /^Aluno: Todos os alunos/ }).click();
    await page.getByRole('option', { name: /^Bia Fictícia/ }).click();
    await expect(page.getByText('1 de 3 treinos concluídos · Só os meus alunos')).toBeVisible();
    expect(api.buscas.at(-1)).toBe(`meus=true&alunoId=${BIA}&pagina=0&tamanho=20`);
    await expect(linha(page, 'Bia Fictícia, Quarta · Pernas')).toBeVisible();
    await expect(linha(page, ALUNO.nome)).toHaveCount(0);
    await page.getByRole('button', { name: /^Aluno: Bia Fictícia/ }).click();
    await page.getByRole('option', { name: /^Todos os alunos/ }).click();
    await page.getByRole('button', { name: /^Tag do aluno: Todas as tags/ }).click();
    await page.getByRole('option', { name: /^Turma da manhã/ }).click();
    await expect.poll(() => api.buscas.at(-1)).toBe(`meus=true&tagId=${TAG}&pagina=0&tamanho=20`);
    await page.getByRole('button', { name: /^Tag do aluno: Turma da manhã/ }).click();
    await page.getByRole('option', { name: /^Todas as tags/ }).click();
    await page.getByRole('button', { name: /^Só com observação/ }).click();
    await expect(page.getByText('2 de 3 treinos concluídos · Só os meus alunos')).toBeVisible();
    expect(api.buscas.at(-1)).toBe('meus=true&comObservacao=true&pagina=0&tamanho=20');

    // O registro só de leitura: recordes no topo, séries, nota e comentário do aluno, e a ficha a um toque.
    await linha(page, ALUNO.nome).click();
    const folha = page.getByRole('dialog', { name: 'Costas' });
    await expect(folha.getByText('1 recorde', { exact: true })).toBeVisible();
    await expect(folha.getByText('Maior carga · 65 kg')).toBeVisible();
    await expect(folha.getByText('Nota fictícia do aluno')).toBeVisible();
    await expect(folha.getByText('Comentário fictício')).toBeVisible();
    await expect(folha.getByRole('textbox')).toHaveCount(0);
    await folha.getByRole('link', { name: 'Abrir ficha do aluno' }).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ANA}$`));
    await expect(page.getByRole('heading', { name: ALUNO.nome, level: 1 })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('vazio no período e vazio com filtro, com "Limpar filtros"', async ({ page }) => {
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'REGISTRO_LER'], retornoHabilitado: true })),
    'GET /treinos-concluidos': (p, route) => json(route, { ...pagina(new URLSearchParams()), totalDoPeriodo: 0, total: 0, itens: [], alunos: [], pagina: Number(p.busca.get('pagina') ?? 0) }),
    'GET /tags-de-alunos': { corpo: [] },
  });
  await page.goto('/treinador/treinos-concluidos?meus=false');
  await expect(page.getByText('Nenhum treino concluído nos últimos 7 dias.')).toBeVisible();
  await page.goto('/treinador/treinos-concluidos?meus=false&recorde=1');
  await expect(page.getByText('Nenhum treino concluído com estes filtros nos últimos 7 dias.')).toBeVisible();
  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(page.getByText('Nenhum treino concluído nos últimos 7 dias.')).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('sem REGISTRO_LER a rota não abre', async ({ page }) => {
  await fixarHoje(page);
  const api = await simularApi(page, { ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES_TREINADOR, retornoHabilitado: true })), 'GET /painel': { corpo: PAINEL } });
  await page.goto('/treinador/treinos-concluidos?meus=false');
  await expect(page.getByRole('heading', { name: 'Treinos concluídos dos últimos 7 dias' })).toHaveCount(0);
  expect(api.naoTratadas.filter((r) => r.includes('/treinos-concluidos'))).toEqual([]);
});

test('retorno desligado: a tela explica, sem mensagem de erro', async ({ page }) => {
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'REGISTRO_LER'], retornoHabilitado: false })),
    'GET /treinos-concluidos': { status: 503, corpo: { status: 503, message: 'Indisponível.', codigo: 'RETORNO_INDISPONIVEL', fieldErrors: [] } },
    'GET /tags-de-alunos': { corpo: [] },
  });
  await page.goto('/treinador/treinos-concluidos?meus=false');
  await expect(page.getByText('Concluídos e recordes aparecem com o "Concluir treino" ligado.')).toBeVisible();
  await expect(page.getByText(/Não foi possível carregar/)).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

for (const largura of [390, 1280]) {
  test(`temas areia e escuro: lista e registro (${largura} px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    for (const tema of ['AREIA', 'ESCURO'] as const) {
      const api = await treinador(page, tema);
      await page.goto('/treinador/treinos-concluidos?meus=true');
      await expect(linha(page, ALUNO.nome).first()).toBeVisible();
      await page.screenshot({ path: test.info().outputPath(`lista-${tema.toLowerCase()}-${largura}.png`), fullPage: true });
      await linha(page, ALUNO.nome).first().click();
      await expect(page.getByRole('dialog', { name: 'Costas' }).getByText('Maior carga · 65 kg')).toBeVisible();
      await page.screenshot({ path: test.info().outputPath(`registro-${tema.toLowerCase()}-${largura}.png`) });
      expect(await semRolagemLateral(page)).toBe(true);
      expect(api.errosDaPagina).toEqual([]);
    }
  });
}
