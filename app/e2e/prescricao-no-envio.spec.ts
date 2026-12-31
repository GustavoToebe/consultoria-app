import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Locator, type Page } from '@playwright/test';

import type { Atualizacao, ConteudoDieta, ConteudoMobilidadeApi, ConteudoQuestionario, ConteudoTreino, ItemDieta, Refeicao, Serie, Sessao } from '../src/api/tipos';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID as ALUNO_DO_PLANO, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';
import { caixaParada } from './layoutEstavel';

/**
 * "Prescrição no envio" nas peças da tela do treino em leitura (decisão de 29/12, `docs/planos/prescricao-no-envio-22-12.md`):
 * no PC, os chips dos dias, a faixa da sessão, a lista e o exercício aberto ao lado; no celular e em "Ver ao lado", uma
 * coluna em que cada item abre e fecha, o primeiro aberto. A dieta, os suplementos e a mobilidade na mesma ideia. As abas com
 * a contagem, o aviso de plano mudado, o erro e o vazio. Só dados fictícios.
 */

const ID = 'e0000000-0000-4000-8000-0000000000f1';
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const MODELO: ConteudoQuestionario = {
  formato: 2, instrucoes: [],
  secoes: [{ uid: 's1', titulo: 'Rotina', perguntas: [{ id: 'obs', tipo: 'TEXTO_LONGO', rotulo: 'Quer contar mais alguma coisa ao treinador?', obrigatoria: false }] }],
};
const ATUALIZACAO: Atualizacao = {
  id: ID, pastaId: 'f0000000-0000-4000-8000-0000000000f1', alunoId: ALUNO_ID, nomeAluno: ALUNO.nome, diasParaData: 0, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null,
  questionarioVersaoNumero: 1, questionarioVersaoId: 'q0000000-0000-4000-8000-0000000000f1', questionarioNome: 'Padrão', modelo: MODELO, versao: 1,
  dataAtualizacao: '2026-12-21', fase: 'ENVIADA', enviadaEm: '2026-12-22T12:00:00Z', feedback: null,
  respostas: { obs: 'Semana fictícia.' }, resumo: { diasComTreino: 3, mediaDiasPorSemana: 0.8, pesoAnterior: null },
};

const series = (uid: string) => [
  ...[50, 70, 85].map((p, i) => ({ uid: `${uid}f${i}`, tipo: 'FEEDER', repsMin: 3, repsMax: 5, carga: { modo: 'PERCENTUAL_WS' as const, percentualMin: p, percentualMax: p === 85 ? 90 : null }, esforco: null, descansoSegundos: 90 })),
  ...[1, 2, 3].map((n) => ({ uid: `${uid}w${n}`, tipo: 'WORKING', repsMin: 8, repsMax: 12, carga: null, esforco: { rir: 0, rpe: null }, descansoSegundos: 90 })),
];
const dia = (uid: string, diaSemana: number | null, nome: string, tipo: Sessao['tipo'], quantos: number) => ({
  uid, nome, diaSemana, tipo, frequenciaSemanal: null, observacao: null, cardio: null, grupos: [],
  exercicios: Array.from({ length: quantos }, (_, i) => ({
    uid: `${uid}e${i}`, exercicioId: null, nome: `Exercício fictício ${uid} ${i + 1}`, modalidade: null, videoUrl: null, observacao: null, progressao: false, unidade: 'kg' as const, series: series(`${uid}e${i}`),
  })),
});
/** O que a pirâmide não cobre: superset, cardio, técnica, observação da série e tudo o que falta ("—"). */
const VARIADA = {
  ...dia('x1', 1, 'Mista', 'TREINO', 0),
  grupos: [{ uid: 'g1', tecnica: 'SUPERSET' as const, voltas: null, descansoAposSegundos: 60 }],
  exercicios: [
    { ...dia('x1', 1, '', 'TREINO', 1).exercicios[0], uid: 'xa', nome: 'Exercício fictício A', grupoUid: 'g1', observacao: 'Cotovelos fixos.', series: [{ uid: 'xa1', tipo: 'WORKING', repsMin: 10, repsMax: 10, carga: null, esforco: null, descansoSegundos: null, alvoExtra: 'segure 2 s embaixo' }] },
    { ...dia('x1', 1, '', 'TREINO', 1).exercicios[0], uid: 'xb', nome: 'Exercício fictício B', grupoUid: 'g1', series: [{ uid: 'xb1', tipo: null, repsMin: null, repsMax: null, carga: null, esforco: null, descansoSegundos: null }] },
    { ...dia('x1', 1, '', 'TREINO', 1).exercicios[0], uid: 'xc', nome: 'Bicicleta fictícia', modalidade: 'CARDIO' as const, series: [{ uid: 'xc1', tipo: null, repsMin: null, repsMax: null, carga: null, esforco: null, descansoSegundos: null, cardio: { duracaoMin: 50 } as Serie['cardio'] }] },
  ],
} as unknown as Sessao;
const NOMES = ['Pernas e glúteos', 'Costas e bíceps', 'Peito e ombros', 'Posteriores', 'Superiores', 'Braços', 'Corpo inteiro'];
/** `n` sessões de treino; com até cinco, dois Off no fim da semana. */
const treinoDe = (n: number): ConteudoTreino => ({
  objetivo: null, orientacoes: null,
  sessoes: [
    ...Array.from({ length: n }, (_, i) => dia(`s${i + 1}`, i + 1, NOMES[i], 'TREINO', 4 + (i % 3))),
    ...(n <= 5 ? [dia('o1', 6, 'Off ativo', 'DESCANSO_ATIVO', 0), dia('o2', 7, 'Off ativo', 'DESCANSO_ATIVO', 0)] : []),
  ],
});

const item = (uid: string, nome: string, quantidade: number, kcal: number, substitutos: string[] = []): ItemDieta => ({
  uid, alimentoId: null, nome, quantidade, unidade: 'g', kcal, proteina: 21.4, carboidrato: 30.3, gordura: 6.2, manual: true,
  ...(substitutos.length ? { substitutos: substitutos.map((n, i) => ({ alimentoId: `${uid}s${i}`, nome: n, quantidade: 100 + i * 10, unidade: 'g' as const, kcal, proteina: 1, carboidrato: 1, gordura: 1 })) as ItemDieta['substitutos'] } : null),
});
const refeicao = (uid: string, nome: string, horario: string | null, opcoes: ItemDieta[][]): Refeicao => ({
  uid, nome, horario, observacao: null, opcoes: opcoes.map((itens, i) => ({ uid: `${uid}o${i}`, rotulo: 'ABC'[i], itens })),
});
const TREINAR = [
  refeicao('r1', 'Café da manhã', '07:00', [[item('a1', 'Pão integral', 50, 320), item('a2', 'Ovo', 100, 310)]]),
  refeicao('r2', 'Almoço', '12:30', [
    [item('b1', 'Arroz branco', 120, 460, ['Batata fictícia', 'Mandioca fictícia', 'Macarrão fictício']), item('b2', 'Frango grelhado', 150, 240)],
    [item('b3', 'Peixe assado', 180, 330)]]),
  refeicao('r3', 'Jantar', '20:00', [[item('c1', 'Carne magra', 150, 293)]]),
];
const DIETA: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: 3, refeicoes: [],
  variacoes: [
    { uid: 'v1', rotulo: 'Dia de treino', dias: [1, 3, 5], refeicoes: TREINAR },
    { uid: 'v2', rotulo: 'Descanso', dias: [2, 4, 6, 7], refeicoes: [refeicao('r9', 'Refeição livre', null, [[item('d1', 'Omelete', 200, 410)]])] },
  ],
  suplementacao: [
    { uid: 'p1', nome: 'Vitamina D fictícia', dose: '10.000ui', horario: 'Primeira refeição', observacao: '2× por semana', link: null },
    { uid: 'p2', nome: 'Creatina fictícia', dose: '1g', horario: 'Primeira refeição', observacao: '', link: null },
    { uid: 'p3', nome: 'Vitamina B fictícia', dose: '100mcg', horario: 'Depois do treino', observacao: '', link: null },
  ],
  ergogenicos: [],
};
const MOBILIDADE = {
  orientacoes: null,
  secoes: ['Quadril', 'Ombros'].map((titulo, i) => ({ uid: `m${i}`, titulo, itens: [{ uid: `m${i}a`, nome: `Alongamento fictício ${i + 1}`, prescricao: i ? null : '2 séries de 30 s', videoUrl: null, observacao: i ? null : 'Quadril alinhado.' }] })),
} as ConteudoMobilidadeApi;

const resposta = (planoId: string, conteudo: unknown, atual = 1) => ({
  corpo: {
    referencia: ATUALIZACAO.enviadaEm, atual: { planoId, numero: atual },
    versao: { id: `v-${planoId}`, planoId, numero: 1, titulo: 'Plano 1', inicio: '2026-11-24', fim: '2026-12-21', publicadoEm: '2026-11-24T10:00:00Z', conteudo },
  },
});
const TODAS = [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'ATUALIZACAO_RESPONDER', 'TREINO_LER', 'TREINO_ALTERAR', 'DIETA_LER', 'ERGOGENICO_LER'];

async function abrir(page: Page, largura: number, o: { altura?: number; treino?: ConteudoTreino; dieta?: ConteudoDieta; treinoAtual?: number; erroNoTreino?: () => boolean; permissoes?: string[]; aoLado?: boolean; tema?: string } = {}) {
  await page.setViewportSize({ width: largura, height: o.altura ?? (largura >= 2560 ? 1440 : 900) });
  await page.addInitScript(([id, valor]) => localStorage.setItem(`treinos:${id}:preferencias`, valor), [TREINADOR.id, JSON.stringify({ ...(o.tema ? { tema: o.tema } : null), paineisRecolhidos: o.aoLado ? ['revisao:prescricao-ao-lado'] : [] })]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? TODAS })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /atualizacoes/${ID}`]: { corpo: ATUALIZACAO },
    [`GET /alunos/${ALUNO_ID}/atualizacoes`]: { corpo: [ATUALIZACAO] },
    [`GET /atualizacoes/${ID}/prescricao/treino`]: (_p, route) => {
      const r = o.erroNoTreino?.() ? erroApi(500, 'Erro interno.') : resposta('t1', o.treino ?? treinoDe(5), o.treinoAtual);
      return json(route, r.corpo, 'status' in r ? r.status : 200);
    },
    [`GET /atualizacoes/${ID}/prescricao/dieta`]: resposta('d1', o.dieta ?? DIETA),
    [`GET /atualizacoes/${ID}/prescricao/mobilidade`]: resposta('m1', MOBILIDADE),
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: ALUNO.nome } },
    [`GET /alunos/${ALUNO_ID}/atualizacoes/evolucao`]: { corpo: { limite: 6, atualizacoes: 1, series: [] } },
    [`GET /alunos/${ALUNO_ID}/fotos`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/avaliacoes-fisicas`]: { corpo: [] },
  });
  await page.goto(`/treinador/atualizacoes/${ID}${o.aoLado ? '' : '?aba=prescricao'}`);
  await expect(painel(page)).toBeVisible();
  return api;
}

const painel = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByTestId('prescrito') });
const dias = (page: Page) => painel(page).getByRole('tablist', { name: 'Sessões do plano' }).getByRole('tab');
const lista = (page: Page) => painel(page).getByRole('group', { name: 'Exercícios da sessão' }).getByRole('button');
const aberto = (page: Page) => page.getByTestId('inspetor-do-exercicio');
/** Nada passa da janela na horizontal nem rola por dentro do painel na vertical (as faixas de abas e chips rolam na horizontal). */
async function semEstouro(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(await page.getByTestId('prescrito').evaluate((p) => [...p.querySelectorAll('*')]
    .filter((el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1).map((el) => el.getAttribute('data-testid')))).toEqual([]);
}

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  mkdirSync(pasta, { recursive: true });
  await page.screenshot({ path: join(pasta, `${nome}.png`) });
}

for (const largura of [1280, 1366, 1920, 3440]) {
  test(`treino no PC: topo, chips, faixa da sessão, lista e o exercício aberto ao lado (${largura}px)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura);
    const p = painel(page);
    // Topo numa linha: o plano, a versão do envio, o previsto e o enviado, e o "Abrir no editor".
    const naLinha = [p.getByRole('heading', { level: 2, name: 'Plano 1', exact: true }), p.getByText('Versão 1', { exact: true }), p.getByText(/^Prevista para 21\/12.* · enviada /)];
    for (const l of naLinha) await expect(l).toBeVisible();
    const [titulo, versao] = [await caixaParada(naLinha[0]), await caixaParada(naLinha[1])];
    expect(versao!.x).toBeGreaterThan(titulo!.x + titulo!.width - 1);
    await expect(p.getByRole('button', { name: 'Abrir no editor', exact: true })).toBeVisible();
    await expect(p.getByRole('tab', { name: 'Treino (5)', exact: true })).toHaveAttribute('aria-selected', 'true');

    // Um chip por dia, com as folgas apagadas no fim; abre no primeiro dia de treino.
    await expect(dias(page)).toHaveCount(7);
    await expect(dias(page).first()).toHaveAttribute('aria-selected', 'true');
    const totais = p.getByLabel('Totais da sessão');
    for (const t of ['4 exercícios', '24 séries', '12 de trabalho']) await expect(totais.getByText(t, { exact: true })).toBeVisible();

    // A lista à esquerda e o exercício aberto à direita, na mesma altura, com as colunas da série.
    await expect(lista(page)).toHaveCount(4);
    const [esquerda, direita] = [await caixaParada(page.getByTestId('lista-de-exercicios')), await caixaParada(aberto(page))];
    expect(direita!.x).toBeGreaterThanOrEqual(esquerda!.x + esquerda!.width);
    expect(Math.abs(direita!.y - esquerda!.y)).toBeLessThanOrEqual(8);
    await expect(aberto(page).getByText('Exercício 1 de 4', { exact: true })).toBeVisible();
    if (largura >= 1920) for (const c of ['Série', 'Tipo', 'Carga', 'Reps', 'Descanso']) await expect(aberto(page).getByText(c, { exact: true }).first()).toBeVisible();
    for (const t of ['50% · 70% · 85% a 90% da WS', '3 a 5', '8 a 12', 'falha']) await expect(aberto(page)).toContainText(t);
    await expect(aberto(page).getByText('Sem instruções.', { exact: true })).toHaveCount(0);
    // Só leitura: nenhuma linha de série abre nem edita.
    await expect(aberto(page).getByRole('button')).toHaveCount(0);
    await semEstouro(page);
    await capturar(page, `treino-${largura}`);

    // Escolher outro (teclado) troca o da direita; outro dia abre no primeiro exercício dele; voltar da Dieta mantém o dia.
    await lista(page).nth(3).focus();
    await page.keyboard.press('Enter');
    await expect(aberto(page).getByText('Exercício 4 de 4', { exact: true })).toBeInViewport();
    await expect(lista(page).nth(3)).toBeFocused();
    await dias(page).nth(1).click();
    await expect(aberto(page).getByText('Exercício 1 de 5', { exact: true })).toBeVisible();
    await p.getByRole('tab', { name: /^Dieta/ }).click();
    await expect(dias(page)).toHaveCount(0);
    await p.getByRole('tab', { name: /^Treino/ }).click();
    await expect(dias(page).nth(1)).toHaveAttribute('aria-selected', 'true');
    // A folga abre e diz que não tem exercícios.
    await dias(page).nth(5).click();
    await expect(p.getByText('Dia de descanso, sem exercícios.', { exact: true })).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const [largura, aoLado] of [[390, false], [1920, true], [3440, true]] as const) {
  test(`treino em uma coluna: cada exercício abre e fecha, o primeiro aberto (${largura}px${aoLado ? ', ao lado' : ''})`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura, { aoLado });
    const p = painel(page);
    await expect(p.getByRole('heading', { level: 2, name: 'Prescrição no envio', exact: true })).toBeVisible();
    await expect(p.getByText(/^Plano 1 · Versão 1 · Prevista para 21\/12.* · enviada /)).toBeVisible();
    const cabecalho = (n: number, estado: 'Fechar' | 'Ver') => p.getByRole('button', { name: `${estado} Exercício fictício s1 ${n}`, exact: true });
    await expect(cabecalho(1, 'Fechar')).toHaveAttribute('aria-expanded', 'true');
    for (const n of [2, 3, 4]) await expect(cabecalho(n, 'Ver')).toHaveAttribute('aria-expanded', 'false');
    await expect(aberto(page)).toHaveCount(0);
    // O tipo, as séries e a carga à esquerda; as reps e o esforço à direita, na mesma linha.
    const feeder = p.getByRole('listitem').first();
    await expect(feeder).toContainText('3 séries');
    await expect(feeder).toContainText('50% · 70% · 85% a 90% da WS');
    const [linha, reps] = [await caixaParada(feeder), await caixaParada(feeder.getByText(/^3 a 5/))];
    expect(reps!.x).toBeGreaterThan(linha!.x + linha!.width / 2);
    await semEstouro(page);
    await capturar(page, `treino-${largura}${aoLado ? '-ao-lado' : ''}`);

    // Um não fecha o outro.
    await cabecalho(3, 'Ver').click();
    await expect(cabecalho(3, 'Fechar')).toBeVisible();
    await expect(cabecalho(1, 'Fechar')).toBeVisible();
    await cabecalho(1, 'Fechar').click();
    await expect(cabecalho(1, 'Ver')).toHaveAttribute('aria-expanded', 'false');
    await expect(cabecalho(3, 'Fechar')).toBeVisible();
    // Outro dia: de novo o primeiro aberto.
    await dias(page).nth(1).click();
    await expect(p.getByRole('button', { name: 'Fechar Exercício fictício s2 1', exact: true })).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280, 1920]) {
  test(`treino: superset, cardio, observação e dado que falta; semanas em abas (${largura}px)`, async ({ page }) => {
    const base = treinoDe(3);
    const treino = { ...base, sessoes: [], semanas: [{ sessoes: [dia('o0', 1, 'Off', 'DESCANSO', 0), { ...VARIADA, diaSemana: 2 }] }, { sessoes: [dia('z1', 1, 'Deload', 'TREINO', 2)] }] } as unknown as ConteudoTreino;
    const { errosDaPagina } = await abrir(page, largura, { treino, altura: 1100 });
    const p = painel(page);
    // Abre na primeira que não é folga; o grupo é só informação.
    await expect(dias(page).nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(p.getByRole('group', { name: /, 2 exercícios feitos juntos$/ })).toBeVisible();
    await expect(p.getByRole('button', { name: /^Grupo / })).toHaveCount(0);
    await expect(p.getByText('Cotovelos fixos.', { exact: true })).toBeVisible();
    await expect(p.getByText('segure 2 s embaixo', { exact: true })).toBeVisible();
    await capturar(page, `treino-misto-${largura}`);
    const ver = async (nome: string) => (largura === 390 ? p.getByRole('button', { name: `Ver ${nome}`, exact: true }) : lista(page).filter({ hasText: nome })).click();
    await ver('Exercício fictício B');
    // O que falta: "—" na coluna (tipo, carga e descanso) e nada inventado nas linhas de duas pontas. Sem repetições, "por tempo",
    // o texto da tela do treino.
    const doB = (largura === 390 ? p : aberto(page));
    await expect(doB.getByText('por tempo', { exact: true })).toBeVisible();
    await expect(doB.getByText('—', { exact: true })).toHaveCount(largura === 1920 ? 3 : 0);
    await ver('Bicicleta fictícia');
    await expect(p.getByRole('listitem').filter({ hasText: '50 min' })).toBeVisible();
    // A outra semana: as sessões dela, na primeira de treino.
    await p.getByRole('tablist', { name: 'Semanas do treino' }).getByRole('tab', { name: /Semana 2/ }).click();
    await expect(dias(page)).toHaveCount(1);
    await expect(p.getByText('Exercício fictício z1 1', { exact: true }).first()).toBeVisible();
    await semEstouro(page);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1366, 1920]) {
  test(`dieta: total do dia do editor, refeições, opções, substitutos e variações (${largura}px)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura);
    const p = painel(page);
    await p.getByRole('tab', { name: 'Dieta (2)', exact: true }).click();
    const total = p.getByTestId('total-do-dia');
    // Soma da primeira opção de cada refeição, à mão.
    const conferirTotal = async (valores: string[]) => { for (const v of valores) await expect(total).toContainText(v); };
    await conferirTotal(['1.623 kcal', 'P 107', 'C 152', 'G 31']);
    await expect(total).toContainText('Total do dia (opção A)');
    await expect(total).toContainText('Água: 3 L por dia');

    // A primeira refeição aberta; no celular cada uma abre e fecha, no PC a lista troca a da direita.
    await expect(p.getByText('Pão integral', { exact: true })).toBeVisible();
    await expect(p.getByText('Arroz branco', { exact: true })).toHaveCount(0);
    await capturar(page, `dieta-${largura}`);
    await p.getByRole('button', { name: largura === 390 ? '12:30 · Almoço, fechado' : /^Refeição 2 de 3: / }).click();
    await expect(p.getByText('Arroz branco', { exact: true })).toBeVisible();
    await expect(p.getByText('Pão integral', { exact: true })).toHaveCount(largura === 390 ? 1 : 0);
    // Os substitutos por extenso, sob o alimento.
    await expect(p.getByText(/^Pode trocar por: Batata fictícia · 100 g; Mandioca fictícia · 110 g/)).toBeVisible();
    // Opção B: troca os alimentos; o total do dia não muda.
    await p.getByRole('tablist', { name: 'Opções de 12:30 · Almoço' }).getByRole('tab').nth(1).click();
    await expect(p.getByText('Peixe assado', { exact: true })).toBeVisible();
    await expect(p.getByText('Arroz branco', { exact: true })).toHaveCount(0);
    await expect(total).toContainText('1.623 kcal');
    await semEstouro(page);

    // Variações no topo: a outra troca as refeições e o total (sem opções, sem o "(opção A)").
    await p.getByRole('tablist', { name: 'Variações da dieta' }).getByRole('tab').nth(1).click();
    await expect(p.getByText('Omelete', { exact: true })).toBeVisible();
    await conferirTotal(['410 kcal', 'P 21', 'C 30', 'G 6']);
    await expect(total).not.toContainText('opção');
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`suplementos com a unidade no padrão, medicação vazia com 0 e mobilidade por seção (${largura}px)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura);
    const p = painel(page);
    await p.getByRole('tab', { name: 'Suplementos (3)', exact: true }).click();
    await expect(p.getByRole('heading', { level: 3 })).toHaveText(['Primeira refeição', 'Depois do treino']);
    await expect(p.getByTestId('quantidade')).toHaveText(['10.000 UI', '1 g', '100 mcg']);
    await expect(p.getByText('2× por semana', { exact: true })).toBeVisible();
    await capturar(page, `suplementos-${largura}`);
    await p.getByRole('tab', { name: 'Medicação e ergogênicos (0)', exact: true }).click();
    await expect(p.getByText('Nada prescrito no envio.', { exact: true })).toBeVisible();
    await capturar(page, `medicacao-vazia-${largura}`);
    await p.getByRole('tab', { name: 'Mobilidade (2)', exact: true }).click();
    await expect(p.getByText('2 séries de 30 s', { exact: true })).toBeVisible();
    // Quem lê aqui é o próprio treinador: "Observação", nunca "Do seu treinador" (30/12).
    await expect(p.getByText('Quadril alinhado.', { exact: true })).toBeVisible();
    await expect(p.getByText('Observação', { exact: true })).toBeVisible();
    await expect(p.getByText('Do seu treinador', { exact: true })).toHaveCount(0);
    await capturar(page, `depois-treinador-mobilidade-${largura}`);
    await p.getByRole('tablist', { name: 'Seções da mobilidade' }).getByRole('tab', { name: /^Ombros/ }).click();
    await expect(p.getByText(/Alongamento fictício 2$/).first()).toBeVisible();
    // Sem prescrição escrita: "—".
    await expect(p.getByText('—', { exact: true })).toBeVisible();
    await semEstouro(page);
    await capturar(page, `mobilidade-${largura}`);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('sem permissão de medicação, a aba não aparece', async ({ page }) => {
  await abrir(page, 1280, { permissoes: TODAS.filter((c) => c !== 'ERGOGENICO_LER') });
  await expect(painel(page).getByRole('tab', { name: 'Suplementos (3)', exact: true })).toBeVisible();
  await expect(painel(page).getByRole('tab', { name: /Medicação/ })).toHaveCount(0);
});

for (const largura of [390, 1280]) {
  test(`erro da API: fica na aba, "Tentar de novo" traz o treino (${largura}px)`, async ({ page }) => {
    let falha = true;
    await abrir(page, largura, { erroNoTreino: () => falha });
    const p = painel(page);
    await expect(p.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
    await expect(p.getByRole('tab', { name: 'Dieta (2)', exact: true })).toBeVisible();
    await capturar(page, `erro-${largura}`);
    falha = false;
    await p.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(dias(page)).toHaveCount(7);
  });
}

for (const largura of [390, 1280, 1920]) {
  test(`plano alterado depois do envio: o aviso leva à versão atual (${largura}px)`, async ({ page }) => {
    await abrir(page, largura, { treinoAtual: 2, tema: 'ESCURO' });
    const p = painel(page);
    await expect(p.getByText('O plano mudou depois deste envio.', { exact: true })).toBeVisible();
    // O que se vê é a versão do envio, não a atual.
    await expect(p.getByText(/Versão 1/).first()).toBeVisible();
    await expect(dias(page)).toHaveCount(7);
    await capturar(page, `mudou-escuro-${largura}`);
    // A dieta é a mesma do envio: sem aviso.
    await p.getByRole('tab', { name: 'Dieta (2)', exact: true }).click();
    await expect(p.getByTestId('plano-mudou')).toHaveCount(0);
    await expect(p.getByText('Pão integral', { exact: true })).toBeVisible();
    await capturar(page, `dieta-escuro-${largura}`);
    await p.getByRole('tab', { name: 'Treino (5)', exact: true }).click();
    await p.getByRole('link', { name: 'Ver a versão atual', exact: true }).click();
    await expect(page).toHaveURL(/\/treinador\/treinos\/t1$/);
  });
}

test('rolar: as abas grudam e escolher um exercício traz o aberto para baixo delas (1280px)', async ({ page }) => {
  await abrir(page, 1280, { altura: 480, treino: { ...treinoDe(1), sessoes: [dia('s1', 1, 'Longa', 'TREINO', 9)] } });
  await lista(page).nth(8).scrollIntoViewIfNeeded();
  await lista(page).nth(8).click();
  const nome = aberto(page).getByText('Exercício 9 de 9', { exact: true });
  await expect(nome).toBeInViewport({ ratio: 1 });
  const abas = await caixaParada(painel(page).getByRole('tab', { name: /^Treino/ }));
  await expect(painel(page).getByRole('tab', { name: /^Treino/ })).toBeInViewport();
  expect((await caixaParada(nome))!.y).toBeGreaterThanOrEqual(abas!.y + abas!.height);
});

/** Os três temas do design: o chip do painel tem o desenho e as cores do chip das abas de sessão do editor. */
for (const tema of ['CLARO', 'ESCURO', 'AREIA']) {
  test(`o chip dos dias é o das sessões do editor (${tema.toLowerCase()})`, async ({ page }) => {
    const desenho = (chip: Locator) => chip.evaluate((el) => {
      const s = getComputedStyle(el);
      return { raio: s.borderTopLeftRadius, borda: s.borderTopWidth, corDaBorda: s.borderTopColor, fundo: s.backgroundColor, altura: s.minHeight, vao: s.columnGap, icone: el.querySelector('svg') !== null };
    });
    await page.addInitScript(([id, valor]) => localStorage.setItem(`treinos:${id}:preferencias`, valor), [TREINADOR.id, JSON.stringify({ tema })]);
    await page.setViewportSize({ width: 1280, height: 800 });
    await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR'] })),
      [`GET /alunos/${ALUNO_DO_PLANO}`]: { corpo: { id: ALUNO_DO_PLANO, nome: 'Aluna Fictícia' } },
      [`GET /alunos/${ALUNO_DO_PLANO}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
      'GET /exercicios': { corpo: BIBLIOTECA },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, planoDetalhe(false)),
    });
    await page.goto(`/treinador/treinos/${PLANO_ID}/editar`);
    const chips = page.getByRole('tablist', { name: 'Sessões do plano' }).getByTestId('chip-de-sessao');
    const [ativo, inativo] = [chips.and(page.locator('[aria-selected="true"]')), chips.and(page.locator('[aria-selected="false"]')).first()];
    const doEditor = [await desenho(ativo), await desenho(inativo)];
    await abrir(page, 1280, { tema });
    await expect(dias(page)).toHaveCount(7);
    expect([await desenho(ativo), await desenho(inativo)]).toEqual(doEditor);
    await capturar(page, `tema-${tema.toLowerCase()}`);
  });
}
