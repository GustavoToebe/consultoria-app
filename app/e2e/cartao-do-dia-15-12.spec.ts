import { expect, test, type Page } from '@playwright/test';

import { fixarHoje, sessaoDeAlunoComTreino, SESSOES_COM_DIAS } from './aluno';
import type { Sessao } from '../src/api/tipos';
import { ALUNO, sessao, simularApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Tela do dia de treino (pedido de 15/12, `docs/planos/chips-e-cartao-do-dia-15-12.md`): o cartão "Hoje" com o rótulo
 * da barra ("0 de 15 séries · 0 de 5 exercícios"), o "Começar/Continuar" dentro dele e o "Concluir treino" embaixo, sem
 * fundo enquanto nenhuma série foi feita; e as "Outras datas" com o esmaecido na borda quando há datas escondidas.
 * Treino e números fictícios (5 exercícios de 3 séries).
 */
const DIA = '/aluno/sessao/sa?data=2026-10-19';

// Com o "Concluir treino" ligado (a chave do retorno).
async function abrirDia(page: Page, sessoes: Sessao[] = SESSOES_COM_DIAS) {
  await fixarHoje(page);
  return simularApi(page, { ...(await sessaoDeAlunoComTreino(page, sessoes)), ...(await sessao(page, ALUNO, { retornoHabilitado: true })) });
}

for (const largura of [320, 360, 412]) {
  test(`cartão "Hoje" em ${largura} px: rótulo da barra, o começar dentro do cartão e o concluir como secundário`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 800 });
    const api = await abrirDia(page);
    await page.goto(DIA);
    const cartao = page.getByTestId('cartao').filter({ has: page.getByText('0 de 15 séries · 0 de 5 exercícios', { exact: true }) });
    await expect(cartao).toHaveCount(1);
    const comecar = cartao.getByRole('button', { name: 'Começar treino', exact: true });
    const concluir = cartao.getByRole('button', { name: 'Concluir treino', exact: true });
    await expect(comecar).toBeVisible();
    await expect(concluir).toBeVisible();
    const c = (await caixaParada(comecar))!;
    const k = (await caixaParada(concluir))!;
    const caixa = (await caixaParada(cartao))!;
    expect(k.y).toBeGreaterThan(c.y + c.height - 1); // o concluir vem embaixo
    expect(c.width).toBeGreaterThan(caixa.width * 0.8); // o começar ocupa a largura do cartão
    // Sem série feita, o concluir não tem fundo (o único com fundo é o começar).
    const fundo = await concluir.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(fundo).toBe('rgba(0, 0, 0, 0)');
    const rolaDeLado = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(rolaDeLado).toBe(false);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('nome longo no "Continuar": uma linha com reticências, o nome inteiro no nome acessível', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const sessoes = structuredClone(SESSOES_COM_DIAS);
  const longo = 'Supino reto na máquina articulada com pegada neutra (sentado)';
  sessoes[0]!.exercicios[0] = { ...sessoes[0]!.exercicios[0]!, nome: longo };
  await abrirDia(page, sessoes);
  // Começado neste aparelho: o principal vira "Continuar: <exercício>".
  await page.goto(DIA);
  await page.getByRole('button', { name: 'Começar treino', exact: true }).click();
  await page.goto(DIA);
  const continuar = page.getByRole('button', { name: `Continuar: ${longo}`, exact: true });
  await expect(continuar).toBeVisible();
  expect((await caixaParada(continuar))!.height).toBeLessThan(60);
});

test('Outras datas em 320 px: a faixa rola e esmaece a borda com datas escondidas', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await abrirDia(page);
  await page.goto(DIA);
  const datas = page.getByTestId('cartao').filter({ hasText: 'Outras datas' });
  await expect(datas.getByRole('button', { name: /, aberta agora$/ })).toBeVisible();
  await expect(datas.getByTestId(/^esmaecido-(direita|esquerda)$/).first()).toBeAttached();
});
