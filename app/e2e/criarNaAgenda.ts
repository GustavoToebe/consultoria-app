import { expect, type Locator, type Page } from '@playwright/test';

/** A janela "Criar" da Agenda (29/12): o menu de dois itens, as linhas que abrem no lugar e a hora com a lista ao focar (PC) ou na folha (celular). */
export type TipoDoCriar = 'Compromisso com aluno' | 'Evento pessoal';

export async function abrirLinha(folha: Locator, nome: string) {
  await folha.getByRole('button', { name: new RegExp(`^${nome}: `) }).and(folha.locator('[data-linha]')).click();
}

/** Abre todas as linhas fechadas. Na janela grande não há nenhuma. */
export async function abrirLinhas(folha: Locator) {
  const fechadas = folha.locator('[data-linha]');
  // `count()` não espera: antes de a folha desenhar ele diz zero e nada se abre.
  await expect(folha.getByLabel('Data', { exact: true }).or(fechadas).first()).toBeVisible();
  for (let faltam = await fechadas.count(); faltam > 0; faltam -= 1) {
    await fechadas.first().click();
    await expect(fechadas).toHaveCount(faltam - 1);
  }
}

/** O nome da janela de criação: "Criar" no celular; no PC, o do tipo, que muda ao trocar o tipo. */
export const JANELA_CRIAR = /^(Criar|Novo compromisso|Novo evento pessoal)$/;

/** "Criar" › o tipo; devolve a janela com as linhas fechadas, como abre. No PC o tipo já veio do menu: sem o seletor. */
export async function abrirCriar(page: Page, tipo: TipoDoCriar): Promise<Locator> {
  await page.getByRole('button', { name: 'Criar', exact: true }).click();
  await page.getByRole('menu', { name: 'Criar' }).getByRole('menuitem', { name: tipo, exact: true }).click();
  const evento = tipo === 'Evento pessoal';
  if (page.viewportSize()!.width >= 768) {
    await expect(page.getByRole('dialog', { name: evento ? 'Novo evento pessoal' : 'Novo compromisso', exact: true })).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: 'O que criar' })).toHaveCount(0);
  } else await expect(page.getByRole('dialog', { name: 'Criar', exact: true }).getByRole('radio', { name: evento ? tipo : 'Compromisso', exact: true, checked: true })).toBeVisible();
  return page.getByRole('dialog', { name: JANELA_CRIAR });
}

/** A janela com o seletor de tipo: no PC pela tecla C (o menu já escolhe o tipo); no celular, pelo menu. */
export async function abrirCriarComSeletor(page: Page, tipo: TipoDoCriar): Promise<Locator> {
  if (page.viewportSize()!.width < 768) return abrirCriar(page, tipo);
  await expect(page.getByRole('button', { name: 'Criar', exact: true })).toBeVisible();
  await page.keyboard.press('c');
  const folha = page.getByRole('dialog', { name: JANELA_CRIAR });
  await folha.getByRole('radio', { name: tipo === 'Evento pessoal' ? tipo : 'Compromisso', exact: true }).click();
  return folha;
}

/** "Início" ou "Fim": no PC é um combobox; no celular, um campo com o relógio ao lado. */
export const campoDeHora = (folha: Locator, nome: 'Início' | 'Fim') => folha.locator(`input[aria-label="${nome}"]`);

/** Escolhe na lista de 15 em 15 min. A opção do fim diz a duração ("10:30, 1 h 30 min"). */
export async function escolherHora(page: Page, folha: Locator, nome: 'Início' | 'Fim', opcao: string) {
  const relogio = folha.getByRole('button', { name: `Escolher ${nome.toLowerCase()} na lista`, exact: true });
  const naFolha = page.viewportSize()!.width < 768;
  if (naFolha) await relogio.click(); else await campoDeHora(folha, nome).click();
  const lista = naFolha ? page.getByRole('dialog', { name: `${nome} (Brasília)`, exact: true }) : page.getByRole('listbox', { name: `${nome} (Brasília)`, exact: true });
  await lista.getByRole(naFolha ? 'radio' : 'option', { name: opcao, exact: true }).click();
  await expect(lista).toBeHidden();
  await expect(campoDeHora(folha, nome)).toHaveValue(opcao.slice(0, 5));
}
