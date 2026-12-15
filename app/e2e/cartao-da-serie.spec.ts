import { expect, test, type Page } from '@playwright/test';

import type { Carga, PainelAluno, RegistroEnvio, Serie } from '../src/api/tipos';
import { fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { json, simularApi } from './api-falsa';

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
  await expect(rapida(page, 6)).toHaveCount(0); // preenchido, os botões somem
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
  test(`cartão em ${largura} px: sem rolagem lateral, Editar e ✓ lado a lado com 52 px, botões rápidos dentro do cartão`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 800 });
    await abrir(page);
    await page.goto(EXERCICIO);
    const cartao = page.getByTestId('serie-ws1');
    await peso(page).fill('102,5');
    const caixa = (await cartao.boundingBox())!;
    for (const n of [6, 8]) {
      const b = (await rapida(page, n).boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(caixa.x);
      expect(b.x + b.width).toBeLessThanOrEqual(caixa.x + caixa.width);
    }
    await rapida(page, 8).click();
    await marcar(page).click();
    const e = (await editar(page).boundingBox())!;
    const c = (await marcar(page).boundingBox())!;
    expect(Math.round(e.height)).toBe(52);
    expect(Math.round(c.height)).toBe(52);
    expect(Math.abs(e.y + e.height / 2 - (c.y + c.height / 2))).toBeLessThan(2);
    expect(e.x + e.width).toBeLessThanOrEqual(c.x);
    // O resumo "102,5 kg × 8" cabe numa linha.
    const resumo = (await page.getByLabel('Série 1 feita: 102,5 kg × 8', { exact: true }).boundingBox())!;
    expect(resumo.height).toBeLessThan(40);
    const rolaDeLado = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(rolaDeLado).toBe(false);
  });
}

for (const largura of [320, 360, 412]) {
  test(`botões rápidos em ${largura} px: colados embaixo do campo de reps, na linha do "sugerido", sem pular ao preencher`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 800 });
    // Com a última carga a carga vem sugerida: o "sugerido" fica embaixo do peso.
    await abrir(page, { x1: { carga: 60, repeticoes: 7, data: '2026-10-16' } });
    await page.goto(EXERCICIO);
    const linha = page.getByTestId('legendas-da-serie-1');
    const caixaDoCampo = (await reps(page).locator('xpath=..').boundingBox())!;
    const sugerido = (await linha.getByText('sugerido', { exact: true }).boundingBox())!;
    const ultimo = (await rapida(page, 8).boundingBox())!;
    for (const n of [6, 8]) {
      const b = (await rapida(page, n).boundingBox())!;
      expect(b.y).toBeGreaterThanOrEqual(caixaDoCampo.y + caixaDoCampo.height - 1); // embaixo do campo
      expect(b.y - (caixaDoCampo.y + caixaDoCampo.height)).toBeLessThan(12); // colado nele
      expect(b.height).toBeGreaterThanOrEqual(44); // área de toque
      expect(Math.abs(b.y + b.height / 2 - (sugerido.y + sugerido.height / 2))).toBeLessThan(2); // na linha do "sugerido"
    }
    expect(Math.abs((await rapida(page, 6).boundingBox())!.x - caixaDoCampo.x)).toBeLessThan(2); // no início do campo
    expect(ultimo.x + ultimo.width).toBeLessThanOrEqual((await marcar(page).boundingBox())!.x); // não entra embaixo do ✓
    const antes = (await linha.boundingBox())!.height;
    await rapida(page, 6).click();
    await expect(rapida(page, 6)).toHaveCount(0);
    expect((await linha.boundingBox())!.height).toBe(antes); // a linha guarda a altura
    // Preenchido, a legenda volta, na mesma linha de base do "sugerido".
    const legenda = (await linha.getByText(/^(sugerido|reps)$/).nth(1).boundingBox())!;
    expect(Math.abs(legenda.y + legenda.height - (sugerido.y + sugerido.height))).toBeLessThan(1.5);
  });
}
