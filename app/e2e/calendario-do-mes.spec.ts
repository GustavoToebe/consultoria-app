import { expect, test, type Page } from '@playwright/test';

import type { SessoesConcluidasResponse } from '../src/api/tipos';
import { ALUNO, erroApi, sessao, simularApi, type RespostasApi } from './api-falsa';
import { dietaFalsa, fixarHoje, sessaoDeAlunoComTreino, SESSOES_COM_DIAS } from './aluno';
import { caixaParada } from './layoutEstavel';

/**
 * Dias de treino do aluno (plano `calendario-do-mes-18-12`): o calendário do mês no lugar do mapa anual. Hoje fixo:
 * segunda, 19/10/2026; o plano fictício tem dia fixo na segunda, quarta e sexta, de 05/10 a 01/11. Agosto de 2026 começa
 * num sábado e precisa de 6 linhas. Só dados fictícios.
 */

const VERSAO = 't0000000-0000-4000-8000-000000000002';
const conclusao = (data: string, resultado: 'COMPLETA' | 'PARCIAL', sessaoNome: string, sessaoUid = 'sa') =>
  ({ planoVersaoId: VERSAO, sessaoUid, sessaoNome, data, concluida: true, resultado, duracaoSegundos: 3000, comentario: null });

const SESSOES = [
  conclusao('2026-08-03', 'COMPLETA', 'Treino fictício A'),
  conclusao('2026-10-14', 'PARCIAL', 'Treino A | Lower 1'),
  conclusao('2026-10-16', 'COMPLETA', 'Treino fictício B', 'sb'),
  conclusao('2026-10-16', 'PARCIAL', 'Treino fictício C', 'sc'),
  conclusao('2026-10-19', 'COMPLETA', 'Treino fictício A'),
];

async function abrir(page: Page, largura: number, extra: RespostasApi = {}) {
  await page.setViewportSize({ width: largura, height: 844 });
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, SESSOES_COM_DIAS)),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'GET /aluno/dieta': { corpo: dietaFalsa(3, null) },
    'GET /aluno/atualizacao': erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: SESSOES.length, sessoes: SESSOES } satisfies SessoesConcluidasResponse },
    ...extra,
  });
  await page.goto('/aluno');
  const grade = page.getByLabel(/^Calendário de treinos:/);
  await expect(grade).toBeVisible();
  await grade.scrollIntoViewIfNeeded();
  return { ...api, grade };
}

const semRolagemDeLado = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const largura of [360, 390, 430]) {
  test(`${largura}: estados do dia, toque de 40 px ou mais, sem rolagem de lado e o dia tocado abre o Histórico`, async ({ page }) => {
    const { grade, errosDaPagina } = await abrir(page, largura);
    await expect(page.getByText('Outubro 2026', { exact: true })).toBeVisible();
    await expect(page.getByText('3 dias de treino em outubro · 2 semanas seguidas', { exact: true })).toBeVisible();
    for (const legenda of ['Fiz tudo', 'Em parte', 'Sem treino']) await expect(page.getByText(legenda, { exact: true })).toBeVisible();

    // Estados pelo nome (o desenho e o sinal ✓/◐ dizem o mesmo sem a cor).
    for (const nome of [
      '19 de outubro, treino concluído, hoje',
      '14 de outubro, treino feito em parte',
      '16 de outubro, treino concluído',
      '15 de outubro, sem treino',
      '12 de outubro, sem treino, treino previsto',
    ]) await expect(grade.getByRole('button', { name: nome, exact: true })).toBeVisible();
    // Futuro: o número apagado, sem toque (e o ponto do dia previsto).
    await expect(grade.getByLabel('21 de outubro, ainda não chegou, treino previsto', { exact: true })).toBeVisible();
    await expect(grade.getByRole('button', { name: /ainda não chegou/ })).toHaveCount(0);

    const dias = await grade.getByRole('button').all();
    expect(dias.length).toBe(19);
    for (const dia of dias) {
      const c = (await caixaParada(dia))!;
      expect(c.width).toBeGreaterThanOrEqual(40);
      expect(c.height).toBeGreaterThanOrEqual(40);
    }
    expect(await semRolagemDeLado(page)).toBe(true);
    await expect(page.getByRole('button', { name: 'Próximo mês' })).toBeDisabled();

    // Dia com dois treinos: lista os dois; "Ver no Histórico" abre a aba.
    await grade.getByRole('button', { name: '16 de outubro, treino concluído', exact: true }).click();
    await expect(page.getByText('16 de outubro · 2 treinos', { exact: true })).toBeVisible();
    await expect(page.getByText('Treino fictício B · fiz tudo', { exact: true })).toBeVisible();
    await expect(page.getByText('Treino fictício C · fiz em parte', { exact: true })).toBeVisible();
    await grade.getByRole('button', { name: '14 de outubro, treino feito em parte', exact: true }).click();
    await expect(page.getByText('14 de outubro · Treino A | Lower 1 · fiz em parte', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Ver no Histórico' }).click();
    await expect(page).toHaveURL(/\/aluno\/historico/);
    expect(errosDaPagina).toEqual([]);
  });
}

test('390: navega até o primeiro mês com treino (agosto, 6 linhas, cabe sem rolar) e volta até o mês de hoje', async ({ page }) => {
  const { grade, errosDaPagina } = await abrir(page, 390);
  const anterior = page.getByRole('button', { name: 'Mês anterior' });
  const proximo = page.getByRole('button', { name: 'Próximo mês' });
  await anterior.click();
  await expect(page.getByText('Setembro 2026', { exact: true })).toBeVisible();
  await expect(page.getByText('Nenhum treino em setembro', { exact: true })).toBeVisible();
  await anterior.click();
  await expect(page.getByText('Agosto 2026', { exact: true })).toBeVisible();
  // Mês passado: só a contagem, sem a sequência de agora.
  await expect(page.getByText('1 dia de treino em agosto', { exact: true })).toBeVisible();
  await expect(anterior).toBeDisabled();
  await expect(grade.getByRole('button', { name: '3 de agosto, treino concluído', exact: true })).toBeVisible();

  // Seis linhas: 1º/08 é sábado e 31/08 é segunda; a grade inteira cabe na janela, sem rolagem de lado.
  const caixa = (await caixaParada(grade))!;
  const primeiro = (await caixaParada(grade.getByRole('button', { name: /^1 de agosto,/ })))!;
  const ultimo = (await caixaParada(grade.getByRole('button', { name: /^31 de agosto,/ })))!;
  expect(Math.round((ultimo.y - primeiro.y) / primeiro.height)).toBe(5);
  expect(caixa.height).toBeLessThanOrEqual(844);
  expect(ultimo.y + ultimo.height).toBeLessThanOrEqual(caixa.y + caixa.height + 1);
  expect(await semRolagemDeLado(page)).toBe(true);

  await proximo.click();
  await proximo.click();
  await expect(page.getByText('Outubro 2026', { exact: true })).toBeVisible();
  await expect(proximo).toBeDisabled();
  expect(errosDaPagina).toEqual([]);
});

test('390: sem nenhum treino, só o mês de hoje (as duas setas paradas) e a frase do vazio', async ({ page }) => {
  await abrir(page, 390, { 'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } satisfies SessoesConcluidasResponse } });
  await expect(page.getByText('Nenhum treino em outubro', { exact: true })).toBeVisible();
  await expect(page.getByText('Seus treinos concluídos aparecem marcados aqui.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mês anterior' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Próximo mês' })).toBeDisabled();
});

// O 503 `RETORNO_INDISPONIVEL` desliga o retorno e o cartão some (como antes); outra falha deixa o calendário vazio.
test('390: a leitura das sessões concluídas falha e o calendário fica vazio, sem erro na tela', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 390, { 'GET /aluno/sessoes-concluidas': erroApi(500, 'Erro fictício do servidor.') });
  await expect(page.getByText('Nenhum treino em outubro', { exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});
