import { expect, test } from '@playwright/test';

import { simularApi } from './api-falsa';

/*
 * Papel de parede das telas de entrada (07/12): a grade com cartões-fantasma fica atrás do formulário, fora da acessibilidade e
 * sem rolagem horizontal; o formulário continua o mesmo. API simulada, só dados fictícios, sem capturas salvas.
 */
const TELAS = ['/treinador/entrar', '/aluno/entrar', '/esqueci-senha'];

for (const largura of [390, 1280, 1920]) {
  for (const tema of ['light', 'dark'] as const) {
    test(`fundo das telas de entrada em ${largura} px, ${tema === 'light' ? 'claro' : 'escuro'}`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await page.emulateMedia({ colorScheme: tema });
      const { errosDaPagina } = await simularApi(page);
      for (const caminho of TELAS) {
        await page.goto(caminho);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        const fundo = page.getByTestId('fundo-da-entrada');
        await expect(fundo).toHaveCount(1);
        await expect(fundo).toHaveAttribute('aria-hidden', 'true');
        await expect(fundo.locator('path').first()).toBeAttached();
        expect(await fundo.locator('[focusable]').count()).toBe(0);
        // Nada do fundo passa da janela.
        const sobra = await fundo.evaluate((el) => {
          const largura = document.documentElement.clientWidth;
          return Math.max(0, ...Array.from(el.querySelectorAll('*')).map((n) => Math.round(n.getBoundingClientRect().right - largura)));
        });
        expect(sobra).toBeLessThanOrEqual(0);
        // O primeiro Tab vai para o formulário, não para o fundo.
        await page.locator('body').click({ position: { x: 1, y: 1 } });
        await page.keyboard.press('Tab');
        const focado = await page.evaluate(() => !!document.activeElement?.closest('[data-testid="fundo-da-entrada"]'));
        expect(focado).toBe(false);
      }
      expect(errosDaPagina).toEqual([]);
    });
  }
}
