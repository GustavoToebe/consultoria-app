import { expect, test, type Page } from '@playwright/test';

import type { AnterioresDoPacote, PainelAluno, SessoesConcluidasResponse } from '../src/api/tipos';
import { abrirSerie, fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa, fazerSerie } from './aluno';
import { ALUNO, json, sessao, simularApi } from './api-falsa';

/**
 * Treino ao vivo (frente Engajamento, passo 0.3): a faixa com duração, volume e séries feitas, e a coluna "Anterior"
 * de cada série, vinda do pacote (sem internet). Exercício fictício da biblioteca ("x1") com três WS; relógio em
 * segunda, 19/10/2026, 12:00. Da última vez (16/10): 60 kg × 10 e 62,5 kg × 8 (a terceira WS não foi feita).
 */
const LISTA = '/aluno/sessao/sx?data=2026-10-19';
const EXERCICIO = '/aluno/sessao/sx/sxe1?data=2026-10-19';
const ANTERIORES: AnterioresDoPacote = {
  ate: '2026-10-19',
  exercicios: {
    x1: {
      data: '2026-10-16',
      series: [
        { tipo: 'WORKING', ordem: 1, carga: 60, repeticoes: 10, etapas: null },
        { tipo: 'WORKING', ordem: 2, carga: 62.5, repeticoes: 8, etapas: null },
      ],
    },
  },
};

async function abrir(page: Page, ligada: boolean) {
  await fixarHoje(page);
  const sessoes = [sessaoFalsa('sx', 'Treino curto', 1, 1)];
  sessoes[0]!.exercicios[0] = { ...sessoes[0]!.exercicios[0]!, exercicioId: 'x1', nome: 'Supino de teste' };
  const base = await sessaoDeAlunoComTreino(page, sessoes);
  const painel = (base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo;
  return simularApi(page, {
    ...base,
    ...(ligada ? await sessao(page, ALUNO, { retornoHabilitado: true }) : {}),
    'GET /aluno/painel': { corpo: { ...painel, ultimasCargas: { x1: { carga: 62.5, repeticoes: 8, data: '2026-10-16' } }, ...(ligada ? { anteriores: ANTERIORES } : {}) } },
    'POST /aluno/execucoes/lote': (p, route) => {
      const lote = (p.corpo as { registros: { id: string }[] }).registros;
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    ...(ligada ? { 'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } satisfies SessoesConcluidasResponse } } : {}),
  });
}

const peso = (page: Page, n: number) => page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true });
const reps = (page: Page, n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
const marcar = (page: Page, n: number) => fazerSerie(page, n);
const anterior = (page: Page, n: number, texto: string) => page.getByLabel(`Série ${n} da última vez: ${texto}`, { exact: true });

for (const largura of [390, 1280]) {
  test(`chave ligada (${largura} px): coluna "Anterior" do pacote e faixa com duração, volume e séries`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await abrir(page, true);
    await page.goto(EXERCICIO);

    // O "Último" fica no rodapé da série aberta (sanfona, 15/12): abre uma de cada vez e volta à 1.
    await expect(anterior(page, 1, '60 kg × 10')).toBeVisible();
    await expect(page.getByText('Último: 60 kg × 10', { exact: true })).toBeVisible();
    await abrirSerie(page, 2);
    await expect(anterior(page, 2, '62,5 kg × 8')).toBeVisible();
    // A terceira WS não foi feita da última vez: a linha fica, "Sem registro anterior".
    await abrirSerie(page, 3);
    await expect(anterior(page, 3, 'sem registro')).toBeVisible();
    await expect(page.getByTestId('rodape-da-serie-3').getByText('Sem registro anterior', { exact: true })).toBeVisible();
    await abrirSerie(page, 1);

    // O resumo ao vivo fica no topo fixo (30/11); sem "Começar treino" nem série marcada, a duração ainda não começou.
    await expect(page.getByLabel('Duração do treino: ainda não começou', { exact: true })).toBeVisible();
    await expect(page.getByText('Séries 0 de 3 feitas', { exact: true })).toBeVisible();

    await peso(page, 1).fill('60');
    await reps(page, 1).fill('10');
    await marcar(page, 1);
    await expect(page.getByText('Séries 1 de 3 feitas', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Duração do treino: menos de 1 minuto', { exact: true })).toBeVisible();

    // O relógio anda a partir da primeira série marcada.
    await page.clock.setFixedTime(new Date('2026-10-19T12:05:30-03:00'));
    await expect(page.getByLabel('Duração do treino: 5 minutos', { exact: true })).toBeVisible();
    await expect(page.getByText('5:30', { exact: true })).toBeVisible();

    await peso(page, 2).fill('62,5');
    await reps(page, 2).fill('8');
    await marcar(page, 2);
    await expect(page.getByText('Séries 2 de 3 feitas', { exact: true })).toBeVisible();

    // Na lista do dia o mesmo resumo, no lugar do "N de M séries feitas" (conta todas as marcadas, D9).
    await page.goto(LISTA);
    await expect(page.getByLabel('2 séries feitas', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Volume: 1.100 kg', { exact: true })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  // Item 1 do `docs/planos/treino-do-aluno-lacunas-cbum.md`: os botões do descanso têm alvo de toque de 44 px nas duas dimensões.
  test(`descanso: "−15", "+15" e "Pular" com pelo menos 44 × 44 px (${largura} px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 844 });
    await fixarHoje(page);
    // Dois exercícios: a última série do treino não inicia descanso (item 68).
    const sessoes = [sessaoFalsa('sx', 'Treino curto', 1, 2)];
    sessoes[0]!.exercicios[0]!.series = sessoes[0]!.exercicios[0]!.series.map((s) => ({ ...s, descansoSegundos: 60 }));
    await simularApi(page, {
      ...(await sessaoDeAlunoComTreino(page, sessoes)),
      'POST /aluno/execucoes/lote': (p, route) => {
        const lote = (p.corpo as { registros: { id: string }[] }).registros;
        return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
      },
    });
    await page.goto(EXERCICIO);
    await peso(page, 1).fill('40');
    await reps(page, 1).fill('8');
    await fazerSerie(page, 1);
    for (const nome of ['Diminuir 15 segundos', 'Aumentar 15 segundos', 'Pular descanso']) {
      const caixa = await page.getByRole('button', { name: nome, exact: true }).boundingBox();
      test.info().annotations.push({ type: 'medida', description: `${largura} px · ${nome}: ${caixa!.width.toFixed(1)} × ${caixa!.height.toFixed(1)}` });
      expect(caixa!.width).toBeGreaterThanOrEqual(44);
      expect(caixa!.height).toBeGreaterThanOrEqual(44);
    }
  });
}

test('a coluna "Anterior" aparece sem internet (vem no pacote)', async ({ page }) => {
  await abrir(page, true);
  await page.goto(LISTA);
  await expect(page.getByLabel('0 séries feitas', { exact: true })).toBeVisible();
  await page.context().setOffline(true);
  await page.getByRole('link', { name: /Supino de teste/ }).first().click();
  await expect(anterior(page, 1, '60 kg × 10')).toBeVisible();
  await page.context().setOffline(false);
});

test('chave desligada: sem faixa e sem coluna "Anterior"', async ({ page }) => {
  const api = await abrir(page, false);
  await page.goto(EXERCICIO);
  await expect(peso(page, 1)).toBeVisible();
  // Sem o "Último: …" (ou "Sem registro anterior") no rodapé da série aberta (15/12).
  await expect(page.getByLabel(/^Série \d+ da última vez: /)).toHaveCount(0);
  await expect(page.getByText(/^Último: /)).toHaveCount(0);
  await expect(page.getByLabel(/^Duração do treino/)).toHaveCount(0);
  await page.goto(LISTA);
  await expect(page.getByText('0 de 3 séries · 0 de 1 exercício', { exact: true })).toBeVisible();
  await expect(page.getByText('Duração', { exact: true })).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});
