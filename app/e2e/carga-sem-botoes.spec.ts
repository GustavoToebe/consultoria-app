import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type Locator, type Page } from '@playwright/test';

import type { Serie, Sessao } from '../src/api/tipos';
import { abrirSerie, sessaoFalsa } from './aluno';
import { diaComExercicio, EXERCICIO_LEG, LEG, prepararAluno, semRolagemHorizontal, serieFeita, ultimoDaSerie } from './placasDoAluno';
import { caixaParada } from './layoutEstavel';

/**
 * Linha da série sem − e + na carga (D17 de `docs/planos/placas-no-aluno.md`, pedido dos alunos de 01/12): a caixa do peso
 * fica com o espaço todo e mostra a sugestão inteira ("102,5 kg", "12 placas") em 360 e 390 px, nos dois temas; o aluno
 * digita. O bloco "Carga de trabalho de hoje" segue com os botões dele. Desde 02/12 a caixa da carga tem a largura da de
 * reps (±1 px); desde 15/12 a unidade fica no canto direito da caixa; a 360 px as medidas vão às anotações (`medida-360`).
 * Só dados fictícios; relógio em 19/10/2026.
 * Capturas só com `E2E_CAPTURAS=<pasta fora do git>` (`E2E_FASE` dá o prefixo, `depois` por padrão).
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PCT = (p: number) => ({ modo: 'PERCENTUAL_WS', percentualMin: p, percentualMax: null }) as const;
const serie = (uid: string, tipo: string, carga: Serie['carga'], repsMin: number, repsMax: number): Serie =>
  ({ uid, tipo, repsMin, repsMax, carga, esforco: null, descansoSegundos: null });

/**
 * Leg press com aquecimento (50%), feeder (75%), WS e back off (80%), arredondamento de 2,5 kg. Última WS de 128 kg × 8 (meta
 * batida): a WS sobe para 130 e as em % saem dos 128 (65, 95 e o back off em 102,5).
 */
function plano(): Sessao[] {
  const s = sessaoFalsa('sa', 'Pernas', 1, 1);
  s.exercicios[0] = {
    ...s.exercicios[0]!, uid: 'ex-leg', exercicioId: LEG, nome: 'Leg press', modalidade: 'MAQUINA', alternativas: [],
    series: [
      serie('leg-aq', 'WARM_UP', PCT(50), 10, 12),
      serie('leg-fd', 'FEEDER', PCT(75), 4, 4),
      serie('leg-ws', 'WORKING', { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null }, 6, 8),
      serie('leg-bo', 'BACK_OFF', PCT(80), 8, 10),
    ],
  };
  return [s];
}

const historico = (carga: number) => [diaComExercicio('2026-10-12', 'ex-leg', LEG, 'Leg press', [serieFeita('h-ws', 'leg-ws', carga, 8)])];
const carga = (page: Page, n: number) => page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true });
const placas = (page: Page, n: number) => page.getByRole('textbox', { name: `Placas da série ${n}`, exact: true });
const reps = (page: Page, n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
const marcar = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });

/**
 * Medidas da caixa de carga/placas com a unidade no canto direito (15/12, como nas capturas do Gustavo; de 02 a 14/12 ela
 * vinha colada ao número). `folga` é a distância da unidade à borda de dentro da caixa (0 = encostada no canto) e `cabe`, o
 * número sem corte e a unidade inteira, depois do campo, sem quebra.
 */
const medir = (campo: Locator) => campo.evaluate((el: HTMLInputElement) => {
  const caixa = el.parentElement!;
  const unidade = [...caixa.children].find((c) => c !== el) as HTMLElement;
  const cc = getComputedStyle(caixa);
  const rc = caixa.getBoundingClientRect();
  const ru = unidade.getBoundingClientRect();
  const rcampo = el.getBoundingClientRect();
  const dentroDir = rc.right - parseFloat(cc.borderRightWidth) - parseFloat(cc.paddingRight);
  return {
    escrito: `${el.value || el.placeholder} ${unidade.textContent}`,
    caixa: Math.round(rc.width * 10) / 10,
    folga: Math.round((dentroDir - ru.right) * 10) / 10,
    cabe: el.scrollWidth <= el.clientWidth + 1 && unidade.scrollWidth <= unidade.clientWidth + 1 && ru.right <= dentroDir + 0.5 && ru.left >= rcampo.right - 1 && rc.height <= 56,
  };
});
/** Largura da caixa de reps (o campo é filho direto da caixa). */
const largura = (campo: Locator) => campo.evaluate((el: HTMLElement) => Math.round(el.parentElement!.getBoundingClientRect().width * 10) / 10);

/** Número e unidade inteiros, sem quebra, a unidade no canto direito, e a caixa da carga com a largura da de reps (±1 px). */
async function conferirCaixa(page: Page, campo: Locator, n: number, nome: string) {
  const m = await medir(campo);
  const larguraDasReps = await largura(reps(page, n));
  if (page.viewportSize()!.width === 360) test.info().annotations.push({ type: 'medida-360', description: `série ${n}: ${JSON.stringify({ ...m, reps: larguraDasReps })}` });
  expect(m.cabe, `${nome}: "${m.escrito}" cortado (${JSON.stringify(m)})`).toBe(true);
  expect(Math.abs(m.folga), `${nome}: unidade longe do canto (${JSON.stringify(m)})`).toBeLessThanOrEqual(1);
  expect(Math.abs(m.caixa - (larguraDasReps ?? 0)), `${nome}: carga ${m.caixa} px × reps ${larguraDasReps} px`).toBeLessThanOrEqual(1);
}

/** Captura das séries (do primeiro ao último cartão): a tela rola por dentro, então a janela cresce para caber tudo. */
async function capturar(page: Page, nome: string) {
  const base = process.env.E2E_CAPTURAS;
  if (!base) return;
  fs.mkdirSync(base, { recursive: true });
  const janela = page.viewportSize()!;
  await page.setViewportSize({ width: janela.width, height: 2400 });
  await page.waitForTimeout(300);
  const cartoes = page.locator('[data-testid^="serie-"]');
  const a = (await caixaParada(cartoes.first()))!;
  const b = (await caixaParada(cartoes.last()))!;
  await page.screenshot({ path: path.join(base, `${process.env.E2E_FASE ?? 'depois'}-${nome}.png`), clip: { x: 0, y: a.y - 8, width: janela.width, height: b.y + b.height - a.y + 16 } });
  await page.setViewportSize(janela);
}

for (const largura of [360, 390]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    const sufixo = `${largura}-${tema.toLowerCase()}`;

    test(`kg: sem − e + em nenhuma série; sugestões inteiras (65, 95, 130, 102,5) e digitar 112,5 no back off grava (${sufixo})`, async ({ page }) => {
      const api = await prepararAluno(page, { largura, tema, sessoes: plano(), eu: { alunosAnotamAquecimento: true }, arredondamentoKg: 2.5, estado: { dias: historico(128) } });
      await page.goto(EXERCICIO_LEG);
      await expect(page.getByRole('heading', { level: 1, name: 'Leg press' })).toBeVisible();
      // A tela abre na 1ª série de trabalho; o aquecimento abre no toque (23/12).
      await abrirSerie(page, 1);
      await expect(carga(page, 1)).toHaveAttribute('placeholder', '65');
      await capturar(page, `kg-${sufixo}`);
      // Sanfona (15/12): só a série aberta tem a caixa; abre uma de cada vez para medir.
      for (const [n, sugerida] of [[1, '65'], [2, '95'], [3, '130'], [4, '102,5']] as const) {
        await abrirSerie(page, n);
        await expect(carga(page, n)).toHaveAttribute('placeholder', sugerida);
        await expect(carga(page, n)).toHaveValue('');
        await conferirCaixa(page, carga(page, n), n, `série ${n}`);
        await expect(page.getByRole('button', { name: / em carga da série \d/ })).toHaveCount(0);
      }
      // A sugestão é só o placeholder: a legenda "sugerido" saiu da série (15/12).
      await expect(page.getByText('sugerido', { exact: true })).toHaveCount(0);
      // Tocar na unidade abre o campo (07/12: a caixa de texto cobre a unidade; o toque nela cai no campo).
      await abrirSerie(page, 1);
      await page.getByTestId('serie-leg-aq').getByText('kg', { exact: true }).click({ force: true });
      await expect(carga(page, 1)).toBeFocused();
      await abrirSerie(page, 4);
      await carga(page, 4).fill('112,5');
      await conferirCaixa(page, carga(page, 4), 4, 'série 4 digitada');
      await reps(page, 4).fill('9');
      await marcar(page, 4).click();
      await expect.poll(() => ultimoDaSerie(api.pedidos, 'leg-bo')).toMatchObject({ carga: 112.5, repeticoes: 9, concluida: true });
      await semRolagemHorizontal(page);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test(`placas: sem − e + de placa; "12 placas" sugerido inteiro na WS (57,5 + 2,5 = 60 kg) (${sufixo})`, async ({ page }) => {
      const api = await prepararAluno(page, {
        largura, tema, sessoes: plano(), eu: { alunosAnotamAquecimento: true }, arredondamentoKg: 2.5,
        estado: { dias: historico(57.5), placas: [{ exercicioId: LEG, emPlacas: true, pesoDaPlacaKg: 5, alteradoEm: '2026-10-18T12:00:00Z' }] },
      });
      await page.goto(EXERCICIO_LEG);
      await capturar(page, `placas-${sufixo}`);
      // Sanfona (15/12): só a série aberta tem a caixa; abre uma de cada vez para medir.
      for (const n of [1, 2, 3, 4]) {
        await abrirSerie(page, n);
        await conferirCaixa(page, placas(page, n), n, `série ${n}`);
        await expect(page.getByRole('button', { name: /placa na série/ })).toHaveCount(0);
      }
      await abrirSerie(page, 3);
      await expect(placas(page, 3)).toHaveAttribute('placeholder', '12');
      await expect(page.getByTestId('serie-leg-ws').getByText('placas', { exact: true })).toBeVisible();
      await placas(page, 3).fill('13');
      await reps(page, 3).fill('7');
      await marcar(page, 3).click();
      await expect.poll(() => ultimoDaSerie(api.pedidos, 'leg-ws')).toMatchObject({ carga: 65, placas: 13, pesoDaPlacaKg: 5 });
      await semRolagemHorizontal(page);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}
