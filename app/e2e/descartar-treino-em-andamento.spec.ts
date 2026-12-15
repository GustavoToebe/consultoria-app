import { expect, test, type Page } from '@playwright/test';

import type { DiaDeTreino, RegistroEnvio, SessoesConcluidasResponse } from '../src/api/tipos';
import { dietaFalsa, fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa, fazerSerie } from './aluno';
import { ALUNO, json, sessao, simularApi } from './api-falsa';

/**
 * "Descartar treino em andamento" no Início do aluno (`docs/planos/descartar-treino-em-andamento-15-12.md`): pede
 * confirmação, tira só o andamento e as séries marcadas continuam registradas. Sem internet, a volta da conexão envia as
 * séries e o histórico do servidor não recria o andamento. Treino fictício; relógio em segunda, 19/10/2026.
 */
const EXERCICIO = '/aluno/sessao/sx/sxe1?data=2026-10-19';
const EXERCICIO_B = '/aluno/sessao/sy/sye1?data=2026-10-19';
const LISTA = '/aluno/sessao/sx?data=2026-10-19';

/** O que o servidor devolve depois de receber as séries (o histórico do dia, como no app de verdade). */
function historicoDe(enviados: RegistroEnvio[]): DiaDeTreino[] {
  const ultimos = new Map<string, RegistroEnvio>();
  for (const r of enviados) ultimos.set(r.serieUid, r);
  const feitas = [...ultimos.values()].filter((r) => r.concluida);
  if (!feitas.length) return [];
  return [{
    data: '2026-10-19',
    sessoes: [{
      sessaoUid: feitas[0]!.sessaoUid, sessao: 'Peito e tríceps', planoVersaoId: feitas[0]!.planoVersaoId,
      exercicios: [{
        exercicioUid: feitas[0]!.exercicioUid, exercicioId: feitas[0]!.exercicioId ?? 'x1', nome: 'Exercício sxe1',
        series: feitas.map((r) => ({ id: r.id, serieUid: r.serieUid, tipo: 'WS', trabalho: true, carga: r.carga, unidade: 'kg', repeticoes: r.repeticoes, concluida: r.concluida, observacao: null })),
      }],
    }],
  }];
}

async function abrir(page: Page) {
  await fixarHoje(page);
  const enviados: RegistroEnvio[] = [];
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, [sessaoFalsa('sx', 'Peito e tríceps', 1, 2), sessaoFalsa('sy', 'Costas e bíceps', 3, 2)])),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'GET /aluno/dieta': { corpo: dietaFalsa(4, null) },
    'POST /aluno/execucoes/lote': (p, route) => {
      const lote = (p.corpo as { registros: RegistroEnvio[] }).registros;
      enviados.push(...lote);
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    'GET /aluno/execucoes': (_p, route) => json(route, historicoDe(enviados)),
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } satisfies SessoesConcluidasResponse },
  });
  return { ...api, enviados };
}

const continuar = (page: Page) => page.getByRole('button', { name: 'Continuar treino: Peito e tríceps', exact: true });
const verTreino = (page: Page) => page.getByRole('button', { name: 'Ver meu treino: Peito e tríceps', exact: true });
const descartar = (page: Page, nome = 'Peito e tríceps') => page.getByRole('button', { name: `Descartar treino em andamento: ${nome}`, exact: true });
const painel = (page: Page) => page.getByRole('alertdialog', { name: 'Descartar o treino em andamento?' });
const AVISO = 'O treino deixa de ficar em andamento. As séries já marcadas continuam registradas.';

async function irAoInicio(page: Page) {
  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  await page.getByRole('link', { name: 'Início', exact: true }).click();
}

test('no cartão Hoje: confirmação, o andamento some e a série marcada continua registrada', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await fazerSerie(page, 1);
  await irAoInicio(page);
  await expect(continuar(page)).toBeVisible();
  // Cancelar não descarta.
  await descartar(page).click();
  await expect(painel(page).getByText(AVISO, { exact: true })).toBeVisible();
  await painel(page).getByText('Continuar treinando', { exact: true }).click();
  await expect(continuar(page)).toBeVisible();
  await descartar(page).click();
  await painel(page).getByRole('button', { name: 'Descartar treino', exact: true }).click();
  await expect(verTreino(page)).toBeVisible();
  await expect(continuar(page)).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Treino em andamento' })).toHaveCount(0);
  // Recarregar: o descarte ficou no aparelho; a série continua feita e nada foi desmarcado no servidor.
  await page.goto('/aluno');
  await expect(verTreino(page)).toBeVisible();
  await page.goto(LISTA);
  await expect(page.getByLabel('1 série feita', { exact: true })).toBeVisible();
  await expect.poll(() => api.enviados.length).toBeGreaterThan(0);
  expect(api.enviados.every((r) => r.concluida)).toBe(true);
  expect(api.errosDaPagina).toEqual([]);
});

test('na faixa (treino de outra divisão): descarta com confirmação', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO_B);
  await fazerSerie(page, 1);
  await irAoInicio(page);
  await expect(page.getByText('Treino em andamento', { exact: true })).toBeVisible();
  await descartar(page, 'Costas e bíceps').click();
  await painel(page).getByRole('button', { name: 'Descartar treino', exact: true }).click();
  await expect(descartar(page, 'Costas e bíceps')).toHaveCount(0);
  await expect(verTreino(page)).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('sem internet: descarta, e a volta da conexão envia a série e não recria o andamento', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await expect(page.getByRole('checkbox', { name: /^Marcar série 1 como feita/ })).toBeVisible();
  await page.context().setOffline(true);
  await fazerSerie(page, 1);
  await irAoInicio(page);
  await descartar(page).click();
  await painel(page).getByRole('button', { name: 'Descartar treino', exact: true }).click();
  await expect(verTreino(page)).toBeVisible();
  await page.context().setOffline(false);
  // A série vai ao servidor (feita) e volta no histórico dele: o Início continua sem andamento, também depois de recarregar.
  await expect.poll(() => api.enviados.filter((r) => r.concluida).length).toBeGreaterThan(0);
  await page.goto('/aluno');
  await expect(verTreino(page)).toBeVisible();
  await expect(continuar(page)).toHaveCount(0);
  expect(api.enviados.every((r) => r.concluida)).toBe(true);
  expect(api.errosDaPagina).toEqual([]);
});
