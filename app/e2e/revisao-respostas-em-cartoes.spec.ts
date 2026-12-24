import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { Atualizacao, ConteudoQuestionario } from '../src/api/tipos';
import { ALUNO, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID, ANTERIOR, PASTA_ID, rotasDaRevisao } from './pontos-de-atencao-falsos';
import { caixaParada } from './layoutEstavel';

/**
 * Aba Respostas da revisão (`docs/planos/atualizacoes-pontos-de-atencao.md`, lote 2): o peso anterior dentro do cartão do peso e
 * a meta no da variação, os treinos do período como número, as fotos uma vez só (no Resumo; nas respostas, "Ver nas fotos ↑"),
 * as respostas em cartões numa grade sem buraco, a resposta longa na linha inteira, a nota com a barrinha, "Não se aplica" e
 * "Não respondeu" no fim, a resposta que disparou ponto de atenção marcada e a contagem ao lado do título. Uma atualização no
 * formato do questionário do Saraiva, com dados fictícios. `E2E_CAPTURAS` grava as capturas.
 */

const ID = 'e0000000-0000-4000-8000-0000000000c1';
const FOTOS = ['b0000000-0000-4000-8000-0000000000c1', 'b0000000-0000-4000-8000-0000000000c2'];
const LONGO = 'Semana corrida no trabalho, treinei menos do que queria e dormi mal duas noites seguidas por causa das viagens.';

const MODELO: ConteudoQuestionario = {
  formato: 2,
  instrucoes: [],
  secoes: [
    { uid: 's1', titulo: 'Seu envio', perguntas: [
      { id: 'data', tipo: 'DATA', rotulo: 'Data marcada', obrigatoria: true },
      { id: 'peso', tipo: 'PESO', rotulo: 'Peso (em jejum)', obrigatoria: true },
      { id: 'jejum', tipo: 'FOTOS', rotulo: 'Em jejum', obrigatoria: false, max: 2 },
      { id: 'aparelho', tipo: 'FOTOS', rotulo: 'Foto do aparelho que você usou', obrigatoria: false, max: 1 },
    ] },
    { uid: 's2', titulo: 'Alimentar', perguntas: [
      { id: 'fome', tipo: 'NOTA', rotulo: 'De 0 a 10, quanta fome você sentiu entre as refeições?', obrigatoria: true },
      { id: 'dieta', tipo: 'NOTA', rotulo: 'Quanto você seguiu a dieta?', obrigatoria: true },
      { id: 'agua', tipo: 'SIM_NAO', rotulo: 'Bebeu a água do dia?', obrigatoria: false },
      { id: 'trocar', tipo: 'SIM_NAO', rotulo: 'Quer trocar algum alimento?', obrigatoria: false },
      { id: 'qual', tipo: 'TEXTO', rotulo: 'Qual alimento?', obrigatoria: false, mostrarSe: { perguntaId: 'trocar', valores: ['sim'] } },
      { id: 'refeicao', tipo: 'TEXTO', rotulo: 'Refeição mais difícil', obrigatoria: false },
      { id: 'obs', tipo: 'TEXTO_LONGO', rotulo: 'Conte como foi a alimentação', obrigatoria: false },
      { id: 'suple', tipo: 'TEXTO', rotulo: 'Usou algum suplemento novo?', obrigatoria: false },
    ] },
    { uid: 's3', titulo: 'Feedbacks dos treinos durante esse período', perguntas: [
      { id: 'pos', tipo: 'NOTAS_POR_DIA', rotulo: 'De 0 a 10, como você se sentiu pós-treino nos dias abaixo', obrigatoria: false, dias: [1, 2, 3, 4, 5, 6] },
      { id: 'feedback', tipo: 'TEXTO_LONGO', rotulo: 'Me diz brevemente um feedback desse mês', obrigatoria: false },
      { id: 'recuperacao', tipo: 'NOTA', rotulo: 'De 0 a 10, como foi a recuperação de cada dia?', obrigatoria: false },
      { id: 'cardio', tipo: 'TEXTO', rotulo: 'Fez o cardio?', obrigatoria: false },
      { id: 'dor', tipo: 'TEXTO', rotulo: 'Sentiu alguma dor?', obrigatoria: false },
    ] },
  ],
};
const FEEDBACK = 'Mês muito bom, consegui manter a dieta quase todos os dias e senti mais força no supino e no agachamento nas últimas semanas.';

const ATUAL: Atualizacao = {
  id: ID, pastaId: PASTA_ID, alunoId: ALUNO_ID, nomeAluno: ALUNO.nome, dataAtualizacao: '2026-11-20', fase: 'ENVIADA',
  diasParaData: -2, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null, questionarioVersaoNumero: 1,
  questionarioVersaoId: 'q0000000-0000-4000-8000-0000000000c1', questionarioNome: 'Padrão', modelo: MODELO, versao: 1,
  enviadaEm: '2026-11-20T12:00:00Z', feedback: null,
  respostas: { data: '2026-11-20', peso: 80, jejum: FOTOS, fome: 3, dieta: 8, agua: true, trocar: false, refeicao: 'Jantar', obs: LONGO,
    pos: { 1: 10, 2: 10, 3: 10, 4: 10 }, feedback: FEEDBACK, recuperacao: 10, cardio: 'Sim, 3 vezes' },
  resumo: { diasComTreino: 2, mediaDiasPorSemana: 0.5, pesoAnterior: 76 },
  atencao: [{ tipo: 'NOTA_ABAIXO', perguntaId: 'fome', limiteVigente: 4, valorObservado: 3 }, { tipo: 'POUCOS_TREINOS', perguntaId: null, limiteVigente: 3, valorObservado: 2 }],
};

const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGf/9k=',
  'base64',
);

async function abrir(page: Page, largura: number, tema: 'claro' | 'escuro' | 'areia' = 'claro') {
  await page.setViewportSize({ width: largura, height: 1000 });
  if (tema !== 'claro') await page.addInitScript(([id, valor]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: valor })), [TREINADOR.id, tema.toUpperCase()]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'ATUALIZACAO_RESPONDER'], regrasAtencaoHabilitada: true })),
    ...rotasDaRevisao(ATUAL, { corpo: [ATUAL, ANTERIOR] }),
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [{ id: 'p1', data: '2026-11-20', pesoKg: 80, variacao: 4, observacao: null, metaDoPeso: 'REDUZIR' }] },
    'GET /atualizacoes/{id}/fotos/{fotoId}': (_p, route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: JPEG }),
  });
  await page.goto(`/treinador/atualizacoes/${ID}`);
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(`${ALUNO.nome} · Atualização`) })).toBeVisible();
  await expect(page.getByText('Refeição mais difícil', { exact: true })).toBeVisible();
  return api;
}

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  mkdirSync(pasta, { recursive: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(pasta, `${nome}.png`) });
}

const secao = (page: Page, titulo: string) => page.getByTestId('cartao').filter({ has: page.getByText(titulo, { exact: true }) }).last();
const cartao = (page: Page, rotulo: string) => page.getByRole('group', { name: rotulo, exact: true });

for (const largura of [390, 1280, 1920]) {
  for (const tema of ['claro', 'escuro', 'areia'] as const) {
    test(`respostas em cartões: resumo, fotos uma vez, grade sem buraco, nota com barrinha e atenção (${largura}px, ${tema})`, async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrir(page, largura, tema);
      const resumo = page.getByTestId('cartao').filter({ has: page.getByText('Resumo do período', { exact: true }) }).first();
      // Peso anterior dentro do cartão do peso; a meta no cartão da variação (a frase inteira na dica, na web).
      await expect(page.getByTestId('numero-do-resumo:Peso (kg)')).toContainText('antes: 76,0 kg');
      await expect(page.getByTestId('numero-do-resumo:Peso (kg)').getByText('80,0', { exact: true })).toBeVisible();
      await expect(page.getByTestId('numero-do-resumo:Variação (kg)').getByText('meta: reduzir', { exact: true })).toBeVisible();
      await expect(page.getByTestId('numero-do-resumo:Variação (kg)').locator('[title="Cores pela meta: reduzir o peso"]')).toHaveCount(1);
      await expect(resumo.getByText('Peso anterior', { exact: false })).toHaveCount(0);
      await expect(resumo.getByText('Cores pela meta: reduzir o peso', { exact: true })).toHaveCount(0);
      // Os treinos do período como número, âmbar por ser ponto de atenção.
      await expect(page.getByTestId('numero-do-resumo:Treinos no período')).toContainText('2');
      await expect(resumo.getByText(/treinos? registrados? no período/)).toHaveCount(0);
      // Fotos uma vez só: no Resumo, com os grupos; o grupo sem foto diz "Não respondeu"; nas respostas, só o link.
      await expect(resumo.getByText('Fotos', { exact: true })).toBeVisible();
      await expect(resumo.getByRole('img', { name: /Foto/ })).toHaveCount(2);
      await expect(resumo.getByText('Foto do aparelho que você usou', { exact: true })).toBeVisible();
      await expect(resumo.getByText('Não respondeu', { exact: true })).toBeVisible();
      const envio = secao(page, 'Seu envio');
      await expect(envio.getByRole('img')).toHaveCount(0);
      await expect(cartao(page, 'Em jejum').getByRole('link', { name: /Ver as fotos de Em jejum/ })).toHaveText('Ver nas fotos ↑');
      // O "Gerar imagem" mora no cartão Fotos da aba Evolução: o Resumo leva até lá.
      await expect(resumo.getByRole('button', { name: 'Comparar as fotos e gerar imagem na aba Evolução' })).toBeVisible();
      // Contagem num selo AO LADO do título, não na ponta direita.
      const titulo = await caixaParada(secao(page, 'Alimentar').getByText('Alimentar', { exact: true }));
      const contagem = await caixaParada(secao(page, 'Alimentar').getByText('8 perguntas', { exact: true }));
      expect(contagem!.x - (titulo!.x + titulo!.width)).toBeLessThan(40);
      // Data e peso com algarismos tabulares, na fonte do app (não a mono).
      const fonte = await cartao(page, 'Peso (em jejum)').getByText('80,0 kg', { exact: true }).evaluate((e) => getComputedStyle(e).fontFamily);
      expect(fonte).not.toMatch(/Mono/);
      // Nota: o número grande e a barrinha de 10 segmentos; a que disparou ponto de atenção tem a bandeira e a borda âmbar.
      await expect(cartao(page, 'Quanto você seguiu a dieta?').getByText('8/10', { exact: true })).toBeVisible();
      await expect(cartao(page, 'Quanto você seguiu a dieta?').getByTestId('barra-da-nota').locator(':scope > div')).toHaveCount(10);
      const fome = cartao(page, 'De 0 a 10, quanta fome você sentiu entre as refeições?');
      await expect(fome.getByLabel('Ponto de atenção')).toHaveCount(1);
      await expect(cartao(page, 'Quanto você seguiu a dieta?').getByLabel('Ponto de atenção')).toHaveCount(0);
      // "Não se aplica" e "Não respondeu" no fim da seção, apagados.
      const ordem = await secao(page, 'Alimentar').getByTestId('cartao-de-resposta').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
      expect(ordem.slice(-2)).toEqual(['Qual alimento?', 'Usou algum suplemento novo?']);
      await expect(cartao(page, 'Qual alimento?').getByText('Não se aplica', { exact: true })).toBeVisible();
      // Grade sem buraco: cada linha termina na borda direita da grade; a resposta longa ocupa a linha inteira.
      const grade = secao(page, 'Alimentar').getByTestId('grade-de-respostas');
      const g = (await caixaParada(grade))!;
      const caixas = await grade.getByTestId('cartao-de-resposta').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, nome: e.getAttribute('aria-label') }; }));
      const linhas = new Map<number, typeof caixas>();
      for (const c of caixas) linhas.set(Math.round(c.y), [...(linhas.get(Math.round(c.y)) ?? []), c]);
      for (const l of linhas.values()) expect(Math.abs(Math.max(...l.map((c) => c.x + c.w)) - (g.x + g.width))).toBeLessThan(2);
      const longo = caixas.find((c) => c.nome === 'Conte como foi a alimentação')!;
      expect(Math.abs(longo.w - g.width)).toBeLessThan(2);
      if (largura >= 1280) expect(Math.max(...[...linhas.values()].map((l) => l.length))).toBeGreaterThanOrEqual(2);
      else expect(Math.max(...[...linhas.values()].map((l) => l.length))).toBe(1);
      if (largura < 768) expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura);
      await capturar(page, `respostas-${largura}-${tema}`);
      await secao(page, 'Alimentar').scrollIntoViewIfNeeded();
      await capturar(page, `respostas-${largura}-${tema}-alimentar`);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

for (const largura of [390, 1280, 1920]) {
  test(`feedbacks dos treinos: gráfico por dia com a média, escala única com a barrinha e o feedback longo por último (${largura}px)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura);
    const s = secao(page, 'Feedbacks dos treinos durante esse período');
    await s.scrollIntoViewIfNeeded();
    // Notas por dia: uma coluna por dia, o número em cima e "Dia N" embaixo; dia sem resposta com "—"; a média ao lado.
    const grafico = cartao(page, 'De 0 a 10, como você se sentiu pós-treino nos dias abaixo').getByTestId('grafico-dos-dias');
    await expect(grafico.getByTestId('coluna-do-dia')).toHaveCount(6);
    await expect(grafico.getByTestId('coluna-do-dia').nth(0)).toContainText('10');
    await expect(grafico.getByTestId('coluna-do-dia').nth(0)).toContainText('Dia 1');
    await expect(grafico.getByTestId('coluna-do-dia').nth(4)).toContainText('—');
    await expect(grafico.getByText('média 10,0 · 4 de 6 dias', { exact: true })).toBeVisible();
    await expect(grafico).toHaveAccessibleName(/^Dia 1: 10, .*Dia 5: sem resposta, Dia 6: sem resposta\. média 10,0 · 4 de 6 dias\.$/);
    // O gráfico ocupa a linha inteira da grade.
    const g = (await caixaParada(s.getByTestId('grade-de-respostas')))!;
    const c = (await caixaParada(cartao(page, 'De 0 a 10, como você se sentiu pós-treino nos dias abaixo')))!;
    expect(Math.abs(c.width - g.width)).toBeLessThan(2);
    // Escala de resposta única: o número grande e a barrinha de 10 segmentos.
    const recuperacao = cartao(page, 'De 0 a 10, como foi a recuperação de cada dia?');
    await expect(recuperacao.getByText('10/10', { exact: true })).toBeVisible();
    await expect(recuperacao.getByTestId('barra-da-nota').locator(':scope > div')).toHaveCount(10);
    // O feedback longo depois das objetivas e antes de "Não respondeu", na linha inteira, em tamanho de leitura.
    const ordem = await s.getByTestId('cartao-de-resposta').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    expect(ordem).toEqual(['De 0 a 10, como você se sentiu pós-treino nos dias abaixo', 'De 0 a 10, como foi a recuperação de cada dia?', 'Fez o cardio?',
      'Me diz brevemente um feedback desse mês', 'Sentiu alguma dor?']);
    const f = (await caixaParada(cartao(page, 'Me diz brevemente um feedback desse mês')))!;
    expect(Math.abs(f.width - g.width)).toBeLessThan(2);
    const tamanho = await cartao(page, 'Me diz brevemente um feedback desse mês').getByText(FEEDBACK, { exact: true }).evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    expect(tamanho).toBeGreaterThanOrEqual(16);
    await expect(cartao(page, 'Sentiu alguma dor?').getByText('Não respondeu', { exact: true })).toBeVisible();
    await expect(s.getByText('5 perguntas', { exact: true })).toBeVisible();
    if (largura < 768) expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura);
    await capturar(page, `feedbacks-${largura}`);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
