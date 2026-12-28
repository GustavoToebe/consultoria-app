import { expect, test, type Page } from '@playwright/test';

import type { Carga, PainelAluno, RegistroEnvio, Serie } from '../src/api/tipos';
import { fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { json, simularApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Cartão da série do aluno, cinco ajustes do vídeo de uso real (`docs/planos/cartao-da-serie-ajustes-14-12.md`): repetições
 * com um toque, "Editar" que salva ou cancela sem desmarcar (também sem internet) e o cartão em 320, 360 e 412 px.
 * Exercício e números fictícios.
 */
const EXERCICIO = '/aluno/sessao/sx/sxe1?data=2026-10-19';
const DE_TRABALHO: Carga = { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null };
const ws: Serie = { uid: 'ws1', tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: DE_TRABALHO, esforco: { rir: 0, rpe: null }, descansoSegundos: null };

async function abrir(page: Page, ultimasCargas: PainelAluno['ultimasCargas'] = {}) {
  await fixarHoje(page);
  const sessoes = [sessaoFalsa('sx', 'Treino curto', 1, 1)];
  sessoes[0]!.exercicios[0] = { ...sessoes[0]!.exercicios[0]!, exercicioId: 'x1', nome: 'Supino de teste', series: [ws] };
  const base = await sessaoDeAlunoComTreino(page, sessoes);
  const painel = (base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo;
  const enviados: RegistroEnvio[] = [];
  const api = await simularApi(page, {
    ...base,
    'GET /aluno/painel': { corpo: { ...painel, ultimasCargas } },
    'POST /aluno/execucoes/lote': (p, route) => {
      const lote = (p.corpo as { registros: RegistroEnvio[] }).registros;
      enviados.push(...lote);
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    'GET /aluno/execucoes': { corpo: [] },
  });
  return { ...api, enviados };
}

const peso = (page: Page) => page.getByRole('textbox', { name: 'Carga da série 1, em quilos', exact: true });
const reps = (page: Page) => page.getByRole('textbox', { name: 'Repetições da série 1', exact: true });
const marcar = (page: Page) => page.getByRole('checkbox', { name: /^Marcar série 1 como feita/ });
const rapida = (page: Page, n: number) => page.getByRole('button', { name: `Preencher ${n} repetições na série 1`, exact: true });
const editar = (page: Page) => page.getByRole('button', { name: 'Editar série 1', exact: true });

async function fazer(page: Page, kg: string, repeticoes: number) {
  await peso(page).fill(kg);
  await rapida(page, repeticoes).click();
  await marcar(page).click();
  await expect(marcar(page)).toBeChecked();
}

test('marca com o botão rápido: o toque preenche as reps sem marcar; o ✓ confirma', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await expect(page.getByText('6 a 8 reps · até a falha', { exact: true })).toBeVisible();
  await peso(page).fill('50');
  await expect(rapida(page, 6)).toBeVisible();
  await rapida(page, 8).click();
  await expect(reps(page)).toHaveValue('8');
  await expect(marcar(page)).not.toBeChecked();
  await expect(marcar(page)).toBeEnabled();
  // Os chips ficam (15/12): o que está no campo acende (aria-pressed), o outro não.
  await expect(rapida(page, 8)).toHaveAttribute('aria-pressed', 'true');
  await expect(rapida(page, 6)).not.toHaveAttribute('aria-pressed', 'true');
  await marcar(page).click();
  await expect(marcar(page)).toBeChecked();
  await expect.poll(() => api.enviados.at(-1)).toMatchObject({ serieUid: 'ws1', carga: 50, repeticoes: 8, concluida: true });
  expect(api.errosDaPagina).toEqual([]);
});

test('Editar e Salvar mantém a série feita com o valor novo; Cancelar volta ao de antes', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await fazer(page, '50', 8);
  await editar(page).click();
  await expect(marcar(page)).toHaveCount(0); // na edição não há ✓ de marcar/desmarcar
  await peso(page).fill('55');
  await page.getByRole('button', { name: 'Salvar série 1', exact: true }).click();
  await expect(marcar(page)).toBeChecked();
  await expect(page.getByLabel('Série 1 feita: 55 kg × 8', { exact: true })).toBeVisible();
  await expect.poll(() => api.enviados.at(-1)).toMatchObject({ carga: 55, concluida: true });

  await editar(page).click();
  await peso(page).fill('70');
  await page.getByRole('button', { name: 'Cancelar edição da série 1', exact: true }).click();
  await expect(marcar(page)).toBeChecked();
  await expect(page.getByLabel('Série 1 feita: 55 kg × 8', { exact: true })).toBeVisible();
  await expect.poll(() => api.enviados.at(-1)).toMatchObject({ carga: 55, repeticoes: 8, concluida: true });
  expect(api.enviados.every((r) => r.concluida)).toBe(true);
  expect(api.errosDaPagina).toEqual([]);
});

test('sem internet: editar e salvar fica na fila e vai quando a internet volta, com o mesmo id', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await fazer(page, '50', 8);
  await expect.poll(() => api.enviados.length).toBeGreaterThan(0);
  await page.context().setOffline(true);
  await editar(page).click();
  await peso(page).fill('52');
  await page.getByRole('button', { name: 'Salvar série 1', exact: true }).click();
  await expect(marcar(page)).toBeChecked();
  await expect(page.getByLabel('Série 1 feita: 52 kg × 8', { exact: true })).toBeVisible();
  await page.context().setOffline(false);
  await expect.poll(() => api.enviados.at(-1)?.carga).toBe(52);
  expect(api.enviados.at(-1)).toMatchObject({ concluida: true, repeticoes: 8 });
  expect(new Set(api.enviados.map((r) => r.id)).size).toBe(1);
  expect(api.errosDaPagina).toEqual([]);
});

for (const largura of [320, 360, 412]) {
  test(`cartão em ${largura} px: sem rolagem lateral, lápis e ✓ da linha feita lado a lado com 44 px, botões rápidos dentro do cartão`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 800 });
    await abrir(page);
    await page.goto(EXERCICIO);
    const cartao = page.getByTestId('serie-ws1');
    await peso(page).fill('102,5');
    const caixa = (await caixaParada(cartao))!;
    for (const n of [6, 8]) {
      const b = (await caixaParada(rapida(page, n)))!;
      expect(b.x).toBeGreaterThanOrEqual(caixa.x);
      expect(b.x + b.width).toBeLessThanOrEqual(caixa.x + caixa.width);
    }
    await rapida(page, 8).click();
    await marcar(page).click();
    const e = (await caixaParada(editar(page)))!;
    const c = (await caixaParada(marcar(page)))!;
    // A série feita fecha numa linha (sanfona, 15/12): o lápis e o ✓ com o alvo mínimo de 44.
    expect(Math.round(e.height)).toBe(44);
    expect(Math.round(c.height)).toBe(44);
    expect(Math.abs(e.y + e.height / 2 - (c.y + c.height / 2))).toBeLessThan(2);
    expect(e.x + e.width).toBeLessThanOrEqual(c.x);
    // O resumo "102,5 kg × 8" cabe numa linha.
    const resumo = (await caixaParada(page.getByLabel('Série 1 feita: 102,5 kg × 8', { exact: true })))!;
    expect(resumo.height).toBeLessThan(40);
    const rolaDeLado = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(rolaDeLado).toBe(false);
  });
}

for (const largura of [320, 360, 412]) {
  test(`botões rápidos em ${largura} px: no rodapé do cartão, à direita, sempre à vista e sem pular ao preencher`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 800 });
    // Com a última carga a carga vem sugerida: apagada dentro do campo (o placeholder), sem a legenda "sugerido" (saiu em 15/12).
    await abrir(page, { x1: { carga: 60, repeticoes: 7, data: '2026-10-16' } });
    await page.goto(EXERCICIO);
    await expect(peso(page)).toHaveAttribute('placeholder', '60');
    await expect(peso(page)).toHaveValue('');
    await expect(page.getByText('sugerido', { exact: true })).toHaveCount(0);
    // O placeholder das reps é o número sugerido ou o traço, nunca a palavra "reps" (que é o sufixo).
    await expect(reps(page)).toHaveAttribute('placeholder', /^(\d+|—)$/);
    const cartao = (await caixaParada(page.getByTestId('serie-ws1')))!;
    const rodape = page.getByTestId('rodape-da-serie-1');
    const caixaDoCampo = (await caixaParada(reps(page).locator('xpath=..')))!;
    for (const n of [6, 8]) {
      const b = (await caixaParada(rodape.getByRole('button', { name: `Preencher ${n} repetições na série 1`, exact: true })))!;
      expect(b.y).toBeGreaterThanOrEqual(caixaDoCampo.y + caixaDoCampo.height); // embaixo dos campos
      expect(b.x + b.width).toBeLessThanOrEqual(cartao.x + cartao.width); // dentro do cartão
      expect(b.height).toBeGreaterThanOrEqual(30); // chip de 32 px (o hitSlop leva o toque a 44)
    }
    // À direita do rodapé: o chip do 8 termina perto da borda direita do rodapé.
    const doRodape = (await caixaParada(rodape))!;
    const oito = (await caixaParada(rapida(page, 8)))!;
    expect(doRodape.x + doRodape.width - (oito.x + oito.width)).toBeLessThan(4);
    const antes = doRodape.height;
    await rapida(page, 6).click();
    await expect(reps(page)).toHaveValue('6');
    // Preenchido, os chips continuam e o do 6 acende; o rodapé não muda de altura.
    await expect(rapida(page, 6)).toHaveAttribute('aria-pressed', 'true');
    await expect(rapida(page, 8)).toBeVisible();
    expect((await caixaParada(rodape))!.height).toBe(antes);
  });
}

/** Hotfix de 28/12: o exercício livre recebe a última carga do servidor pelo uid ATUAL (`ultimasCargasLivres`). */
test('exercício livre: a última carga do servidor aparece na lista, na carga do dia, na sugestão e na série em %', async ({ page }) => {
  await fixarHoje(page);
  const sessoes = [sessaoFalsa('sx', 'Treino curto', 1, 1)];
  const emPercentual: Serie = { ...ws, uid: 'bo1', tipo: 'BACK_OFF', carga: { modo: 'PERCENTUAL_WS', percentualMin: 80, percentualMax: 80 } };
  sessoes[0]!.exercicios[0] = { ...sessoes[0]!.exercicios[0]!, exercicioId: null, nome: 'Desenvolvimento de teste', series: [ws, emPercentual] };
  const base = await sessaoDeAlunoComTreino(page, sessoes);
  const painel = (base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo;
  const api = await simularApi(page, {
    ...base,
    'GET /aluno/painel': { corpo: { ...painel, ultimasCargasLivres: { sxe1: { carga: 65, repeticoes: 7, data: '2026-10-12' } } } },
    'GET /aluno/execucoes': { corpo: [] },
  });

  await page.goto('/aluno/sessao/sx?data=2026-10-19');
  await expect(page.getByText(/^Última carga: 65 kg/)).toBeVisible();
  await page.goto(EXERCICIO);
  await expect(page.getByText(/igual a 12\/10/)).toBeVisible();
  await expect(peso(page)).toHaveAttribute('placeholder', '65');
  await expect(page.getByText(/52 kg/).first()).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});
