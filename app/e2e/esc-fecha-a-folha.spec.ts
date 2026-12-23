import { expect, test, type Page } from '@playwright/test';

import type { CobrancaResponse } from '../src/api/financeiroTipos';
import { simularApi } from './api-falsa';
import { fixarHoje } from './aluno';
import { COBRANCA_ATRASADA, estadoFinanceiro, RECEBIMENTO_CONFIGURADO, rotasDoFinanceiro, sessaoComFinanceiro } from './financeiro-falso';
import { abrirMaisDaCobranca, modalDaCobranca } from './modal-da-cobranca';

/**
 * O Esc nas folhas (`ui/Folha`), pelo modal da cobrança (Financeiro › Cobranças): fecha só a camada de cima (menu ⋯ ou
 * confirmação → a folha), segurar o Esc não fecha duas camadas, e fechar depois de trocar de cobrança (← → ou os botões do
 * topo), pelo Esc, pelo X ou pelo voltar do navegador, fecha de verdade, sem reabrir a primeira. Relógio em 19/10/2026; só dados fictícios, API simulada.
 */

const CAPTURAS = 'test-results/esc-fecha-a-folha';

const cobranca = (n: number, alunoNome: string): CobrancaResponse => ({
  ...COBRANCA_ATRASADA, id: `c0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, alunoNome, criadoEm: '2026-09-20T12:00:00Z',
});
const BRUNA = cobranca(1, 'Bruna Teste');
const CAIO = cobranca(2, 'Caio Teste');

async function abrirLista(page: Page) {
  await fixarHoje(page);
  const estado = estadoFinanceiro({ cobrancas: [{ ...BRUNA }, { ...CAIO }], recebimento: { ...RECEBIMENTO_CONFIGURADO } });
  const api = await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estado) });
  await page.goto('/treinador/financeiro?aba=cobrancas&filtro=nenhum');
  return api;
}

async function abrirModalDaBruna(page: Page) {
  await page.getByRole('button', { name: 'Abrir cobrança de Bruna Teste' }).click();
  const modal = modalDaCobranca(page, 'Bruna Teste');
  await expect(modal).toBeVisible();
  return modal;
}

/** Fechado de vez: nenhum modal de cobrança, nem depois de o histórico assentar, e o endereço sem a cobrança. */
async function esperarFechadoDeVez(page: Page) {
  await expect(page.getByRole('dialog', { name: /^Cobrança/ })).toHaveCount(0);
  await expect(page).not.toHaveURL(/cobranca=/);
  // A volta do histórico chega depois: o modal não pode reaparecer com a cobrança da entrada de baixo.
  await page.waitForTimeout(1500);
  await expect(page.getByRole('dialog', { name: /^Cobrança/ })).toHaveCount(0);
  await expect(page).not.toHaveURL(/cobranca=/);
  await expect(page).toHaveURL(/filtro=nenhum/);
}

/** Abre "Cancelar cobrança" pelo ⋯ do modal: a confirmação por cima dele. */
async function abrirConfirmacao(page: Page) {
  const menu = await abrirMaisDaCobranca(page, modalDaCobranca(page, 'Bruna Teste'));
  await menu.getByRole('button', { name: /^Cancelar cobrança/ }).click();
  const confirmacao = page.getByRole('alertdialog', { name: 'Cancelar esta cobrança?' });
  await expect(confirmacao).toBeVisible();
  return confirmacao;
}

for (const largura of [1280, 390]) {
  test(`${largura}px: Esc fecha o modal da cobrança aberto pela lista`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirLista(page);
    await abrirModalDaBruna(page);
    await page.keyboard.press('Escape');
    await esperarFechadoDeVez(page);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: depois de trocar de cobrança, Esc e X fecham sem reabrir a primeira`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirLista(page);
    await abrirModalDaBruna(page);
    await page.getByRole('button', { name: 'Próxima cobrança' }).click();
    await expect(modalDaCobranca(page, 'Caio Teste')).toBeVisible();
    // Trocar não mexe no endereço: ele fica com a cobrança com que o modal abriu.
    await expect(page).toHaveURL(new RegExp(`cobranca=${BRUNA.id}`));
    await page.keyboard.press('Escape');
    await esperarFechadoDeVez(page);
    await expect(page.getByRole('button', { name: 'Abrir cobrança de Bruna Teste' })).toBeFocused();

    // De novo, trocando pela seta do teclado e fechando no X.
    await abrirModalDaBruna(page);
    await page.keyboard.press('ArrowRight');
    const caio = modalDaCobranca(page, 'Caio Teste');
    await expect(caio).toBeVisible();
    await caio.getByRole('button', { name: 'Fechar', exact: true }).click();
    await esperarFechadoDeVez(page);
    // O foco volta à linha que abriu o modal (a da Bruna), mesmo fechando na do Caio.
    await expect(page.getByRole('button', { name: 'Abrir cobrança de Bruna Teste' })).toBeFocused();
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: depois de trocar de cobrança, o voltar do navegador fecha sem reabrir a primeira`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirLista(page);
    await abrirModalDaBruna(page);
    await page.keyboard.press('ArrowRight');
    await expect(modalDaCobranca(page, 'Caio Teste')).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`cobranca=${BRUNA.id}`));
    // A entrada da Folha no histórico nasce num `setTimeout`, que o relógio fixo atrasa: voltar antes dela sairia do app.
    await page.waitForFunction(() => (window.history.state as { folhaNivel?: number } | null)?.folhaNivel === 1);
    await page.goBack();
    await esperarFechadoDeVez(page);
    await expect(page.getByRole('button', { name: 'Abrir cobrança de Bruna Teste' })).toBeFocused();
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: com a confirmação por cima, o Esc fecha só ela; o segundo fecha o modal`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina, pedidos } = await abrirLista(page);
    const modal = await abrirModalDaBruna(page);
    await abrirConfirmacao(page);
    await page.screenshot({ path: `${CAPTURAS}/confirmacao-${largura}.png` });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await page.waitForTimeout(500);
    await expect(modal).toBeVisible();
    await page.screenshot({ path: `${CAPTURAS}/depois-do-primeiro-esc-${largura}.png` });
    await page.keyboard.press('Escape');
    await esperarFechadoDeVez(page);
    // Nada foi cancelado.
    expect(pedidos.some((p) => p.metodo === 'POST' && /cancelar/.test(p.caminho))).toBe(false);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: com o menu ⋯ aberto, o Esc fecha só o menu`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirLista(page);
    const modal = await abrirModalDaBruna(page);
    const menu = await abrirMaisDaCobranca(page, modal);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await page.waitForTimeout(500);
    await expect(modal).toBeVisible();
    await page.keyboard.press('Escape');
    await esperarFechadoDeVez(page);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: Esc segurado (repetição do teclado) fecha uma camada só`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirLista(page);
    const modal = await abrirModalDaBruna(page);

    // Confirmação por cima: o primeiro keydown a fecha; as repetições e o keyup não levam o modal junto.
    await abrirConfirmacao(page);
    for (let i = 0; i < 4; i++) await page.keyboard.down('Escape');
    await page.keyboard.up('Escape');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await page.waitForTimeout(500);
    await expect(modal).toBeVisible();

    // Menu ⋯ por cima: segurar fecha o menu e o modal fica.
    const menu = await abrirMaisDaCobranca(page, modal);
    for (let i = 0; i < 4; i++) await page.keyboard.down('Escape');
    await page.keyboard.up('Escape');
    await expect(menu).toHaveCount(0);
    await page.waitForTimeout(500);
    await expect(modal).toBeVisible();

    // Só o modal: segurar fecha ele, uma vez.
    for (let i = 0; i < 4; i++) await page.keyboard.down('Escape');
    await page.keyboard.up('Escape');
    await esperarFechadoDeVez(page);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: outra folha comum (Nova cobrança avulsa) também fecha com o Esc`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirLista(page);
    const botao = page.getByRole('button', { name: 'Nova cobrança avulsa' });
    await botao.click();
    const folha = page.getByRole('dialog', { name: 'Nova cobrança avulsa' });
    await expect(folha).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(folha).toHaveCount(0);
    await page.waitForTimeout(500);
    await expect(folha).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}
