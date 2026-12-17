import { expect, test } from '@playwright/test';
import path from 'node:path';

import { abrirExercicio, abrirModelo } from './editor-cardio-e-mover.dados';

/**
 * Prancha de 01/12 (reunião de 28/11, `docs/planos/editor-e-cardio-01-12.md`): o cardio sem os campos da musculação
 * (R1128-C13), o "Mover para outra sessão…" do exercício (R1128-C11) e os cards de cardio da folha "Escolher cardio" com os
 * cardios padrão (R1128-C12), em 1920 e 390, claro e escuro. Só roda com `CAPTURAS_PASTA=<pasta>`. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.use({ contextOptions: { reducedMotion: 'reduce' } });

for (const largura of [1920, 390]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`captura cardio-01-12-${largura}-${tema.toLowerCase()}`, async ({ page }) => {
      test.skip(!PASTA, 'sem CAPTURAS_PASTA');
      const destino = (nome: string) => path.join(PASTA!, `cardio-01-12-${nome}-${largura}-${tema.toLowerCase()}.png`);
      await abrirModelo(page, largura, tema);

      await abrirExercicio(page, largura, 2, 2, 'Bike fictícia');
      await page.getByRole('button', { name: /^Nome de exibição e instruções/ }).click();
      await page.getByRole('textbox', { name: 'Nome de exibição' }).evaluate((n) => n.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: destino('bloco-limpo') });

      await page.getByRole('button', { name: 'Mais ações de Bike fictícia', exact: true }).click();
      await page.getByRole('button', { name: /^Mover para outra sessão…/ }).click();
      await expect(page.getByRole('dialog', { name: 'Mover Bike fictícia para…' })).toBeVisible();
      await page.screenshot({ path: destino('mover-para') });
      await page.keyboard.press('Escape');

      await page.getByRole('button', { name: 'Adicionar cardio' }).first().click();
      const folha = page.getByRole('dialog', { name: 'Escolher cardio' });
      await expect(folha.getByRole('listbox').getByRole('option', { name: /^(?!Criar )/ })).toHaveCount(3);
      await page.screenshot({ path: destino('cards') });
    });
  }
}
