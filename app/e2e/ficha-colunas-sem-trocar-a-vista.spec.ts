import { expect, test } from '@playwright/test';

import { abrirCuidados, ALERGIA, TENDINITE } from './cuidados-falsos';

/**
 * Ficha do aluno: "Objetivo e observações" e "Prazo de acesso" podem mudar de coluna quando os dados chegam (30/12). Nada que já
 * apareceu muda de lugar: a peça e o que fica embaixo das colunas só aparecem no lugar definitivo. Dados fictícios.
 */
for (const largura of [1280, 1366, 1920]) {
  test(`o que já apareceu na aba Ficha não muda de lugar (${largura}px)`, async ({ page }) => {
    await page.addInitScript(() => {
      const visto: Record<string, string[]> = {};
      Object.assign(window, { vistoNaFicha: visto });
      const anotar = () => {
        for (const no of document.querySelectorAll<HTMLElement>('[data-peca-movel], [role="table"][aria-label="Cuidados de saúde"]')) {
          if (getComputedStyle(no).visibility !== 'visible') continue;
          const c = no.getBoundingClientRect();
          const nome = no.dataset.pecaMovel ?? 'cuidados';
          const lugar = nome === 'cuidados' ? `y${Math.round(c.top + document.documentElement.scrollTop)}` : `x${Math.round(c.left)}`;
          const lista = (visto[nome] ??= []);
          if (lista.at(-1) !== lugar) lista.push(lugar);
        }
        requestAnimationFrame(anotar);
      };
      requestAnimationFrame(anotar);
    });
    await abrirCuidados(page, { largura, cuidados: [TENDINITE, ALERGIA] });
    await expect(page.getByRole('table', { name: 'Cuidados de saúde' })).toBeVisible();
    await expect(page.locator('[data-peca-movel="objetivo"]')).toBeVisible();
    await page.waitForTimeout(1500);
    const visto = await page.evaluate(() => (window as unknown as { vistoNaFicha: Record<string, string[]> }).vistoNaFicha);
    for (const [nome, lugares] of Object.entries(visto)) expect(lugares, nome).toHaveLength(1);
  });
}
