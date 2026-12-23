import { expect, test } from '@playwright/test';

import { fixarHoje } from './aluno';
import { simularApi, TREINADOR } from './api-falsa';
import { COBRANCA_ATRASADA, estadoFinanceiro, rotasDoFinanceiro, sessaoComFinanceiro } from './financeiro-falso';

/** A barra de rolagem fina vale para tudo o que rola na web (22/12, `global.css`), sem as setas do sistema; no escuro com "Barras de rolagem escuras" desligada, clara. */
test.use({ launchOptions: { executablePath: process.env.PW_CHROMIUM, ignoreDefaultArgs: ['--hide-scrollbars'] } });

for (const [nome, preferencias, barras] of [
  ['claro', { tema: 'CLARO' }, 'tema'], ['escuro', { tema: 'ESCURO' }, 'tema'], ['escuro com a barra clara', { tema: 'ESCURO', barrasEscuras: false }, 'claras'],
] as const) {
  test(`tema ${nome}: a página rola com a barra de 8 px na cor do tema, e a faixa das abas continua sem barra`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 700 });
    await fixarHoje(page);
    await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, p), [TREINADOR.id, JSON.stringify(preferencias)] as const);
    const cobrancas = Array.from({ length: 20 }, (_, i) => ({ ...COBRANCA_ATRASADA, id: `c0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, alunoNome: `Aluno ${i + 1} Teste` }));
    await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estadoFinanceiro({ cobrancas })) });
    await page.goto('/treinador/financeiro?aba=cobrancas');
    await expect(page.getByRole('button', { name: 'Abrir cobrança de Aluno 1 Teste' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-barras', barras);
    const medido = await page.evaluate(() => {
      let no: HTMLElement | null = document.querySelector('h1');
      while (no && !/auto|scroll/.test(getComputedStyle(no).overflowY)) no = no.parentElement;
      const semBarra = [...document.querySelectorAll<HTMLElement>('*')].filter((e) => getComputedStyle(e).scrollbarWidth === 'none');
      return {
        largura: no!.offsetWidth - no!.clientWidth, polegar: getComputedStyle(no!, '::-webkit-scrollbar-thumb').backgroundColor, trilho: getComputedStyle(no!, '::-webkit-scrollbar-track').backgroundColor,
        escondidas: semBarra.map((e) => e.offsetHeight - e.clientHeight - parseFloat(getComputedStyle(e).borderTopWidth) - parseFloat(getComputedStyle(e).borderBottomWidth)),
      };
    });
    expect(medido.largura).toBe(8);
    expect(medido.polegar).not.toBe('rgba(0, 0, 0, 0)');
    if (barras === 'tema') expect(medido.trilho).toBe('rgba(0, 0, 0, 0)');
    else expect(medido.trilho).not.toBe('rgba(0, 0, 0, 0)');
    expect(medido.escondidas.length).toBeGreaterThan(0);
    expect(Math.max(...medido.escondidas)).toBe(0);
    if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/barra-${nome.replaceAll(' ', '-')}.png` });
  });
}
