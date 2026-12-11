import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Totais da sessão em selos (11/12, `treinador/plano/SeloContagem`): o grupo do cabeçalho da sessão ("Segunda · Treino" em
 * texto e os selos ao lado) e o do Resumo da sessão. Os specs que liam a linha corrida "6 exercícios · 25 séries · 9 de
 * trabalho" conferem os mesmos números, um selo por total.
 */
export const totaisDoCabecalho = (alvo: Page | Locator) => alvo.getByRole('group', { name: 'Totais da sessão', exact: true });
export const totaisDoResumo = (alvo: Page | Locator) => alvo.getByRole('group', { name: 'Totais no resumo da sessão', exact: true });

/** A linha do cabeçalho da sessão: o dia e o tipo em texto ("Segunda · Treino") e o grupo dos selos. */
export const linhaDoCabecalho = (page: Page) => totaisDoCabecalho(page).locator('..');

/** Cada total vira um selo com o texto exato; `semTrabalho` confere que não há selo "de trabalho" (sessão toda simples). */
export async function esperarSelos(grupo: Locator, textos: readonly (string | RegExp)[], { semTrabalho = false } = {}) {
  await expect(grupo).toBeVisible();
  for (const t of textos) await expect(grupo.getByText(t, { exact: true })).toBeVisible();
  if (semTrabalho) await expect(grupo.getByText(/de trabalho/)).toHaveCount(0);
}
