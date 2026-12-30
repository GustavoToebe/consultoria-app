import { expect, test, type Page } from '@playwright/test';

import type { PainelAluno, SessoesConcluidasResponse } from '../src/api/tipos';
import { fazerSerie, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, json, sessao, simularApi } from './api-falsa';

/**
 * O app aberto percebe que o dia e o plano mudaram (29/12): nada é recarregado, o relógio anda (`page.clock`) e a volta ao app
 * é o `visibilitychange` (o `AppState` da web). Dados fictícios; começa na segunda, 19/10/2026.
 */
async function abrir(page: Page, largura: number, inicio: string) {
  await page.setViewportSize({ width: largura, height: largura < 1000 ? 844 : 900 });
  await page.clock.install({ time: new Date(inicio) });
  const sessoes = [sessaoFalsa('sx', 'Segunda - Costas', 1, 2), sessaoFalsa('sy', 'Terça - Pernas', 2, 2)];
  const rotas = await sessaoDeAlunoComTreino(page, sessoes);
  const painel = (rotas['GET /aluno/painel'] as { corpo: PainelAluno }).corpo;
  const aceitar = (p: { corpo: unknown }, route: Parameters<typeof json>[0]) => {
    const lote = (p.corpo as { registros: { id: string }[] }).registros;
    return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
  };
  const api = await simularApi(page, {
    ...rotas,
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'POST /aluno/execucoes/lote': aceitar,
    'POST /aluno/sessoes-concluidas': aceitar,
    'POST /aluno/notas-de-exercicio': aceitar,
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } satisfies SessoesConcluidasResponse },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
    'GET /aluno/atualizacoes': { corpo: [] },
  });
  return { ...api, painel, sessoes };
}

const voltarAoApp = (page: Page) => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
const barra = (page: Page) => page.getByRole('region', { name: 'Treino em andamento' });

test('plano publicado com o app aberto chega na volta, e várias voltas seguidas fazem uma busca só', async ({ page }) => {
  const { pedidos, painel, sessoes, errosDaPagina } = await abrir(page, 390, '2026-10-19T12:00:00-03:00');
  const buscas = () => pedidos.filter((p) => p.caminho === '/aluno/painel').length;
  await page.goto('/aluno/treino');
  await expect(page.getByText('Segunda - Costas').first()).toBeVisible();
  const naAbertura = buscas();

  sessoes[0]!.nome = 'Segunda - Costas nova';
  painel.treino!.versaoId = 't0000000-0000-4000-8000-000000000003';
  painel.treino!.numero = 2;
  // Dentro do intervalo de um minuto: nada é baixado.
  for (let i = 0; i < 3; i++) await voltarAoApp(page);
  await page.clock.fastForward(1_000);
  expect(buscas()).toBe(naAbertura);

  await page.clock.fastForward('01:05');
  for (let i = 0; i < 3; i++) await voltarAoApp(page);
  await expect(page.getByText('Segunda - Costas nova').first()).toBeVisible();
  await page.clock.fastForward(5_000);
  expect(buscas()).toBe(naAbertura + 1);
  expect(errosDaPagina).toEqual([]);
});

test('o dia vira com o Início aberto no celular: o cartão Hoje troca de treino', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 390, '2026-10-19T23:58:00-03:00');
  await page.goto('/aluno');
  await expect(page.getByText('Segunda - Costas').first()).toBeVisible();
  await page.clock.fastForward('03:00');
  await expect(page.getByText('Terça - Pernas').first()).toBeVisible();
  await expect(page.getByText('Segunda - Costas')).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [390, 1280]) {
  test(`começar o treino no dia seguinte grava a data certa e mostra a barra (${largura})`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, largura, '2026-10-19T12:00:00-03:00');
    await page.goto('/aluno/treino');
    await expect(page.getByText('Segunda - Costas').first()).toBeVisible();
    if (largura >= 1000) await expect(page.getByText('Hoje · 19/10/2026')).toBeVisible();

    // O app fica aberto até o dia seguinte, sem recarregar.
    await page.clock.fastForward('24:00:00');
    await voltarAoApp(page);
    if (largura >= 1000) await expect(page.getByText('Hoje · 20/10/2026')).toBeVisible();
    else await page.getByRole('link', { name: /Terça - Pernas/ }).first().click();
    await page.getByRole('button', { name: 'Começar treino', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/sessao\/sy\/sye1\?data=2026-10-20$/);
    await fazerSerie(page, 1, '40', '8');

    await expect.poll(() => pedidos
      .filter((p) => p.caminho === '/aluno/execucoes/lote')
      .flatMap((p) => (p.corpo as { registros: { data: string }[] }).registros.map((r) => r.data))).toContain('2026-10-20');

    await page.getByRole('button', { name: 'Voltar', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/sessao\/sy\?data=2026-10-20$/);
    await page.getByRole('button', { name: 'Voltar', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/treino/);
    await expect(barra(page)).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}
