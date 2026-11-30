import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { RegistroPeso } from '../src/api/tipos';
import { ALUNO, simularApi } from './api-falsa';
import { sessaoDeAluno } from './aluno';

/**
 * Rótulos dos eixos do gráfico no texto "Pequeno" (30/11): o rótulo de 11 px não desce a 10 px (`fatorDoGrafico`), e a
 * margem esquerda não encolhe, então nenhum rótulo é cortado. Gráfico de peso do Histórico do aluno, a 390 px; compara
 * com o tamanho Padrão. Capturas com `E2E_CAPTURAS`: `<base>/grafico-<tamanho>-390.png`. Só dados fictícios.
 */
const BASE = process.env.E2E_CAPTURAS;
const PESOS: RegistroPeso[] = [
  { id: 'p1', data: '2026-10-12', pesoKg: 80, variacao: null, observacao: null },
  { id: 'p2', data: '2026-10-19', pesoKg: 81.2, variacao: 1.2, observacao: null },
  { id: 'p3', data: '2026-10-26', pesoKg: 80.5, variacao: -0.7, observacao: null },
];

async function abrirGrafico(page: Page, tamanhoTexto: 'PEQUENO' | 'PADRAO') {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tamanhoTexto: t })), [ALUNO.id, tamanhoTexto] as const);
  await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/pesos': { corpo: PESOS },
    'GET /aluno/fotos/linha-do-tempo': { corpo: [] },
    'GET /aluno/avaliacoes-fisicas': { corpo: [] },
  });
  await page.goto('/aluno/historico?aba=corpo');
  await page.getByRole('tab', { name: 'Gráfico' }).click();
  const grafico = page.getByRole('img', { name: /^Gráfico de peso com 3 registros/ });
  await expect(grafico).toBeVisible();
  return grafico;
}

test('Pequeno: rótulos do eixo com 11 px, como no Padrão, e nenhum cortado a 390px', async ({ page }) => {
  const grafico = await abrirGrafico(page, 'PEQUENO');
  const rotulos = await grafico.locator('text').evaluateAll((els) => els.map((e) => {
    const t = e.getBoundingClientRect();
    return { fonte: parseFloat(getComputedStyle(e).fontSize), esquerda: t.left, direita: t.right };
  }));
  expect(rotulos.length).toBeGreaterThan(2);
  const svg = await grafico.boundingBox();
  for (const r of rotulos) {
    expect(r.fonte).toBe(11);
    expect(r.esquerda).toBeGreaterThanOrEqual(svg!.x);
    expect(r.direita).toBeLessThanOrEqual(svg!.x + svg!.width);
  }
  if (BASE) {
    fs.mkdirSync(BASE, { recursive: true });
    await grafico.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(BASE, 'grafico-pequeno-390.png') });
  }
});

test('Padrão: os mesmos 11 px (o Pequeno não destoa do Padrão)', async ({ page }) => {
  const grafico = await abrirGrafico(page, 'PADRAO');
  const fontes = await grafico.locator('text').evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
  expect(new Set(fontes)).toEqual(new Set([11]));
  if (BASE) {
    fs.mkdirSync(BASE, { recursive: true });
    await page.screenshot({ path: path.join(BASE, 'grafico-padrao-390.png') });
  }
});
