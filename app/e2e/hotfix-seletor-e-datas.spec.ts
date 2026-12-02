import { expect, test, type Locator, type Page } from '@playwright/test';

import { AVISO_PRIMEIRA_VEZ_EM_PLACAS } from '../src/dominio/cargaEmPlacas';
import { capturar, diaComExercicio, EXERCICIO_LEG, LEG, LISTA_DO_DIA, prepararAluno, semRolagemHorizontal, serieFeita } from './placasDoAluno';

/**
 * Hotfix de 02/12 (visto no celular): o seletor "kg | Placas" fica sempre com as duas opções lado a lado, na mesma largura e no
 * mesmo lugar em kg e em Placas (com e sem peso informado), com o "placa de 5 kg · Ajustar" e o aviso da primeira vez abaixo
 * dele; e as "Outras datas" da tela do dia viram uma grade de 3 por linha, todos os botões do mesmo tamanho, sem a seta.
 * Mede no navegador em 360 e 390, claro e escuro. API simulada, só dados fictícios; relógio em 19/10/2026.
 * Capturas só com `E2E_CAPTURAS=<pasta fora do git>` (prefixo em `E2E_PREFIXO`, padrão `depois`).
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PREFIXO = process.env.E2E_PREFIXO ?? 'depois';
const modo = (page: Page) => page.getByRole('radiogroup', { name: 'Registrar a carga de Leg press em' });
const caixa = async (l: Locator) => {
  const c = await l.boundingBox();
  if (!c) throw new Error('elemento sem caixa');
  return c;
};

/** A trilha e as duas opções: lado a lado (mesmo y), mesma largura, e a trilha inteira. */
async function medirSeletor(page: Page) {
  const grupo = modo(page);
  const [trilha, kg, emPlacas] = await Promise.all([caixa(grupo), caixa(grupo.getByRole('radio', { name: 'kg' })), caixa(grupo.getByRole('radio', { name: 'Placas' }))]);
  expect.soft(Math.abs(kg.y - emPlacas.y), 'as duas opções na mesma linha').toBeLessThanOrEqual(1);
  expect.soft(Math.abs(kg.width - emPlacas.width), 'as duas opções com a mesma largura').toBeLessThanOrEqual(1);
  expect.soft(emPlacas.x, '"Placas" à direita de "kg"').toBeGreaterThan(kg.x + kg.width - 1);
  return { x: Math.round(trilha.x), y: Math.round(trilha.y), largura: Math.round(trilha.width), altura: Math.round(trilha.height), opcao: Math.round(kg.width) };
}

/** 5 datas em 3 + 2, todas do mesmo tamanho, cada uma só com o ícone do estado (sem a seta ">"). */
async function medirGrade(datas: Locator) {
  const todas = await datas.all();
  const caixas = await Promise.all(todas.map(caixa));
  type Caixa = (typeof caixas)[number];
  const [d1, d2, d3, d4, d5] = caixas as [Caixa, Caixa, Caixa, Caixa, Caixa];
  for (const c of caixas) {
    expect.soft(Math.abs(c.width - d1.width), 'mesma largura').toBeLessThanOrEqual(1);
    expect.soft(Math.abs(c.height - d1.height), 'mesma altura').toBeLessThanOrEqual(1);
  }
  expect.soft(Math.abs(d1.y - d2.y)).toBeLessThanOrEqual(1);
  expect.soft(Math.abs(d1.y - d3.y)).toBeLessThanOrEqual(1);
  expect.soft(d4.y).toBeGreaterThan(d1.y + d1.height - 1);
  expect.soft(Math.abs(d4.y - d5.y)).toBeLessThanOrEqual(1);
  expect.soft(Math.abs(d4.x - d1.x)).toBeLessThanOrEqual(1);
  expect.soft(Math.abs(d5.x - d2.x)).toBeLessThanOrEqual(1);
  expect.soft(d1.height).toBeGreaterThanOrEqual(44);
  for (const d of todas) expect.soft(await d.locator('svg').count(), 'só o ícone do estado').toBe(1);
  return caixas;
}

for (const largura of [360, 390]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    const sufixo = `${largura}-${tema.toLowerCase()}`;

    test(`seletor kg | Placas com peso informado: mesmo lugar e largura em kg e em Placas (${sufixo})`, async ({ page }) => {
      await prepararAluno(page, { largura, tema, estado: { placas: [{ exercicioId: LEG, emPlacas: false, pesoDaPlacaKg: 5, alteradoEm: '2026-10-12T12:00:00Z' }] } });
      await page.goto(EXERCICIO_LEG);
      await expect(page.getByRole('heading', { level: 1, name: 'Leg press' })).toBeVisible();
      await expect(modo(page).getByRole('radio', { name: 'kg' })).toBeChecked();
      await capturar(page, `${PREFIXO}-seletor-kg-${sufixo}`);
      const emKg = await medirSeletor(page);

      await modo(page).getByRole('radio', { name: 'Placas' }).click();
      await expect(modo(page).getByRole('radio', { name: 'Placas' })).toBeChecked();
      await expect(page.getByText('placa de 5 kg', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Ajustar o peso da placa de Leg press' })).toBeVisible();
      await capturar(page, `${PREFIXO}-seletor-placas-com-peso-${sufixo}`);
      const emPlacas = await medirSeletor(page);
      expect.soft(emPlacas, 'o seletor não se mexe ao trocar para Placas').toEqual(emKg);

      // A linha do peso fica abaixo do seletor, nunca ao lado.
      const peso = await caixa(page.getByText('placa de 5 kg', { exact: true }));
      expect.soft(peso.y).toBeGreaterThanOrEqual(emPlacas.y + emPlacas.altura);
      await semRolagemHorizontal(page);
      console.log(`[medida] seletor ${sufixo} com peso: kg ${JSON.stringify(emKg)} | placas ${JSON.stringify(emPlacas)}`);
    });

    test(`seletor kg | Placas sem peso informado: o aviso aparece abaixo e o seletor não se mexe (${sufixo})`, async ({ page }) => {
      await prepararAluno(page, { largura, tema });
      await page.goto(EXERCICIO_LEG);
      await expect(page.getByRole('heading', { level: 1, name: 'Leg press' })).toBeVisible();
      await expect(modo(page).getByRole('radio', { name: 'kg' })).toBeChecked();
      const emKg = await medirSeletor(page);

      await modo(page).getByRole('radio', { name: 'Placas' }).click();
      const aviso = page.getByText(AVISO_PRIMEIRA_VEZ_EM_PLACAS, { exact: true });
      await expect(aviso).toBeVisible();
      await capturar(page, `${PREFIXO}-seletor-placas-sem-peso-${sufixo}`);
      const emPlacas = await medirSeletor(page);
      expect.soft(emPlacas, 'o seletor não se mexe quando o aviso aparece').toEqual(emKg);
      expect.soft((await caixa(aviso)).y).toBeGreaterThanOrEqual(emPlacas.y + emPlacas.altura);

      // Volta a kg: o aviso some e o seletor continua onde estava.
      await modo(page).getByRole('radio', { name: 'kg' }).click();
      await expect(aviso).toHaveCount(0);
      expect.soft(await medirSeletor(page)).toEqual(emKg);
      await semRolagemHorizontal(page);
      console.log(`[medida] seletor ${sufixo} sem peso: ${JSON.stringify(emKg)}`);
    });

    test(`Outras datas: 5 datas em grade de 3 por linha, mesmo tamanho, sem seta, hoje destacado (${sufixo})`, async ({ page }) => {
      const api = await prepararAluno(page, { largura, tema, estado: { dias: [diaComExercicio('2026-10-12', 'ex-leg', LEG, 'Leg press', [serieFeita('s-12', 'leg-1', 40, 10)])] } });
      // Cinco segundas no período (05/10 a 02/11); a base traz quatro.
      const treino = api.f.painel?.treino;
      if (!treino) throw new Error('painel sem treino');
      treino.fim = '2026-11-08';
      await page.goto(LISTA_DO_DIA);
      await expect(page.getByRole('heading', { name: 'Outras datas' })).toBeVisible();
      const datas = page.getByRole('button', { name: /^Segunda · Pernas, \d\d\/\d\d/ });
      await expect(datas).toHaveCount(5);
      await datas.first().scrollIntoViewIfNeeded();
      await capturar(page, `${PREFIXO}-outras-datas-${sufixo}`);

      const caixas = await medirGrade(datas);

      // Treinou em 12/10: o ✓ no lugar do calendário, sem seta.
      const doze = page.getByRole('button', { name: /^Segunda · Pernas, 12\/10/ });
      await expect(doze).toHaveAccessibleName(/, com registro/);

      // Hoje (a data aberta) com o contorno forte; as outras com o fino.
      const hoje = page.getByRole('button', { name: /^Segunda · Pernas, 19\/10, hoje/ });
      await expect(hoje).toBeDisabled();
      await expect(hoje).toContainText('Hoje');
      const borda = (l: Locator) => l.evaluate((el) => getComputedStyle(el).borderTopWidth);
      expect.soft(await borda(hoje)).toBe('2px');
      expect.soft(await borda(page.getByRole('button', { name: /^Segunda · Pernas, 26\/10/ }))).toBe('1px');

      // O toque ainda abre a data; aberta 12/10 (≠ hoje), ela ganha o contorno e trava, e "Hoje" continua escrito e tocável.
      await doze.click();
      await expect(page).toHaveURL(/data=2026-10-12/);
      await expect(doze).toHaveAccessibleName(/aberta agora/);
      await expect(doze).toBeDisabled();
      await expect(hoje).toBeEnabled();
      await expect(hoje).toContainText('Hoje');
      expect.soft(await borda(doze)).toBe('2px');
      expect.soft(await borda(hoje)).toBe('2px');
      await medirGrade(datas);
      await datas.first().scrollIntoViewIfNeeded();
      await capturar(page, `${PREFIXO}-outras-datas-aberta-12-10-${sufixo}`);
      await semRolagemHorizontal(page);
      console.log(`[medida] datas ${sufixo}: ${caixas.map((c) => `${Math.round(c.x)},${Math.round(c.y)} ${Math.round(c.width)}x${Math.round(c.height)}`).join(' | ')}`);
    });
  }
}
