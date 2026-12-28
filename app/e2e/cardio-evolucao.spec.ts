import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { RegistroCardio } from '../src/api/tipos';
import { fixarHoje, sessaoComCardio, sessaoDeAlunoComTreino } from './aluno';
import { ALUNO, erroApi, json, simularApi, type Resposta, type RespostasApi } from './api-falsa';
import { esperarAssentar } from './layoutEstavel';

/**
 * Histórico do aluno › "Evolução do cardio" (`docs/planos/cardio-evolucao.md`, C2-03): totais da semana e do mês, recordes e os
 * gráficos do tipo escolhido, nas oito larguras do aceite, com vazio, erro, sem internet, um registro, muitos e o tipo sem distância.
 * API simulada, só dados fictícios; relógio em segunda, 19/10/2026. Capturas só com `E2E_CAPTURAS=<pasta fora do git>`.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const cardio = (n: number, c: Partial<RegistroCardio>): RegistroCardio => ({
  id: `c0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, data: '2026-10-19', tipo: 'CORRIDA_AO_AR_LIVRE', planoVersaoId: null, sessaoUid: null, exercicioUid: null,
  serieUid: null, exercicioId: null, duracaoSeg: 1800, distanciaM: null, inclinacao: null, nivel: null, andares: null, batimentoMedio: null, calorias: null, esforco: null,
  removido: false, alteradoNoAparelhoEm: '2026-10-19T10:00:00.000Z', ...c,
});
const CARDIOS: RegistroCardio[] = [
  cardio(1, { duracaoSeg: 1800, distanciaM: 5230 }),
  cardio(2, { data: '2026-10-14', duracaoSeg: 3900, distanciaM: 10400 }),
  cardio(3, { data: '2026-10-08', duracaoSeg: 1500, distanciaM: 4000 }),
  cardio(4, { data: '2026-09-20', duracaoSeg: 1650, distanciaM: 5000 }),
  cardio(5, { data: '2025-12-30', duracaoSeg: 3600, distanciaM: 9000 }),
  cardio(6, { data: '2026-10-12', tipo: 'BIKE', duracaoSeg: 2700, distanciaM: 18000 }),
  cardio(7, { data: '2026-10-02', tipo: 'BIKE', duracaoSeg: 1800, distanciaM: 11000 }),
  cardio(8, { data: '2026-10-10', tipo: 'ESCADA', duracaoSeg: 1200, andares: 64 }),
];
// O cartão também pede os 60 dias (a lista "Cardio"); só a busca do histórico inteiro começa em 2000.
const INTEIRO = '2000-01-01';

async function abrir(page: Page, o: { largura?: number; tema?: 'CLARO' | 'ESCURO'; graficos?: boolean; cardios?: Resposta; extras?: RespostasApi } = {}) {
  const largura = o.largura ?? 1280;
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : largura >= 2560 ? 1440 : 900 });
  await fixarHoje(page);
  await page.addInitScript(([id, tema, graficos]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema, graficos })), [ALUNO.id, o.tema ?? 'ESCURO', o.graficos ?? true] as const);
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, sessaoComCardio())),
    'GET /aluno/cardios': o.cardios ?? { corpo: CARDIOS },
    ...o.extras,
  });
  await page.goto('/aluno/historico');
  await expect(page.getByRole('heading', { name: 'Evolução do cardio' })).toBeVisible();
  return api;
}

const cartao = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Evolução do cardio', exact: true }) }).last();
const numero = (page: Page, rotulo: string | RegExp) => cartao(page).getByLabel(rotulo);

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  fs.mkdirSync(pasta, { recursive: true });
  await esperarAssentar(page, 'css:[data-testid="cartao"]');
  await cartao(page).scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(pasta, `evolucao-aluno-${nome}.png`) });
  // Janela alta só na captura do cartão: ele inteiro, sem a barra fixa do celular por cima.
  const janela = page.viewportSize()!;
  await page.setViewportSize({ ...janela, height: 3200 });
  await esperarAssentar(page, 'css:[data-testid="cartao"]');
  await cartao(page).screenshot({ path: path.join(pasta, `evolucao-aluno-${nome}-cartao.png`) });
  await page.setViewportSize(janela);
}

async function semVazarParaOsLados(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(await cartao(page).evaluate((el) => [...el.querySelectorAll('*')].filter((f) => f.getBoundingClientRect().right > el.getBoundingClientRect().right + 1).length)).toBe(0);
}

for (const largura of [360, 390, 430, 1280, 1366, 1920, 2560, 3440]) {
  for (const tema of largura === 390 || largura === 1280 ? (['CLARO', 'ESCURO'] as const) : (['ESCURO'] as const)) {
    test(`${largura} px · ${tema}: totais, recordes e gráficos do tipo mais recente`, async ({ page }) => {
      const api = await abrir(page, { largura, tema });
      const c = cartao(page);
      await expect(c.getByRole('heading', { level: 3 })).toHaveText(['Esta semana', 'Este mês', 'Recordes', 'Distância por cardio', 'Ritmo médio por cardio (min/km)']);
      await expect(numero(page, 'Corrida ao ar livre: 5,23 km. 30 min · 1 cardio')).toBeVisible();
      await expect(numero(page, 'Corrida ao ar livre: 19,63 km. 120 min · 3 cardios').or(numero(page, /^Corrida ao ar livre: 19,63 km\. .* · 3 cardios$/)).first()).toBeVisible();
      await expect(numero(page, 'Bike: 29 km. 75 min · 2 cardios').or(numero(page, /^Bike: 29 km\. .* · 2 cardios$/)).first()).toBeVisible();
      await expect(numero(page, 'Escada: 20 min. 1 cardio')).toBeVisible();
      await expect(numero(page, 'Maior distância: 10,4 km. em 14/10')).toBeVisible();
      await expect(numero(page, 'Maior tempo: 1:05:00. em 14/10')).toBeVisible();
      await expect(numero(page, 'Melhor ritmo a partir de 5 km: 5:30 min/km. em 20/09')).toBeVisible();
      await expect(numero(page, 'Melhor ritmo a partir de 10 km: 6:15 min/km. em 14/10')).toBeVisible();
      await expect(c.getByRole('button', { name: '14/10. 10,4 km' })).toBeVisible();
      await expect(c.getByRole('button', { name: '14/10: 6:15 min/km' })).toBeVisible();
      await expect(c.getByText(/batimento|bpm|caloria|kcal/i)).toHaveCount(0);
      await semVazarParaOsLados(page);
      expect(api.errosDaPagina).toEqual([]);
      expect(api.naoTratadas.filter((r) => r.includes('cardio'))).toEqual([]);
      expect(api.pedidos.filter((p) => p.caminho.endsWith('/cardios') && p.busca.get('de') === INTEIRO)).toHaveLength(1);
      await capturar(page, `${largura}-${tema.toLowerCase()}`);
    });
  }
}

for (const largura of [390, 1280]) {
  test(`${largura} px · trocar o tipo muda os recordes e os gráficos; o tipo sem distância diz por que não há gráfico`, async ({ page }) => {
    await abrir(page, { largura });
    const c = cartao(page);
    const escolher = async (de: string, para: string) => {
      await c.getByRole('button', { name: `Tipo de cardio: ${de}. Escolher.` }).click();
      await page.getByRole('option', { name: para, exact: true }).or(page.getByRole('radio', { name: para, exact: true })).first().click();
    };
    await escolher('Corrida ao ar livre', 'Bike');
    await expect(numero(page, 'Maior velocidade a partir de 10 km: 24 km/h. em 12/10')).toBeVisible();
    await expect(c.getByRole('heading', { name: 'Velocidade média por cardio (km/h)' })).toBeVisible();
    // O balão do ponto diz a data, a velocidade e a distância; as setas andam pelos pontos.
    await c.getByRole('button', { name: '12/10: 24 km/h' }).focus();
    await expect(c.getByText('24 km/h em 18 km', { exact: true })).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await expect(c.getByText('22 km/h em 11 km', { exact: true })).toBeVisible();
    await capturar(page, `${largura}-bike-balao`);
    await escolher('Bike', 'Escada');
    await expect(c.getByText('Este tipo não tem distância, então não há gráfico.')).toBeVisible();
    await expect(numero(page, 'Maior tempo: 20:00. em 10/10')).toBeVisible();
    await capturar(page, `${largura}-escada`);
  });

  test(`${largura} px · sem cardio: o cartão diz o que vai aparecer, sem corpo vazio`, async ({ page }) => {
    await abrir(page, { largura, cardios: { corpo: [] } });
    await expect(cartao(page).getByText('Os totais, os recordes e os gráficos aparecem depois do primeiro cardio registrado com tempo.')).toBeVisible();
    await expect(cartao(page).getByRole('heading', { level: 3 })).toHaveCount(0);
    await capturar(page, `${largura}-vazio`);
  });

  test(`${largura} px · erro da API: avisa que é parcial e "Tentar de novo" traz o histórico inteiro`, async ({ page }) => {
    let falhar = true;
    await abrir(page, { largura, cardios: (p, route) => {
      const e = erroApi(500, 'Erro interno.');
      if (p.busca.get('de') !== INTEIRO) return json(route, CARDIOS.slice(0, 1));
      return falhar ? json(route, e.corpo, e.status) : json(route, CARDIOS);
    } });
    const c = cartao(page);
    const tentar = c.getByRole('button', { name: 'Tentar de novo' });
    await expect(tentar).toBeVisible();
    await expect(c.getByText('Enquanto isso, os totais e os recordes contam só os cardios recentes.')).toBeVisible();
    await expect(numero(page, 'Corrida ao ar livre: 5,23 km. 30 min · 1 cardio').first()).toBeVisible();
    await capturar(page, `${largura}-erro`);
    falhar = false;
    await tentar.click();
    await expect(numero(page, 'Maior distância: 10,4 km. em 14/10')).toBeVisible();
    await expect(tentar).toHaveCount(0);
  });
}

test('sem internet: conta o que está no aparelho e diz que é parcial', async ({ page }) => {
  await abrir(page, { largura: 390, cardios: (p, route) => (p.busca.get('de') === INTEIRO ? new Promise<void>(() => {}) : json(route, CARDIOS.slice(0, 2))) });
  await expect(page.getByRole('button', { name: /^Editar cardio/ })).toHaveCount(2);
  await page.context().setOffline(true);
  const c = cartao(page);
  await expect(c.getByText('Sem internet: os totais e os recordes contam só os cardios que estão neste aparelho.')).toBeVisible();
  await expect(numero(page, 'Maior distância: 10,4 km. em 14/10')).toBeVisible();
  await expect(c.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
  await capturar(page, '390-sem-internet');
});

test('o removido no aparelho sai da conta, mesmo com a cópia do servidor', async ({ page }) => {
  await abrir(page, { largura: 1280, extras: { 'POST /aluno/cardios': (p, route) => json(route, { resultados: (p.corpo as { registros: RegistroCardio[] }).registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) }) } });
  await expect(numero(page, 'Maior distância: 10,4 km. em 14/10')).toBeVisible();
  await page.getByRole('button', { name: /^Excluir cardio: Corrida ao ar livre.*14\/10/ }).click();
  await page.getByRole('button', { name: 'Excluir cardio', exact: true }).click();
  await expect(numero(page, 'Maior distância: 9 km. em 30/12/2025')).toBeVisible();
});

test('um registro só: recordes sem gráfico e sem escolha de tipo', async ({ page }) => {
  await abrir(page, { largura: 390, cardios: { corpo: CARDIOS.slice(1, 2) } });
  const c = cartao(page);
  await expect(c.getByRole('heading', { level: 3 })).toHaveText(['Esta semana', 'Este mês', 'Recordes · Corrida ao ar livre']);
  await expect(c.getByText('Nenhum cardio nesta semana.')).toBeVisible();
  await expect(c.getByText('Os gráficos aparecem a partir de dois registros com distância.')).toBeVisible();
  await expect(c.getByRole('button', { name: /^Tipo de cardio/ })).toHaveCount(0);
  await capturar(page, '390-um');
});

test('gráficos desligados nas preferências: os números ficam e o texto diz onde religar', async ({ page }) => {
  await abrir(page, { largura: 390, graficos: false });
  await expect(numero(page, 'Maior distância: 10,4 km. em 14/10')).toBeVisible();
  await expect(cartao(page).getByRole('heading', { name: /por cardio/ })).toHaveCount(0);
  await expect(cartao(page).getByText(/gráficos/i)).toBeVisible();
});

for (const largura of [390, 1280]) {
  test(`${largura} px · muitos registros: os 30 mais recentes nos gráficos, os recordes de todos`, async ({ page }) => {
    const muitos = Array.from({ length: 80 }, (_, i) => cardio(i + 1, {
      data: new Date(Date.UTC(2026, 9, 19 - i * 2)).toISOString().slice(0, 10), tipo: 'NATACAO', duracaoSeg: 1200 + (i % 7) * 90, distanciaM: 1000 + (i % 5) * 250 + (i === 79 ? 2000 : 0),
    }));
    await abrir(page, { largura, cardios: { corpo: muitos } });
    const c = cartao(page);
    await expect(c.getByRole('heading', { name: 'Distância por cardio · 30 mais recentes' })).toBeVisible();
    await expect(c.getByRole('button', { name: /^\d\d\/\d\d\. \d+ m$/ })).toHaveCount(30);
    await expect(c.getByLabel(/^Maior distância: 4000 m\./)).toBeVisible();
    await semVazarParaOsLados(page);
    await capturar(page, `${largura}-muitos`);
  });
}
