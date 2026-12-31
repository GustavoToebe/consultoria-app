import { expect, type Page } from '@playwright/test';

/** A duração do bloco contínuo, "Escolha ou digite": abre a lista, digita os minutos e confirma. */
export async function escolherDuracao(page: Page, minutos: string) {
  await page.getByRole('button', { name: /^Duração: / }).click();
  await page.getByRole('textbox', { name: 'Escolha ou digite', exact: true }).fill(minutos);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: `Duração: ${minutos} min. Escolher.`, exact: true })).toBeVisible();
}
