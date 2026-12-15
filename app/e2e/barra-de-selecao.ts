import { expect, type Locator, type Page } from '@playwright/test';

/**
 * A barra de seleção das Cobranças (D18, `treinador/financeiro/BarraDeSelecaoDeCobrancas`): as ações ficam à vista quando
 * cabem e as que não cabem vão para o "Mais" (`Mais ações com as selecionadas`). Estes atalhos acham a ação nos dois lugares,
 * para o mesmo spec valer em qualquer largura. Só a barra do topo (a compacta do rodapé é a segunda do mesmo nome).
 */
export const barraDeSelecao = (page: Page): Locator => page.getByRole('group', { name: 'Cobranças selecionadas' }).first();

export const MAIS_DO_LOTE = 'Mais ações com as selecionadas';

/** A ação da barra, à vista ou (sem espaço) dentro do "Mais", que esta função abre. */
export async function acaoDoLote(page: Page, nome: RegExp): Promise<Locator> {
  const barra = barraDeSelecao(page);
  // As ações só entram depois de a barra medir a largura: a principal sempre está à vista.
  await expect(barra.getByRole('button', { name: /^Registrar pagamento \(\d+\)$/ })).toBeVisible();
  const aVista = barra.getByRole('button', { name: nome });
  if (await aVista.count()) return aVista.first();
  await barra.getByRole('button', { name: MAIS_DO_LOTE }).click();
  return page.getByRole('dialog', { name: MAIS_DO_LOTE }).getByRole('button', { name: nome });
}

/** Os nomes de todas as ações do lote (à vista e no "Mais"), na ordem; fecha o "Mais" se abriu. */
export async function nomesDasAcoesDoLote(page: Page): Promise<string[]> {
  const barra = barraDeSelecao(page);
  await expect(barra.getByRole('button', { name: /^Registrar pagamento \(\d+\)$/ })).toBeVisible();
  const nomes = (await barra.getByRole('button').allInnerTexts()).map((t) => t.trim())
    .filter((t) => t && !['Limpar seleção', 'Selecionar todas desta página', 'Desmarcar as desta página'].includes(t));
  const mais = barra.getByRole('button', { name: MAIS_DO_LOTE });
  if (!(await mais.count())) return nomes;
  await mais.click();
  const menu = page.getByRole('dialog', { name: MAIS_DO_LOTE });
  const doMenu = (await menu.getByRole('button').allInnerTexts()).map((t) => t.split('\n')[0].trim()).filter((t) => t && t !== 'Fechar');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  return [...nomes.filter((t) => t !== 'Mais'), ...doMenu];
}

/**
 * A ação do lote está apagada e diz por quê: à vista (o motivo é a descrição do botão; na web larga aparece na dica ao passar
 * o mouse, abaixo de 768 px fica escrito sob o botão) ou no "Mais" (o motivo é o detalhe do item). Devolve a ação.
 */
export async function esperarAcaoApagada(page: Page, nome: RegExp, motivo: string): Promise<Locator> {
  const acao = await acaoDoLote(page, nome);
  await expect(acao).toBeDisabled();
  await acao.hover();
  await expect(page.getByText(motivo).filter({ visible: true }).first()).toBeVisible();
  return acao;
}

/** Fecha o "Mais" do lote se ele estiver aberto (as ações à vista não abrem nada). */
export async function fecharMaisDoLote(page: Page): Promise<void> {
  const menu = page.getByRole('dialog', { name: MAIS_DO_LOTE });
  if (!(await menu.count())) return;
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
}
