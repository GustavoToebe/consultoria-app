import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { Atualizacao, ConteudoDieta, ConteudoMobilidadeApi, ConteudoQuestionario, ConteudoTreino, ItemDieta, Refeicao, Sessao } from '../src/api/tipos';
import { ALUNO, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * "Prescrição no envio" em cartões lado a lado (22/12, `docs/planos/prescricao-no-envio-22-12.md`): colunas pela largura,
 * folgas juntas, total do dia, opções, substitutos e variações da dieta, unidades dos suplementos, mobilidade e o aviso de que
 * o plano mudou. Só dados fictícios.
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
  secoes: ['Quadril', 'Ombros'].map((titulo, i) => ({ uid: `m${i}`, titulo, itens: [{ uid: `m${i}a`, nome: `Alongamento fictício ${i + 1}`, prescricao: '2 séries de 30 s', videoUrl: null, observacao: null }] })),
} as ConteudoMobilidadeApi;

const resposta = (planoId: string, conteudo: unknown, atual = 1) => ({
  corpo: {
    referencia: ATUALIZACAO.enviadaEm, atual: { planoId, numero: atual },
    versao: { id: `v-${planoId}`, planoId, numero: 1, titulo: 'Plano 1', inicio: '2026-11-24', fim: '2026-12-21', publicadoEm: '2026-11-24T10:00:00Z', conteudo },
  },
});
const TODAS = [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'ATUALIZACAO_RESPONDER', 'TREINO_LER', 'TREINO_ALTERAR', 'DIETA_LER', 'ERGOGENICO_LER'];

async function abrir(page: Page, largura: number, o: { altura?: number; treino?: ConteudoTreino; dieta?: ConteudoDieta; treinoAtual?: number; permissoes?: string[]; aoLado?: boolean; escuro?: boolean } = {}) {
  await page.setViewportSize({ width: largura, height: o.altura ?? (largura >= 2560 ? 1440 : 900) });
  await page.addInitScript(([id, valor]) => localStorage.setItem(`treinos:${id}:preferencias`, valor), [TREINADOR.id, JSON.stringify({ ...(o.escuro ? { tema: 'ESCURO' } : null), paineisRecolhidos: o.aoLado ? ['revisao:prescricao-ao-lado'] : [] })]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? TODAS })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /atualizacoes/${ID}`]: { corpo: ATUALIZACAO },
    [`GET /alunos/${ALUNO_ID}/atualizacoes`]: { corpo: [ATUALIZACAO] },
    [`GET /atualizacoes/${ID}/prescricao/treino`]: resposta('t1', o.treino ?? treinoDe(5), o.treinoAtual),
    [`GET /atualizacoes/${ID}/prescricao/dieta`]: resposta('d1', o.dieta ?? DIETA),
    [`GET /atualizacoes/${ID}/prescricao/mobilidade`]: resposta('m1', MOBILIDADE),
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: ALUNO.nome } },
    [`GET /alunos/${ALUNO_ID}/atualizacoes/evolucao`]: { corpo: { limite: 6, atualizacoes: 1, series: [] } },
    [`GET /alunos/${ALUNO_ID}/fotos`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/avaliacoes-fisicas`]: { corpo: [] },
  });
  await page.goto(`/treinador/atualizacoes/${ID}${o.aoLado ? '' : '?aba=prescricao'}`);
  await expect(page.getByText('Plano 1 · versão 1', { exact: true })).toBeVisible();
  return api;
}

const painel = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByText('Prescrição no envio', { exact: true }) });

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  mkdirSync(pasta, { recursive: true });
  await page.screenshot({ path: join(pasta, `${nome}.png`) });
}

/**
 * Os cartões do painel: a coluna (borda esquerda), o vão até o de cima na mesma coluna e o maior vão horizontal entre dois
 * textos seguidos da mesma linha (o "vazio interno" do pedido).
 */
const medir = (page: Page) => page.getByTestId('cartoes-do-formulario').evaluate((lista) => {
  const caixas = [...lista.querySelectorAll('[data-testid^="cartao-do-formulario-"]')].map((el) => ({ el, r: el.getBoundingClientRect() }));
  let vazio = { px: 0, onde: '' };
  for (const { el } of caixas) {
    const textos = [...el.querySelectorAll('*')].filter((n) => [...n.childNodes].some((c) => c.nodeType === 3 && c.textContent?.trim()) && getComputedStyle(n).opacity !== '0').flatMap((n) => {
      const faixa = document.createRange();
      faixa.selectNodeContents(n);
      return [...faixa.getClientRects()].filter((r) => r.width > 2 && r.height > 2).map((r) => ({ r, t: n.textContent ?? '' }));
    });
    for (const a of textos) {
      const naLinha = textos.filter((b) => b !== a && b.r.left >= a.r.right - 1 && Math.abs((b.r.top + b.r.bottom) / 2 - (a.r.top + a.r.bottom) / 2) < 8);
      const vao = naLinha.length ? Math.min(...naLinha.map((b) => b.r.left)) - a.r.right : 0;
      if (vao > vazio.px) vazio = { px: Math.round(vao), onde: a.t };
    }
  }
  const colunas = [...new Set(caixas.map((c) => Math.round(c.r.left)))].sort((a, b) => a - b);
  const vaos = colunas.flatMap((x) => {
    const naColuna = caixas.filter((c) => Math.round(c.r.left) === x).sort((a, b) => a.r.top - b.r.top);
    return naColuna.slice(1).map((c, i) => Math.round(c.r.top - naColuna[i].r.bottom));
  });
  return { colunas: colunas.length, cartoes: caixas.length, vaos: [...new Set(vaos)], vazio, estoura: document.documentElement.scrollWidth - window.innerWidth };
});

const COLUNAS: [number, number][] = [[390, 1], [1280, 2], [1366, 2], [1920, 3], [2560, 3], [3440, 4]];
for (const [largura, colunas] of COLUNAS) {
  for (const n of [3, 5, 7]) {
    test(`treino com ${n} sessões em até ${colunas} coluna(s): vão fixo e sem vazio interno (${largura}px)`, async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrir(page, largura, { treino: treinoDe(n) });
      const p = painel(page);
      await expect(p.getByRole('tab', { name: `Treino (${n})`, exact: true })).toBeVisible();
      const cartoes = n <= 5 ? n + 1 : n;
      await expect.poll(async () => (await medir(page)).colunas).toBe(Math.min(colunas, cartoes));
      const m = await medir(page);
      expect(m.cartoes).toBe(cartoes);
      for (const v of m.vaos) expect(v, JSON.stringify(m)).toBe(12);
      expect(m.vazio.px, JSON.stringify(m)).toBeLessThanOrEqual(120);
      expect(m.estoura).toBeLessThanOrEqual(0);
      const segunda = p.getByRole('button', { name: 'Segunda · Pernas e glúteos, 4 exercícios · 24 séries', exact: true });
      await expect(segunda).toBeVisible();
      if (n <= 5) await expect(p.getByTestId('dias-de-folga')).toHaveText('Off ativo: sábado e domingo');
      else await expect(p.getByTestId('dias-de-folga')).toHaveCount(0);
      if (n === 5) await capturar(page, `treino-${largura}`);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }

  test(`dieta, suplementos e mobilidade em cartões, sem vazio interno (${largura}px)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura);
    const p = painel(page);
    for (const [aba, cartoes] of [[/^Dieta/, 3], [/^Suplementos/, 2], [/^Mobilidade/, 2]] as const) {
      await p.getByRole('tab', { name: aba }).click();
      await expect.poll(async () => (await medir(page)).cartoes).toBe(cartoes);
      await expect.poll(async () => (await medir(page)).colunas).toBe(Math.min(colunas, cartoes));
      const m = await medir(page);
      for (const v of m.vaos) expect(v, JSON.stringify(m)).toBe(12);
      expect(m.vazio.px, JSON.stringify(m)).toBeLessThanOrEqual(120);
      expect(m.estoura).toBeLessThanOrEqual(0);
      await capturar(page, `${String(aba).replace(/\W/g, '').toLowerCase()}-${largura}`);
    }
    await expect(p.getByText('2 séries de 30 s', { exact: true }).first()).toBeVisible();
    if (largura >= 1920) {
      // "Ver ao lado" e "Abrir" (só leitura na dieta) com a mesma largura, na mesma linha.
      await p.getByRole('tab', { name: /^Dieta/ }).click();
      const [ver, abrirPlano] = await Promise.all(['Ver a prescrição ao lado das respostas', 'Abrir'].map((name) => caixaParada(p.getByRole('button', { name, exact: true }).locator(':scope > *').first())));
      expect([abrirPlano!.width, abrirPlano!.y]).toEqual([ver!.width, ver!.y]);
    }
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1920]) {
  test(`dieta: total do dia do editor, opções, substitutos e variações (${largura}px)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura);
    const p = painel(page);
    await p.getByRole('tab', { name: 'Dieta (2)', exact: true }).click();
    const total = p.getByTestId('total-do-dia');
    // Soma da primeira opção de cada refeição, à mão; a igualdade com `totalDoDia` (o editor) está em `prescritoDaAtualizacao.test.ts`.
    const conferirTotal = async (valores: string[]) => { for (const v of valores) await expect(total).toContainText(v); };
    await conferirTotal(['1.623 kcal', 'P 107', 'C 152', 'G 31']);
    await expect(total).toContainText('Total do dia (opção A)');
    await expect(total).toContainText('Água: 3 L por dia');

    // Opção A | B no próprio cartão: troca os alimentos e a kcal do cabeçalho; o total do dia não muda.
    const almoco = p.getByRole('button', { name: /^Almoço, 12:30, / });
    await expect(almoco).toContainText('700 kcal');
    await p.getByRole('radio', { name: 'B', exact: true }).click();
    await expect(almoco).toContainText('330 kcal');
    await expect(p.getByText('Peixe assado', { exact: true })).toBeVisible();
    await expect(p.getByText('Arroz branco', { exact: true })).toHaveCount(0);
    await expect(total).toContainText('1.623 kcal');
    await p.getByRole('radio', { name: 'A', exact: true }).click();

    // Substitutos no popover, pelo teclado também: Esc fecha e devolve o foco.
    const substitutos = p.getByRole('button', { name: '3 substitutos de Arroz branco', exact: true });
    await substitutos.click();
    const popover = page.getByRole('dialog', { name: 'Substitutos de Arroz branco' });
    await expect(popover.getByText('Mandioca fictícia · 110 g', { exact: true })).toBeVisible();
    await capturar(page, `substitutos-${largura}`);
    await page.keyboard.press('Escape');
    await expect(popover).toHaveCount(0);
    await expect(substitutos).toBeFocused();

    // Variações no topo: a outra troca as refeições e o total (sem opções, sem o "(opção A)").
    await p.getByRole('radiogroup', { name: 'Variação da dieta' }).getByRole('radio', { name: /^Descanso · / }).click();
    await expect(p.getByText('Omelete', { exact: true })).toBeVisible();
    await expect(p.getByText('Pão integral', { exact: true })).toHaveCount(0);
    await conferirTotal(['410 kcal', 'P 21', 'C 30', 'G 6']);
    await expect(total).not.toContainText('opção');
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('suplementos com a unidade no padrão e a observação; medicação vazia continua visível', async ({ page }) => {
  await abrir(page, 1280);
  const p = painel(page);
  await p.getByRole('tab', { name: 'Suplementos (3)', exact: true }).click();
  await expect(p.getByTestId('quantidade')).toHaveText(['10.000 UI', '1 g', '100 mcg']);
  await expect(p.getByText('2× por semana', { exact: true })).toBeVisible();
  await p.getByRole('tab', { name: 'Medicação e ergogênicos (0)', exact: true }).click();
  await expect(p.getByText('Nada prescrito no envio.', { exact: true })).toBeVisible();
});

test('sem permissão de medicação, a aba não aparece', async ({ page }) => {
  await abrir(page, 1280, { permissoes: TODAS.filter((c) => c !== 'ERGOGENICO_LER') });
  await expect(painel(page).getByRole('tab')).toHaveCount(4);
  await expect(painel(page).getByRole('tab', { name: /Medicação/ })).toHaveCount(0);
});

for (const largura of [390, 1920]) {
  test(`plano alterado depois do envio: o aviso leva à versão atual (${largura}px)`, async ({ page }) => {
    await abrir(page, largura, { treinoAtual: 2, escuro: true });
    const p = painel(page);
    await expect(p.getByText('O plano mudou depois deste envio.', { exact: true })).toBeVisible();
    await capturar(page, `mudou-escuro-${largura}`);
    // A dieta é a mesma do envio: sem aviso.
    await p.getByRole('tab', { name: 'Dieta (2)', exact: true }).click();
    await expect(p.getByTestId('plano-mudou')).toHaveCount(0);
    await capturar(page, `dieta-escuro-${largura}`);
    await p.getByRole('tab', { name: 'Treino (5)', exact: true }).click();
    await p.getByRole('link', { name: 'Ver a versão atual', exact: true }).click();
    await expect(page).toHaveURL(/\/treinador\/treinos\/t1$/);
  });
}

test('os atalhos só aparecem quando os cartões passam da altura da janela', async ({ page }) => {
  await abrir(page, 2560, { altura: 1440 });
  const atalhos = painel(page).getByRole('group', { name: 'Ir para o dia' });
  await expect(painel(page).getByRole('button', { name: /^Segunda · / })).toBeVisible();
  await expect(atalhos).toHaveCount(0);
  await page.setViewportSize({ width: 2560, height: 500 });
  await expect(atalhos.getByRole('button')).toHaveCount(5);
});

for (const largura of [1920, 3440]) {
  test(`"Ver ao lado": os mesmos cartões em uma coluna (${largura}px)`, async ({ page }) => {
    await abrir(page, largura, { treino: treinoDe(7), aoLado: true });
    await expect.poll(async () => (await medir(page)).cartoes).toBe(7);
    const m = await medir(page);
    expect(m.colunas).toBe(1);
    expect(m.vazio.px, JSON.stringify(m)).toBeLessThanOrEqual(120);
    await capturar(page, `ao-lado-${largura}`);
  });
}
