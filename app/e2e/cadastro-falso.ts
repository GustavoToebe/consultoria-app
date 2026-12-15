import { expect, type Page } from '@playwright/test';

/*
 * Preenche o cadastro de treinador em 3 passos (Conta, Dados, Endereço) com dados fictícios. O CEP 85800-000 é o que a
 * `rotasDoCadastroDeTreinador` da api-falsa acha (preenche rua, bairro, cidade e UF); o número é digitado.
 */

export const CPF_FICTICIO = '529.982.247-25';
export const CNPJ_FICTICIO = '11.222.333/0001-81';

export async function preencherConta(page: Page, email = 'nova@exemplo.test') {
  await page.getByLabel('Nome da consultoria').fill('Consultoria Fictícia');
  await page.getByLabel('Seu nome').fill('Pessoa Fictícia');
  await page.getByLabel('E-mail', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Dados' })).toBeVisible();
}

export async function preencherDados(page: Page) {
  await page.getByRole('radio', { name: 'Pessoa física' }).click();
  await page.getByLabel('CPF', { exact: true }).fill(CPF_FICTICIO);
  await page.getByLabel('Nome completo').fill('Pessoa Fictícia da Silva');
  await page.getByLabel('WhatsApp', { exact: true }).pressSequentially('45999998888');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Endereço' })).toBeVisible();
}

/** CEP achado pela busca: só o número fica para digitar. */
export async function preencherEndereco(page: Page) {
  await page.getByLabel('CEP').fill('85800-000');
  await expect(page.getByLabel('Rua, avenida…')).toHaveValue('Rua Fictícia');
  await page.getByLabel('Número').fill('100');
}

export async function preencherAteOEndereco(page: Page, email?: string) {
  await preencherConta(page, email);
  await preencherDados(page);
}

export async function preencherTudo(page: Page, email?: string) {
  await preencherAteOEndereco(page, email);
  await preencherEndereco(page);
}
