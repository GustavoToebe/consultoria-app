import { expect, test, type Locator, type Page } from '@playwright/test';

import type { DiaDeTreino, PaginaDeTreinosConcluidos, SerieFeita, TreinoConcluidoDaLista } from '../src/api/tipos';
import { PALETAS } from '../src/tema/tokens';
import { fixarHoje } from './aluno';
import { ALUNO, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Lista "Treinos concluídos" e o registro em modal (11/12, `docs/planos/treinos-concluidos-modal-11-12.md`): selos em chip na
 * cor (recordes em conquista, observação em âmbar, sem selo nada), séries verdes completas e âmbar incompletas, o modal pela
 * linha com recordes, observação, exercícios (🏆 no que teve recorde, séries em selos, nota destacada com o chip "Nota") e o
 * chip "N notas do aluno" que rola até a primeira; "Anterior"/"Próximo" e ← → na ordem e com os filtros da lista; Esc fecha;
 * "Abrir ficha do aluno"; tela cheia no celular. Tema Areia (as cores conferidas são as dele). Dados fictícios; relógio em
 * segunda, 19/10/2026.
 */
const ANA = 'a0000000-0000-4000-8000-000000000002';
const BIA = 'a0000000-0000-4000-8000-000000000003';
const VERSAO = 'v0000000-0000-4000-8000-000000000001';
const TEMA = 'AREIA' as const;
const CORES = PALETAS[TEMA].cores;

function treino(id: string, aluno: { id: string; nome: string }, data: string, extra: Partial<TreinoConcluidoDaLista>, s: Partial<TreinoConcluidoDaLista['sessao']>): TreinoConcluidoDaLista {
  return {
    aluno,
    sessao: {
      id, planoVersaoId: VERSAO, sessaoUid: 'sessao-costas', sessaoNome: 'Costas', data, concluida: true, resultado: 'COMPLETA',
      duracaoSegundos: 3120, comentario: null, nome: null, inicioEm: `${data}T10:00:00Z`, esforco: null, comNota: false, midias: 0, vistoEm: null, restrito: false, ...s,
    },
    sessaoDiaSemana: 1, seriesFeitas: 6, seriesPrevistas: 6, recordes: [], comObservacao: false, ...extra,
  };
}

// Com recorde, observação, notas em 2 exercícios e séries completas.
const N1 = treino('s0000000-0000-4000-8000-000000000011', { id: ANA, nome: ALUNO.nome }, '2026-10-19', {
  seriesFeitas: 18, seriesPrevistas: 18, comObservacao: true,
  recordes: [{ exercicioId: 'e1', exercicioNome: 'Remada baixa na polia', recordes: [{ tipo: 'MAIOR_CARGA', carga: 48, repeticoes: 11, valor: 48 }] }],
}, { esforco: 9, comNota: true, comentario: 'Observação fictícia do treino' });
// Sem recorde, sem nota e com séries incompletas.
const N2 = treino('s0000000-0000-4000-8000-000000000012', { id: BIA, nome: 'Bia Fictícia' }, '2026-10-18', { seriesFeitas: 14, seriesPrevistas: 23, sessaoDiaSemana: 7 },
  { sessaoUid: 'sessao-pernas', sessaoNome: 'Pernas', resultado: 'PARCIAL', esforco: 6 });
// Outro com recorde, para o "Só com recorde" pular o N2.
const N3 = treino('s0000000-0000-4000-8000-000000000013', { id: ANA, nome: ALUNO.nome }, '2026-10-16', {
  sessaoDiaSemana: 5, recordes: [{ exercicioId: 'e9', exercicioNome: 'Supino reto', recordes: [{ tipo: 'MAIOR_CARGA', carga: 60, repeticoes: 8, valor: 60 }] }],
}, { sessaoUid: 'sessao-peito', sessaoNome: 'Peito' });
const TODOS = [N1, N2, N3];

const serie = (id: string, tipo: string, papel: SerieFeita['papel'], carga: number, repeticoes: number, extra: Partial<SerieFeita> = {}): SerieFeita =>
  ({ id, serieUid: id, tipo, papel, trabalho: papel === 'TRABALHO', carga, unidade: 'kg', repeticoes, concluida: true, observacao: null, ...extra });
const tres = (p: string) => [serie(`${p}a`, 'Feeder', 'PREPARACAO', 20, 10), serie(`${p}b`, 'Working', 'TRABALHO', 30, 10), serie(`${p}c`, 'Back off', 'POS_TRABALHO', 25, 12)];
const exercicio = (uid: string, exercicioId: string, nome: string, series: SerieFeita[]) => ({ exercicioUid: uid, exercicioId, nome, series });

const DIAS_DA_ANA: DiaDeTreino[] = [
  {
    data: '2026-10-19',
    sessoes: [{
      sessaoUid: 'sessao-costas', sessao: 'Costas', planoVersaoId: VERSAO,
      exercicios: [
        exercicio('ex1', 'e1', 'Remada baixa na polia', [
          serie('r1', 'Feeder', 'PREPARACAO', 33.5, 5),
          serie('r2', 'Working', 'TRABALHO', 48, 11, { etapas: [{ posicao: 1, repeticoes: 7, carga: 48, situacao: 'FEITA' }, { posicao: 2, repeticoes: 4, carga: 48, situacao: 'FEITA' }] }),
          serie('r3', 'Back off', 'POS_TRABALHO', 25, 8),
        ]),
        exercicio('ex2', 'e2', 'Puxada frontal', tres('p')),
        exercicio('ex3', 'e3', 'Remada curvada', tres('c')),
        exercicio('ex4', 'e4', 'Pulldown na polia', tres('d')),
        exercicio('ex5', 'e5', 'Rosca direta', tres('f')),
      ],
    }],
  },
  { data: '2026-10-16', sessoes: [{ sessaoUid: 'sessao-peito', sessao: 'Peito', planoVersaoId: VERSAO, exercicios: [exercicio('ex9', 'e9', 'Supino reto', tres('s'))] }] },
];
const DIAS_DA_BIA: DiaDeTreino[] = [{ data: '2026-10-18', sessoes: [{ sessaoUid: 'sessao-pernas', sessao: 'Pernas', planoVersaoId: VERSAO, exercicios: [exercicio('ex7', 'e7', 'Agachamento livre', tres('a'))] }] }];
const nota = (id: string, exercicioUid: string, exercicioNome: string, texto: string) =>
  ({ id, planoVersaoId: VERSAO, sessaoUid: 'sessao-costas', exercicioUid, exercicioId: null, exercicioNome, data: '2026-10-19', texto, vistoEm: null });
const NOTAS_DA_ANA = [nota('n1', 'ex4', 'Pulldown na polia', 'Fiz em uma polia mais leve'), nota('n2', 'ex5', 'Rosca direta', 'Nota fictícia da rosca')];

function pagina(busca: URLSearchParams, todos = TODOS): PaginaDeTreinosConcluidos {
  const filtrados = todos.filter((t) => busca.get('comRecorde') !== 'true' || t.recordes.length > 0);
  return {
    de: '2026-10-13', ate: '2026-10-19', totalDoPeriodo: todos.length, total: filtrados.length, pagina: 0, tamanho: 20,
    alunos: [{ id: ANA, nome: ALUNO.nome }, { id: BIA, nome: 'Bia Fictícia' }], itens: filtrados,
  };
}

async function treinador(page: Page, extra: RespostasApi = {}) {
  await fixarHoje(page);
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, TEMA]);
  const trocas = { corpo: { de: '2026-10-13', ate: '2026-10-19', trocas: [] } };
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'REGISTRO_LER'], retornoHabilitado: true })),
    'GET /treinos-concluidos': (p, route) => json(route, pagina(p.busca)),
    'GET /tags-de-alunos': { corpo: [] },
    [`GET /alunos/${ANA}/execucoes`]: { corpo: DIAS_DA_ANA },
    [`GET /alunos/${ANA}/notas-de-exercicio`]: { corpo: { notas: NOTAS_DA_ANA, regraNotaNoTreino: null } },
    [`PUT /alunos/${ANA}/sessoes-concluidas/${N1.sessao.id}/notas/visto`]: (_p, route) => route.fulfill({ status: 204 }),
    [`GET /alunos/${ANA}/trocas-de-exercicio`]: trocas,
    [`GET /alunos/${BIA}/execucoes`]: { corpo: DIAS_DA_BIA },
    [`GET /alunos/${BIA}/notas-de-exercicio`]: { corpo: { notas: [], regraNotaNoTreino: null } },
    [`GET /alunos/${BIA}/trocas-de-exercicio`]: trocas,
    [`GET /alunos/${ANA}`]: { corpo: { id: ANA, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null, ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false, emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false, sexo: null } },
    [`GET /alunos/${ANA}/pastas`]: { corpo: [] },
    [`GET /alunos/${ANA}/pesos`]: { corpo: [] },
    [`GET /alunos/${ANA}/agua`]: { corpo: [] },
    [`GET /alunos/${ANA}/sessoes-concluidas`]: { corpo: { totalConcluidos: 0, sessoes: [] } },
    [`GET /alunos/${ANA}/recordes/semana`]: { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
    ...extra,
  });
}

const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
/** O fundo pintado mais próximo (o do chip, não o da linha). */
const fundoDe = (l: Locator) => l.evaluate((el) => {
  for (let n: HTMLElement | null = el as HTMLElement; n; n = n.parentElement) {
    const c = getComputedStyle(n).backgroundColor;
    if (c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c;
  }
  return null;
});
const linha = (page: Page, inicio: string) => page.getByRole('button', { name: new RegExp(`^${inicio}`) });
const registro = (page: Page) => page.getByRole('dialog');

for (const largura of [390, 1280]) {
  test(`lista: selos em chip na cor, sem "—" sem selo, séries verdes e âmbar (${largura} px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await treinador(page);
    await page.goto('/treinador/treinos-concluidos?meus=false');
    const ana = linha(page, `${ALUNO.nome}, Segunda · Costas`);
    const bia = linha(page, 'Bia Fictícia');
    await expect(ana).toBeVisible();

    const recorde = ana.getByText('1 recorde', { exact: true });
    await expect(recorde).toHaveCSS('color', rgb(CORES.conquista));
    await expect(recorde).toHaveCSS('font-family', /Geist_600SemiBold/);
    expect(await fundoDe(recorde)).toBe(rgb(CORES.conquistaSuave));
    const observacao = ana.getByText('Observação', { exact: true });
    await expect(observacao).toHaveCSS('color', rgb(CORES.atencao));
    expect(await fundoDe(observacao)).toBe(rgb(CORES.atencaoSuave));

    // Séries: o mesmo texto, completas em verde e incompletas em âmbar.
    await expect(ana.getByText('18 de 18 séries', { exact: true })).toHaveCSS('color', rgb(CORES.sucesso));
    await expect(bia.getByText('14 de 23 séries', { exact: true })).toHaveCSS('color', rgb(CORES.atencao));
    // Sem selo, a célula fica vazia: nenhum "—" na linha (a duração existe).
    await expect(bia.getByText('—', { exact: true })).toHaveCount(0);
    await expect(bia.getByText(/recorde|Observação/)).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('modal pela linha: números, recordes, observação, exercícios com 🏆, séries em selos e as notas destacadas (1280 px)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const api = await treinador(page);
  await page.goto('/treinador/treinos-concluidos?meus=false');
  await linha(page, ALUNO.nome).first().click();
  const modal = registro(page);
  await expect(modal).toHaveAccessibleName(`${ALUNO.nome}, Segunda · Costas · 19/10/2026`);
  // ~900 px no PC, centralizado.
  expect((await caixaParada(modal))?.width).toBe(900);
  await expect(modal.getByRole('heading', { name: ALUNO.nome, level: 2 })).toBeVisible();
  await expect(modal.getByRole('link', { name: 'Abrir ficha do aluno' })).toBeVisible();

  // Números: séries completas em verde, resultado e esforço.
  await expect(modal.getByLabel('18 de 18 séries, completas')).toBeVisible();
  await expect(modal.getByText('Fiz tudo', { exact: true })).toHaveCSS('color', rgb(CORES.sucesso));
  await expect(modal.getByText('9/10', { exact: true })).toBeVisible();
  // Recordes e observação do treino.
  await expect(modal.getByRole('heading', { name: '1 recorde', level: 3 })).toBeVisible();
  await expect(modal.getByText('Maior carga · 48 kg', { exact: true })).toHaveCSS('color', rgb(CORES.conquista));
  await expect(modal.getByText('Observação do aluno', { exact: true })).toHaveCSS('color', rgb(CORES.atencao));
  await expect(modal.getByText('Observação fictícia do treino')).toHaveCSS('color', rgb(CORES.texto));

  // Exercícios: 🏆 só no que teve recorde; as séries nos selos da Prescrição no envio (rest-pause com o total).
  const exercicios = modal.getByRole('list').last().getByRole('listitem');
  await expect(exercicios).toHaveCount(5);
  const remada = exercicios.filter({ hasText: 'Remada baixa na polia' });
  await expect(remada.getByRole('img', { name: 'Recorde neste exercício' })).toBeVisible();
  await expect(modal.getByRole('img', { name: 'Recorde neste exercício' })).toHaveCount(1);
  await expect(remada.getByTestId('selo-da-serie')).toHaveCount(3);
  await expect(remada.getByText('Working 48 kg × 7+4 = 11', { exact: true }).first()).toBeAttached();
  await expect(remada.getByText('Feeder 33,5 kg × 5', { exact: true }).first()).toBeAttached();

  // Notas em 2 exercícios: o bloco destacado e o chip "Nota" em cada um; o chip do topo rola até a primeira.
  const comNota = exercicios.filter({ hasText: 'Nota do aluno' });
  await expect(comNota).toHaveCount(2);
  for (const [nome, texto] of [['Pulldown na polia', 'Fiz em uma polia mais leve'], ['Rosca direta', 'Nota fictícia da rosca']]) {
    const cartao = exercicios.filter({ hasText: nome });
    await expect(cartao.getByText('Nota', { exact: true })).toHaveCSS('color', rgb(CORES.atencao));
    await expect(cartao.getByText('Nota do aluno', { exact: true })).toHaveCSS('color', rgb(CORES.atencao));
    await expect(cartao.getByText(texto)).toHaveCSS('color', rgb(CORES.texto));
    expect(await fundoDe(cartao.getByText(texto))).toBe(rgb(CORES.atencaoSuave));
  }
  const primeira = exercicios.filter({ hasText: 'Pulldown na polia' });
  await expect(primeira).not.toBeInViewport();
  await modal.getByRole('button', { name: '2 notas do aluno: ir para a primeira' }).click();
  await expect(primeira).toBeInViewport();
  expect(api.errosDaPagina).toEqual([]);
});

test('treino sem recorde, observação nem nota: nenhum desses blocos (1280 px)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const api = await treinador(page);
  await page.goto('/treinador/treinos-concluidos?meus=false');
  await linha(page, 'Bia Fictícia').click();
  const modal = registro(page);
  await expect(modal.getByText('Agachamento livre')).toBeVisible();
  await expect(modal.getByLabel('14 de 23 séries, incompletas')).toBeVisible();
  await expect(modal.getByText('Fiz em parte', { exact: true })).toHaveCSS('color', rgb(CORES.atencao));
  await expect(modal.getByText(/recorde/i)).toHaveCount(0);
  await expect(modal.getByRole('img', { name: 'Recorde neste exercício' })).toHaveCount(0);
  await expect(modal.getByText('Observação do aluno')).toHaveCount(0);
  await expect(modal.getByText('Nota do aluno')).toHaveCount(0);
  await expect(modal.getByText('Nota', { exact: true })).toHaveCount(0);
  await expect(modal.getByRole('button', { name: /notas? do aluno/ })).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('erro ao carregar os exercícios e treino restrito à permissão: o resto do registro continua (1280 px)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  // Sem ALUNO_SENSIVEL_LER a API manda a linha `restrito` (sem esforço, comentário nem notas); as execuções falham.
  const restrito = { ...N2, sessao: { ...N2.sessao, restrito: true } };
  const api = await treinador(page, {
    'GET /treinos-concluidos': (p, route) => json(route, pagina(p.busca, [N1, restrito, N3])),
    [`GET /alunos/${BIA}/execucoes`]: { status: 500, corpo: { status: 500, message: 'Falha.', codigo: 'ERRO_INTERNO', fieldErrors: [] } },
  });
  await page.goto('/treinador/treinos-concluidos?meus=false');
  await linha(page, 'Bia Fictícia').click();
  const modal = registro(page);
  await expect(modal).toHaveAccessibleName(/Bia Fictícia/);
  await expect(modal.getByText('Conteúdo restrito à sua permissão')).toBeVisible();
  await expect(modal.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  // Os números e o rodapé seguem; o esforço some (restrito) e não há chip de notas.
  await expect(modal.getByLabel('14 de 23 séries, incompletas')).toBeVisible();
  await expect(modal.getByText('Esforço', { exact: true })).toHaveCount(0);
  await expect(modal.getByRole('button', { name: /notas? do aluno/ })).toHaveCount(0);
  await expect(modal.getByRole('button', { name: 'Próximo treino' })).toBeEnabled();
  expect(api.errosDaPagina).toEqual([]);
});

test('Anterior/Próximo e ← → seguem a ordem e os filtros da lista; Esc fecha; "Abrir ficha do aluno" (1280 px)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const api = await treinador(page);
  await page.goto('/treinador/treinos-concluidos?meus=false');
  const modal = registro(page);

  // Sem filtro: N1 → N2 pelo botão, de volta pelo ←, adiante pela →.
  await linha(page, ALUNO.nome).first().click();
  await expect(modal).toHaveAccessibleName(/Costas/);
  await expect(modal.getByText('Treino 1 de 3', { exact: true })).toBeVisible();
  await expect(modal.getByRole('button', { name: 'Treino anterior' })).toBeDisabled();
  await modal.getByRole('button', { name: 'Próximo treino' }).click();
  await expect(modal).toHaveAccessibleName('Bia Fictícia, Domingo · Pernas · 18/10/2026');
  await expect(modal.getByText('Agachamento livre')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(modal).toHaveAccessibleName(/Costas/);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(modal).toHaveAccessibleName(/Peito/);
  await expect(modal.getByRole('button', { name: 'Próximo treino' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);

  // "Só com recorde": N1 → N3, sem passar pelo N2.
  await page.getByRole('button', { name: /^Só com recorde/ }).click();
  await expect(page.getByText('2 de 3 treinos concluídos')).toBeVisible();
  await linha(page, ALUNO.nome).first().click();
  await expect(modal.getByText('Treino 1 de 2', { exact: true })).toBeVisible();
  await modal.getByRole('button', { name: 'Próximo treino' }).click();
  await expect(modal).toHaveAccessibleName(/Sexta · Peito/);
  await expect(modal.getByText('Treino 2 de 2', { exact: true })).toBeVisible();
  await expect(modal.getByRole('button', { name: 'Próximo treino' })).toBeDisabled();

  await modal.getByRole('link', { name: 'Abrir ficha do aluno' }).click();
  await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ANA}$`));
  await expect(page.getByRole('heading', { name: ALUNO.nome, level: 1 })).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('celular: o modal ocupa a tela toda, números em duas colunas e a ficha no corpo (390 px)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const api = await treinador(page);
  await page.goto('/treinador/treinos-concluidos?meus=false');
  await linha(page, ALUNO.nome).first().click();
  const modal = registro(page);
  await expect(modal.getByText('Remada baixa na polia').first()).toBeVisible();
  const caixa = await caixaParada(modal);
  expect(caixa && [Math.round(caixa.x), Math.round(caixa.y), Math.round(caixa.width), Math.round(caixa.height)]).toEqual([0, 0, 390, 844]);
  // Duas colunas: "Início" e "Duração" lado a lado, "Séries" na linha de baixo.
  const topo = async (texto: string) => (await caixaParada(modal.getByText(texto, { exact: true }).first()))?.y ?? -1;
  expect(await topo('Início')).toBe(await topo('Duração'));
  expect(await topo('Séries')).toBeGreaterThan(await topo('Início'));
  await expect(modal.getByRole('button', { name: 'Próximo treino' })).toBeVisible();
  await modal.getByRole('link', { name: 'Abrir ficha do aluno' }).click();
  await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ANA}$`));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(api.errosDaPagina).toEqual([]);
});

test('modal: o peso de cada ponto com o nome gravado no treino (1280 px)', async ({ page }) => {
  const lado = [{ nome: 'Alavanca 1', anilhas: [{ kg: 20, quantidade: 1 }] }, { nome: 'Alavanca 2', anilhas: [{ kg: 10, quantidade: 1 }] }];
  const montagem = { aparelhoId: 'padrao-e7', apelido: 'Máquina 1', ajustes: [], esquerdo: lado, direito: lado };
  const dias: DiaDeTreino[] = [{ data: '2026-10-18', sessoes: [{ sessaoUid: 'sessao-pernas', sessao: 'Pernas', planoVersaoId: VERSAO, exercicios: [exercicio('ex7', 'e7', 'Agachamento livre', [serie('p1', 'Working', 'TRABALHO', 60, 8, { montagem })])] }] }];
  await page.setViewportSize({ width: 1280, height: 900 });
  const api = await treinador(page, { [`GET /alunos/${BIA}/execucoes`]: { corpo: dias } });
  await page.goto('/treinador/treinos-concluidos?meus=false');
  await linha(page, 'Bia Fictícia').click();
  await expect(registro(page).getByText(/^Aparelho: Máquina 1 · Cada lado: 20.kg alavanca 1 · 10.kg alavanca 2 • 60.kg de anilhas$/)).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

for (const largura of [390, 1366]) {
  test(`modal: o peso por ponto pedido ao lado do feito, e "Máquina sem esse ajuste" (${largura})`, async ({ page }) => {
    const lado = [{ nome: 'Em cima', anilhas: [{ kg: 27.5, quantidade: 1 }] }, { nome: 'Embaixo', anilhas: [{ kg: 12.5, quantidade: 1 }] }];
    const maquina = { aparelhoId: 'padrao-e7', apelido: 'Máquina 1', ajustes: [] };
    const divisaoPedida = [{ nome: 'Em cima', percentual: 70 }, { nome: 'Embaixo', percentual: 30 }];
    const dias: DiaDeTreino[] = [{ data: '2026-10-18', sessoes: [{ sessaoUid: 'sessao-pernas', sessao: 'Pernas', planoVersaoId: VERSAO, exercicios: [exercicio('ex7', 'e7', 'Agachamento na máquina', [
      serie('p1', 'Working', 'TRABALHO', 80, 8, { montagem: { ...maquina, esquerdo: lado, direito: lado }, divisaoPedida }),
      serie('p2', 'Working', 'TRABALHO', 60, 8, { montagem: { ...maquina, esquerdo: [], direito: [], semDivisao: true }, divisaoPedida }),
    ])] }] }];
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await treinador(page, { [`GET /alunos/${BIA}/execucoes`]: { corpo: dias } });
    await page.goto('/treinador/treinos-concluidos?meus=false');
    await linha(page, 'Bia Fictícia').click();
    const quadros = registro(page).getByRole('table', { name: /^Peso por ponto de cada lado, pedido e feito: / });
    await expect(quadros).toHaveCount(2);
    await expect(quadros.first().getByRole('row', { name: /^Em cima 70% · 28.kg 27,5.kg$/ })).toBeVisible();
    await expect(quadros.last().getByText('Máquina sem esse ajuste', { exact: true })).toBeVisible();
    await quadros.last().scrollIntoViewIfNeeded();
    if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/treinador-modal-pedido-e-feito-${largura}.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
  });
}
