import { expect, type Page } from '@playwright/test';

/** O seletor de mês do Financeiro (`ui/SeletorDeMes`): popover no PC e folha no celular, os dois um diálogo com o nome do seletor. */
export const painelDoMes = (page: Page, seletor = 'Mês de vencimento') => page.getByRole('dialog', { name: seletor });
export const nomeDoMes = (page: Page, seletor = 'Mês de vencimento') => page.getByRole('button', { name: new RegExp(`^${seletor}: .*Escolher\\.$`) });

export async function abrirSeletorDeMes(page: Page, seletor?: string) {
  await nomeDoMes(page, seletor).click();
  await expect(painelDoMes(page, seletor)).toBeVisible();
  // O popover se mede antes de se colocar (invisível por `opacity: 0`, que o `toBeVisible` aceita): medir nele daria o lugar errado.
  await expect(painelDoMes(page, seletor)).toHaveCSS('opacity', '1');
  return painelDoMes(page, seletor);
}

/** Escolhe um atalho ("Todos os meses") ou um mês do ano aberto ("Novembro 2026") e espera o painel devolver o histórico. */
export async function escolherMes(page: Page, rotulo: string, seletor?: string) {
  const painel = await abrirSeletorDeMes(page, seletor);
  await painel.getByRole('button', { name: new RegExp(`^${rotulo}(,|$)`) }).click();
  await expect(painel).toHaveCount(0);
  await page.waitForFunction(() => !(window.history.state as { folhaNivel?: number } | null)?.folhaNivel);
}
