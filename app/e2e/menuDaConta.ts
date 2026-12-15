import type { Page } from '@playwright/test';

/**
 * Menu da conta do treinador na web (14/12): o cartão "Conta de <nome>" no pé do menu lateral abre o menu com
 * Configurações, Ajuda e Novidades no alto, os itens da conta e Sair. Só a partir de 768 px (no celular é a aba Perfil).
 */
export const botaoDaConta = (page: Page) => page.getByRole('menubar').getByRole('button', { name: /^Conta de / });
export const menuDaConta = (page: Page) => page.getByRole('menu', { name: 'Conta' });

/** Abre o menu da conta (se ainda não está aberto) e escolhe o item; o nome com contagem pede expressão ("Novidades, 4 não vistas"). */
export async function escolherNoMenuDaConta(page: Page, nome: string | RegExp) {
  if (!(await menuDaConta(page).count())) await botaoDaConta(page).click();
  await menuDaConta(page).getByRole('menuitem', { name: nome, exact: typeof nome === 'string' }).click();
}
