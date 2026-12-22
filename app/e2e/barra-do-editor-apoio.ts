import { expect, type Page } from '@playwright/test';

/** Ver como o aluno, PDF ou Validar do plano do aluno: no botão da barra ou, no celular e na janela estreita, em "Mais ações" (21/12). */
export async function tocarNaBarra(page: Page, nome: string | RegExp) {
  const menu = page.getByRole('toolbar', { name: 'Ações do editor' }).getByRole('button', { name: 'Mais ações', exact: true });
  const alvo = page.getByRole('button', { name: nome, exact: typeof nome === 'string' });
  await alvo.or(menu).first().waitFor();
  if (await menu.count()) await menu.click();
  await alvo.first().click();
}

/** O resultado da validação (no nome do botão: a barra mostra só "Validar" ou o ícone no tom), em "Mais ações" quando ele mora lá. */
export async function confereValidacao(page: Page, texto: string) {
  const botao = page.getByTestId('botao-da-validacao');
  const menu = page.getByRole('toolbar', { name: 'Ações do editor' }).getByRole('button', { name: 'Mais ações', exact: true });
  await botao.or(menu).first().waitFor();
  const noMenu = (await menu.count()) > 0;
  if (noMenu) await menu.click();
  await expect(botao).toHaveAccessibleName(new RegExp(`^${texto}`));
  if (noMenu) await page.getByRole('dialog', { name: 'Mais ações' }).getByRole('button', { name: 'Fechar', exact: true }).click();
}
