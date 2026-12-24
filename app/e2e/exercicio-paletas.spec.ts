import fs from 'node:fs';
import path from 'node:path';

import { expect, test } from '@playwright/test';

import type { Serie, Sessao } from '../src/api/tipos';
import { CODIGOS_PALETAS_VISIVEIS, PALETAS } from '../src/tema/tokens';
import { abrirSerie, sessaoFalsa } from './aluno';
import { ALUNO } from './api-falsa';
import { diaComExercicio, EXERCICIO_LEG, LEG, prepararAluno, semRolagemHorizontal, serieFeita } from './placasDoAluno';
import { caixaParada } from './layoutEstavel';

/**
 * Tela do exercício (sanfona de 15/12) nas 9 paletas, com o contraste padrão e com "Contraste alto" + bordas reforçadas, em
 * 390 px: a série 1 feita (linha resumida com ✓ verde), a 2 aberta e as outras fechadas, cada uma na cor do seu tipo. Cada
 * caso confere que as peças estão na tela e sem rolagem de lado; as capturas (uma folha-resumo por contraste, com as 9
 * paletas) vão para `E2E_CAPTURAS=<pasta fora do git>` para olhar o contraste a olho. Só dados fictícios; relógio em 19/10/2026.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PCT = (p: number) => ({ modo: 'PERCENTUAL_WS', percentualMin: p, percentualMax: null }) as const;
const serie = (uid: string, tipo: string, carga: Serie['carga'], repsMin: number, repsMax: number): Serie =>
  ({ uid, tipo, repsMin, repsMax, carga, esforco: null, descansoSegundos: null });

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

const historico = [diaComExercicio('2026-10-12', 'ex-leg', LEG, 'Leg press', [serieFeita('h-ws', 'leg-ws', 128, 8)])];
const pasta = () => process.env.E2E_CAPTURAS;

// Serial: o último caso de cada contraste junta as capturas dos nove em uma folha.
test.describe.configure({ mode: 'serial' });

for (const alto of [false, true]) {
  const rotulo = alto ? 'alto' : 'padrao';
  const capturas: { nome: string; png: Buffer }[] = [];

  for (const tema of CODIGOS_PALETAS_VISIVEIS) {
    test(`${PALETAS[tema].nome} (${rotulo}): série feita, aberta e fechadas, sem rolagem de lado`, async ({ page }) => {
      // Cópia: a API falsa grava o registro na própria lista, e o caso seguinte abria com a série 1 já feita.
      await prepararAluno(page, { largura: 390, tema, sessoes: plano(), eu: { alunosAnotamAquecimento: true }, arredondamentoKg: 2.5, estado: { dias: structuredClone(historico) } });
      // Depois do init script do tema: este vence e liga o contraste alto e as bordas reforçadas.
      await page.addInitScript(([id, t, a]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t, contraste: a ? 'ALTO' : 'PADRAO', bordasReforcadas: a })), [ALUNO.id, tema, alto] as const);
      await page.goto(EXERCICIO_LEG);
      await expect(page.getByRole('heading', { level: 1, name: 'Leg press' })).toBeVisible();
      // A tela abre na 1ª série de trabalho; o aquecimento abre no toque (23/12).
      await abrirSerie(page, 1);
      await page.getByRole('textbox', { name: 'Carga da série 1, em quilos', exact: true }).fill('65');
      await page.getByRole('textbox', { name: 'Repetições da série 1', exact: true }).fill('10');
      await page.getByRole('checkbox', { name: /^Marcar série 1 como feita/ }).click();
      await expect(page.getByLabel('Série 1 feita: 65 kg × 10', { exact: true })).toBeVisible();
      await expect(page.getByRole('textbox', { name: 'Carga da série 2, em quilos', exact: true })).toBeVisible();
      for (const n of [3, 4]) await expect(page.getByRole('button', { name: new RegExp(`^Série ${n},.*abrir para registrar$`) })).toBeVisible();
      await semRolagemHorizontal(page);

      const janela = page.viewportSize()!;
      await page.setViewportSize({ width: janela.width, height: 1600 });
      await page.waitForTimeout(300);
      const cartoes = page.locator('[data-testid^="serie-"]:not([data-testid$="-faixa"])');
      const topo = (await caixaParada(page.getByRole('heading', { name: /^\d+ de \d+ séries? de trabalho feitas?$/ })))!;
      const fim = (await caixaParada(cartoes.last()))!;
      const png = await page.screenshot({ clip: { x: 0, y: topo.y - 12, width: janela.width, height: fim.y + fim.height - topo.y + 24 } });
      capturas.push({ nome: PALETAS[tema].nome, png });
    });
  }

  test(`folha com as 9 paletas (${rotulo})`, async ({ page }) => {
    const base = pasta();
    test.skip(!base, 'sem E2E_CAPTURAS não há folha para guardar');
    expect(capturas).toHaveLength(CODIGOS_PALETAS_VISIVEIS.length);
    const celulas = capturas.map((c) => `<figure style="margin:0"><figcaption style="font:600 14px sans-serif;margin:4px 0">${c.nome}</figcaption><img src="data:image/png;base64,${c.png.toString('base64')}" style="display:block;width:390px"></figure>`).join('');
    await page.setContent(`<body style="margin:8px;background:#888"><div style="display:grid;grid-template-columns:repeat(3,390px);gap:12px;align-items:start">${celulas}</div></body>`);
    fs.mkdirSync(base!, { recursive: true });
    await page.screenshot({ path: path.join(base!, `paletas-${rotulo}.png`), fullPage: true });
  });
}
