import { expect, test } from '@playwright/test';
import path from 'node:path';

import { linhaDaSerie } from './linhaDaSerie';
import {
  abrirExercicio, abrirModelo, conteudo, crucifixoComRir, dia, linhaSimples, painelDeVoltar, radioDoModo, semanaDasCapturas, supinoSimples, type Tema,
} from './modo-simples.dados';

/**
 * Capturas que faltavam do relatório do modo simples (`docs/planos/modo-simples-do-editor.md`): o editor com o mesmo
 * exercício (Supino reto 4 × 10 a 12, 90 s) no Avançado e no Simples em 1280 e em 3440 × 1440, claro e escuro. Nomes
 * `editor-<modo>-<largura>-<tema>.png`. Só roda com `CAPTURAS_PASTA=<pasta>`. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const TEMA = { claro: 'CLARO', escuro: 'ESCURO', areia: 'AREIA' } as const satisfies Record<string, Tema>;
const TELAS = [{ largura: 1280, altura: 900 }, { largura: 3440, altura: 1440 }];

for (const { largura, altura } of TELAS) {
  for (const tema of ['claro', 'escuro'] as const) {
    for (const modo of ['avancado', 'simples'] as const) {
      test(`captura editor-${modo}-${largura}-${tema}`, async ({ page }) => {
        test.skip(!PASTA, 'sem CAPTURAS_PASTA');
        await abrirModelo(page, { largura, altura, modo, tema: TEMA[tema], conteudo: semanaDasCapturas() });
        await abrirExercicio(page, 'Supino reto');
        const alvo = modo === 'simples' ? linhaSimples(page, 'Supino reto') : linhaDaSerie(page, /^Série 1 · WS/).first();
        await expect(alvo).toBeVisible();
        await page.waitForTimeout(500);
        await page.screenshot({ path: path.join(PASTA ?? '', `editor-${modo}-${largura}-${tema}.png`) });
      });
    }
  }
}

/** Tema Areia (02/12): o mesmo exercício no Avançado e no Simples, em 1366 e 390. */
for (const largura of [1366, 390]) {
  for (const modo of ['avancado', 'simples'] as const) {
    test(`captura editor-${modo}-${largura}-areia`, async ({ page }) => {
      test.skip(!PASTA, 'sem CAPTURAS_PASTA');
      await abrirModelo(page, { largura, altura: largura < 768 ? 844 : 900, modo, tema: TEMA.areia, conteudo: semanaDasCapturas() });
      await abrirExercicio(page, 'Supino reto');
      const alvo = modo === 'simples' ? linhaSimples(page, 'Supino reto') : linhaDaSerie(page, /^Série 1 · WS/).first();
      await expect(alvo).toBeVisible();
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(PASTA ?? '', `editor-${modo}-${largura}-areia.png`) });
    });
  }
}

/** D19 (02/12): o Crucifixo tem RIR 2 igual nas três séries e aparece como Avançado no Simples; o Supino segue simples. */
for (const largura of [1366, 390]) {
  for (const tema of ['claro', 'escuro', 'areia'] as const) {
    test(`captura rir-avancado-${largura}-${tema}`, async ({ page }) => {
      test.skip(!PASTA, 'sem CAPTURAS_PASTA');
      await abrirModelo(page, { largura, altura: largura < 768 ? 844 : 900, modo: 'simples', tema: TEMA[tema], conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples(), crucifixoComRir()])) });
      await abrirExercicio(page, 'Crucifixo');
      await expect(page.getByText(/^Este exercício usa: RIR\./)).toBeVisible();
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(PASTA ?? '', `rir-avancado-${largura}-${tema}.png`) });
    });
  }
}

for (const tema of ['claro', 'escuro'] as const) {
  test(`captura rir-aviso-1366-${tema}`, async ({ page }) => {
    test.skip(!PASTA, 'sem CAPTURAS_PASTA');
    await abrirModelo(page, { largura: 1366, altura: 900, modo: 'avancado', tema: TEMA[tema], conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples(), crucifixoComRir()])) });
    await radioDoModo(page, 'Simples').click();
    await expect(painelDeVoltar(page)).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(PASTA ?? '', `rir-aviso-1366-${tema}.png`) });
  });
}
