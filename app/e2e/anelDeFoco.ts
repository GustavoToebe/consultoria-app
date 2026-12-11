import { expect, type Locator, type Page } from '@playwright/test';

/** Largura do anel (2 px) mais a folga (2 px) do `:focus-visible` do `global.css`. */
const ALCANCE_DO_ANEL = 4;

/**
 * Leva o foco ao alvo pelo teclado (Shift+Tab e Tab, para o `:focus-visible` valer) e confere que o anel do `global.css`
 * aparece inteiro: contorno sólido de 2 px e nenhum ancestral com `overflow` diferente de `visible` cortando o anel.
 */
export async function focarPeloTecladoComAnel(page: Page, alvo: Locator): Promise<void> {
  await alvo.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(alvo).toBeFocused();
  const anel = await alvo.evaluate((e, alcance) => {
    const c = getComputedStyle(e);
    const a = e.getBoundingClientRect();
    const cortes: string[] = [];
    for (let p = e.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const cp = getComputedStyle(p);
      if (cp.overflowX === 'visible' && cp.overflowY === 'visible') continue;
      const r = p.getBoundingClientRect();
      const sobras = [r.left - (a.left - alcance), a.right + alcance - r.right, r.top - (a.top - alcance), a.bottom + alcance - r.bottom];
      // Meio pixel de tolerância para o arredondamento do layout.
      if (sobras.some((s) => s > 0.5)) cortes.push(`${p.tagName.toLowerCase()}[overflow ${cp.overflowX}/${cp.overflowY}] ${sobras.map((s) => s.toFixed(1)).join(',')}`);
    }
    return { visivel: e.matches(':focus-visible'), estilo: c.outlineStyle, largura: c.outlineWidth, cortes };
  }, ALCANCE_DO_ANEL);
  expect(anel).toEqual({ visivel: true, estilo: 'solid', largura: '2px', cortes: [] });
}
