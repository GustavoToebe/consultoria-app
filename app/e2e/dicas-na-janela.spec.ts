import { expect, test, type Page } from '@playwright/test';

import { abrirRota } from './sem-faixa-vazia/base';
import { dicasForaDaJanela } from './sem-faixa-vazia/dicas-na-janela';
import { ROTAS_DO_PAINEL } from './sem-faixa-vazia/rotas';

/**
 * Dicas e popovers dentro da janela (15/12): o balão mora num portal fora do modal e do cartão e vira/desliza para caber.
 * - A medida do guarda (`sem-faixa-vazia/dicas-na-janela.ts`) acusa o balão cortado pelo `overflow` de um cartão (o caso
 *   do "Nada mudou no andamento"), numa página montada à mão, sem o app.
 * - O detalhe do Interessado: a dica do "Salvar andamento" (perto da base do cartão Andamento) e o popover "Sobre o
 *   histórico" (lista com ícones) abrem inteiros; o popover fecha com Esc e com clique ou toque fora, e o Esc não fecha o modal.
 * Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('a medida acusa o balão cortado pelo overflow do cartão, perto da borda de baixo', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await page.setContent(`
    <style>
      .cartao { position: relative; overflow: hidden; width: 300px; height: 120px; margin: 40px; border: 1px solid #888; }
      .botao { position: absolute; bottom: 4px; right: 4px; width: 120px; height: 32px; }
      .balao { display: none; position: absolute; top: 100%; right: 0; width: 240px; padding: 8px; background: #222; color: #fff; }
      .botao:hover .balao { display: block; }
    </style>
    <div class="cartao"><div class="botao" data-dica="passar" aria-label="Salvar andamento">Salvar
      <div class="balao" data-balao="sim">Nada mudou no andamento.</div></div></div>`);
  const falhas = await dicasForaDaJanela(page);
  expect(falhas.some((f) => f.startsWith('Salvar andamento: o balão é cortado por div'))).toBe(true);
});

const DETALHE = ROTAS_DO_PAINEL.find((r) => r.nome === 'Interessados · Detalhe aberto')!;
const modal = (page: Page) => page.getByRole('dialog').filter({ has: page.getByRole('tabpanel', { name: /^Atendimento/ }) });

async function abrirDetalhe(page: Page, largura: number, altura: number) {
  const api = await abrirRota(page, DETALHE, { largura, altura, nome: `${largura}×${altura}` }, false);
  await modal(page).getByRole('tabpanel', { name: /^Atendimento/ }).waitFor();
  return api;
}

for (const [largura, altura] of [[1280, 720], [1920, 1080]] as const) {
  test(`${largura} px: a dica do "Salvar andamento" e o popover do histórico abrem inteiros; Esc e clique fora fecham`, async ({ page }) => {
    const api = await abrirDetalhe(page, largura, altura);
    const m = modal(page);

    // A dica do botão desabilitado, no mouse: inteira na janela e sem corte.
    const salvar = m.locator('[data-dica="passar"][aria-label="Salvar andamento"]');
    await salvar.scrollIntoViewIfNeeded();
    await salvar.hover();
    const dica = page.getByTestId('dica-do-botao');
    await expect(dica).toHaveText('Nada mudou no andamento.');
    expect(await dicasForaDaJanela(page, 20)).toEqual([]);

    // O popover com lista: abre no clique, com título; o Esc fecha só ele (o modal continua) e devolve o foco ao ⓘ.
    const sobre = m.getByRole('button', { name: 'Sobre o histórico' });
    await sobre.scrollIntoViewIfNeeded();
    await sobre.click();
    const popover = page.getByRole('dialog', { name: 'Sobre o histórico' });
    await expect(popover.getByRole('heading', { name: 'Sobre o histórico' })).toBeVisible();
    await expect(popover.getByRole('listitem')).toHaveCount(2);
    const caixa = (await popover.boundingBox())!;
    expect(caixa.x).toBeGreaterThanOrEqual(0);
    expect(caixa.y).toBeGreaterThanOrEqual(0);
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura);
    expect(caixa.y + caixa.height).toBeLessThanOrEqual(altura);
    await page.keyboard.press('Escape');
    await expect(popover).toHaveCount(0);
    await expect(m).toBeVisible();
    await expect(sobre).toBeFocused();

    // Clique fora do popover (no título do modal) fecha o popover e não o modal.
    await sobre.click();
    await expect(popover).toBeVisible();
    await m.getByRole('tabpanel', { name: /^Atendimento/ }).click({ position: { x: 4, y: 4 } });
    await expect(popover).toHaveCount(0);
    await expect(m).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });
}

test.describe('celular (390 px, toque)', () => {
  test.use({ hasTouch: true, isMobile: true });
  test('o toque abre o popover do histórico inteiro na tela e o toque fora fecha', async ({ page }) => {
    const api = await abrirDetalhe(page, 390, 844);
    const m = modal(page);
    const sobre = m.getByRole('button', { name: 'Sobre o histórico' });
    await sobre.scrollIntoViewIfNeeded();
    await sobre.tap();
    const popover = page.getByRole('dialog', { name: 'Sobre o histórico' });
    await expect(popover).toBeVisible();
    const caixa = (await popover.boundingBox())!;
    expect(caixa.x).toBeGreaterThanOrEqual(0);
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(390);
    expect(caixa.y + caixa.height).toBeLessThanOrEqual(844);
    await m.getByRole('tabpanel', { name: /^Atendimento/ }).tap({ position: { x: 4, y: 4 } });
    await expect(popover).toHaveCount(0);
    await expect(m).toBeVisible();
    expect(await dicasForaDaJanela(page, 8, true)).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
});
