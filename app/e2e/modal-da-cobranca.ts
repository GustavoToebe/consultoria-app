import { expect, type Locator, type Page } from '@playwright/test';

/**
 * O modal da cobrança (D18, 14/12) nos testes de tela: o diálogo "Cobrança · <aluno>" e os dois menus que abrem por cima
 * dele, "Cobrar ▾" (WhatsApp, link de pagamento e mensagem) e o ⋯ (as ações que não são do dia a dia). Cada um é um diálogo
 * próprio, por isso sempre pelo nome.
 */
export const modalDaCobranca = (page: Page, aluno: string) => page.getByRole('dialog', { name: `Cobrança · ${aluno}` });

/** Abre o "Cobrar ▾" do modal e devolve o menu, já visível. */
export async function abrirCobrar(page: Page, modal: Locator, aluno: string): Promise<Locator> {
  await modal.getByRole('button', { name: 'Cobrar: escolher como' }).click();
  const menu = page.getByRole('dialog', { name: `Cobrar ${aluno}` });
  await expect(menu).toBeVisible();
  return menu;
}

/** O ⋯ do modal: ícone "Mais ações da cobrança" ao lado de outras ações, ou o botão "Ações da cobrança" quando é a única. */
export const botaoMaisDaCobranca = (modal: Locator) => modal.getByRole('button', { name: /^(Mais ações|Ações) da cobrança$/ });

/** Abre o ⋯ do modal e devolve o menu "Mais ações", já visível. */
export async function abrirMaisDaCobranca(page: Page, modal: Locator): Promise<Locator> {
  await botaoMaisDaCobranca(modal).click();
  const menu = page.getByRole('dialog', { name: 'Mais ações', exact: true });
  await expect(menu).toBeVisible();
  return menu;
}

/** A folha "Registrar pagamento" que abre por cima do modal (o nome leva o aluno e o valor). */
export const folhaDaBaixa = (page: Page) => page.getByRole('dialog', { name: /^Registrar pagamento/ });
