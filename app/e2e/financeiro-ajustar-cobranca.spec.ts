import { expect, test, type Page } from '@playwright/test';

import type { CobrancaResponse } from '../src/api/financeiroTipos';
import { fixarHoje } from './aluno';
import { simularApi } from './api-falsa';
import { abrirMaisDaCobranca, botaoMaisDaCobranca, modalDaCobranca } from './modal-da-cobranca';
import {
  AJUSTE_PERMITIDO, COBRANCA_ATRASADA, estadoDoAjuste, estadoFinanceiro, rotasDoAjusteDeCobranca, rotasDoFinanceiro, sessaoComFinanceiro,
  type EstadoDoAjuste, type EstadoFinanceiro,
} from './financeiro-falso';

/**
 * Ajustes de cobrança (item 5 de `docs/planos/inadimplencia.md`, D4): no modal da cobrança em aberto (D18), "Mudar vencimento"
 * na barra de ações e "Dar desconto" no ⋯ (só com FINANCEIRO_ALTERAR); o vencimento desabilitado com o motivo escrito
 * quando a API não deixa, e o desconto fora da folha quando não vale (Kiwify, contrato fechado, acordo); o valor final do desconto vem sempre da prévia do servidor (resposta fora de ordem descartada); confirmação
 * por painel; erros da API no campo; e, depois, "Valor original" e "Vencimento original" no detalhe, sem o motivo digitado
 * em lugar nenhum. Relógio em 19/10/2026; só dados fictícios, API simulada.
 */

const CAPTURAS = 'test-results/financeiro-ajustar-cobranca';
const MOTIVO_DIGITADO = 'Combinado por telefone com a aluna';
const MOTIVO_KIWIFY = 'Mensalidade cobrada pela Kiwify: ajuste o vencimento e o valor lá.';
const MOTIVO_SEM_DESCONTO = 'Parcela de acordo: o valor segue o combinado. Para mudar o valor, desfaça o acordo e renegocie.';

/** O modal da cobrança da Bruna (D18): o ⋯ e as folhas de ajuste abrem por cima dele, cada um um diálogo com nome. */
const modalDaBruna = (page: Page) => modalDaCobranca(page, 'Bruna Teste');
const abrirDarDesconto = async (page: Page) => (await abrirMaisDaCobranca(page, modalDaBruna(page))).getByRole('button', { name: /^Dar desconto/ }).click();

/** R$ 150,00, venceu em 05/10/2026 (14 dias de atraso), versão 0, ajuste permitido. */
const VENCIDA: CobrancaResponse = { ...COBRANCA_ATRASADA, alunoNome: 'Bruna Teste', criadoEm: '2026-09-28T12:00:00Z', ajuste: { ...AJUSTE_PERMITIDO } };

async function abrir(page: Page, largura: number, cobranca: CobrancaResponse, ajuste: EstadoDoAjuste = estadoDoAjuste(), permissoes?: string[]) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  const estado: EstadoFinanceiro = estadoFinanceiro({ cobrancas: [{ ...cobranca }] });
  const api = await simularApi(page, {
    ...(await sessaoComFinanceiro(page, permissoes)), ...rotasDoFinanceiro(estado), ...rotasDoAjusteDeCobranca(estado, ajuste),
  });
  await page.goto('/treinador/financeiro?aba=cobrancas&filtro=nenhum');
  await page.getByRole('button', { name: 'Abrir cobrança de Bruna Teste' }).click();
  return { ...api, estado };
}

const corpos = (ajuste: EstadoDoAjuste, rota: 'vencimento' | 'previa' | 'desconto') => ajuste.recebidos.filter((r) => r.rota === rota).map((r) => r.corpo);

async function semRolagemHorizontal(page: Page) {
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sobra).toBeLessThanOrEqual(0);
}

for (const largura of [390, 1280]) {
  test(`${largura}px: mudar vencimento com resumo, painel e "Vencimento original" depois, sem o motivo à vista`, async ({ page }) => {
    const ajuste = estadoDoAjuste();
    const { errosDaPagina } = await abrir(page, largura, VENCIDA, ajuste);
    const detalhe = modalDaBruna(page);
    // D18: "Mudar vencimento" na barra; "Dar desconto" no ⋯, habilitado.
    await expect(detalhe.getByRole('button', { name: 'Mudar vencimento' })).toBeEnabled();
    const mais = await abrirMaisDaCobranca(page, detalhe);
    await expect(mais.getByRole('button', { name: /^Dar desconto/ })).toBeEnabled();
    await mais.getByRole('button', { name: 'Fechar' }).click();
    await expect(mais).toHaveCount(0);
    await detalhe.getByRole('button', { name: 'Mudar vencimento' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${CAPTURAS}/detalhe-${largura}.png` });
    await detalhe.getByRole('button', { name: 'Mudar vencimento' }).click();

    const folha = page.getByRole('dialog', { name: 'Mudar vencimento' });
    // Sem data: o erro no campo e nenhum pedido.
    await folha.getByRole('button', { name: 'Mudar vencimento' }).click();
    await expect(folha.getByText('Informe a nova data de vencimento.')).toBeVisible();
    // Antes de hoje: a regra local, sem chamar a API.
    await folha.getByLabel('Novo vencimento').fill('18/10/2026');
    await expect(folha.getByText('A nova data não pode ser antes de hoje.')).toBeVisible();
    expect(corpos(ajuste, 'vencimento')).toHaveLength(0);

    await folha.getByLabel('Novo vencimento').fill('10/11/2026');
    await expect(folha.getByText('Vence em 05/10/2026 → 10/11/2026')).toBeVisible();
    await folha.getByLabel('Motivo (opcional)').fill(MOTIVO_DIGITADO);
    await expect(folha.getByText(`Só a equipe vê; o aluno não. ${MOTIVO_DIGITADO.length} de 300 caracteres.`)).toBeVisible();
    await semRolagemHorizontal(page);
    await page.screenshot({ path: `${CAPTURAS}/vencimento-${largura}.png` });

    await folha.getByRole('button', { name: 'Mudar vencimento' }).click();
    const painel = page.getByRole('alertdialog');
    await expect(painel.getByText(/Vence em 05\/10\/2026 → 10\/11\/2026\./)).toBeVisible();
    await page.screenshot({ path: `${CAPTURAS}/vencimento-painel-${largura}.png` });
    await painel.getByRole('button', { name: 'Mudar vencimento' }).dblclick();

    await expect(page.getByText('Vencimento mudado para 10/11/2026.')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(corpos(ajuste, 'vencimento')).toEqual([{ vencimento: '2026-11-10', motivo: MOTIVO_DIGITADO, versao: 0 }]);

    // A lista recarregou: a cobrança aberta de novo mostra a data nova e a original; o motivo não aparece em lugar nenhum.
    await page.getByRole('button', { name: 'Abrir cobrança de Bruna Teste' }).click();
    await expect(modalDaBruna(page).getByLabel('Vencimento: 10/11/2026')).toBeVisible();
    await expect(modalDaBruna(page).getByRole('group', { name: 'Contrato e acordo' }).getByText('Vencimento original 05/10/2026')).toBeVisible();
    await expect(page.getByText(MOTIVO_DIGITADO)).toHaveCount(0);
    await page.screenshot({ path: `${CAPTURAS}/vencimento-depois-${largura}.png` });
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: dar desconto em percentual, só com a prévia do servidor (fora de ordem descartada) e "Valor original" depois`, async ({ page }) => {
    // A primeira prévia demora: chega depois da segunda e não pode valer.
    const ajuste = estadoDoAjuste({ atrasosDaPrevia: [1_500, 0] });
    const { errosDaPagina } = await abrir(page, largura, VENCIDA, ajuste);
    await abrirDarDesconto(page);
    const folha = page.getByRole('dialog', { name: 'Dar desconto' });

    // Sem desconto: confirmar desabilitado com o motivo escrito.
    await expect(folha.getByRole('button', { name: 'Dar desconto' })).toBeDisabled();
    await expect(folha.getByText('Informe o desconto para ver o valor final.')).toBeVisible();

    await folha.getByRole('radio', { name: 'Percentual (%)' }).click();
    const campo = folha.getByLabel('Percentual do desconto');
    await campo.fill('1');
    await expect.poll(() => corpos(ajuste, 'previa').length).toBe(1);
    await campo.fill('10');
    await expect(folha.getByLabel(/^Valor final: R\$\s135,00$/)).toBeVisible();
    await expect(folha.getByLabel(/^Valor atual: R\$\s150,00$/)).toBeVisible();
    await expect(folha.getByLabel(/^Desconto: −R\$\s15,00$/)).toBeVisible();
    // A resposta atrasada (1 % = R$ 148,50) chega depois e é ignorada.
    await expect.poll(() => ajuste.previasRespondidas, { timeout: 5_000 }).toBe(2);
    // Um instante para a página processar a resposta atrasada antes de conferir que ela não pintou nada.
    await page.waitForTimeout(300);
    await expect(folha.getByLabel(/^Valor final: R\$\s135,00$/)).toBeVisible();
    await expect(folha.getByText(/148,50/)).toHaveCount(0);
    expect(corpos(ajuste, 'previa')).toEqual([{ percentual: 1 }, { percentual: 10 }]);
    await semRolagemHorizontal(page);
    await page.screenshot({ path: `${CAPTURAS}/desconto-${largura}.png` });

    await folha.getByRole('button', { name: 'Dar desconto' }).click();
    const painel = page.getByRole('alertdialog');
    await expect(painel.getByText(/Valor atual R\$\s150,00 · Desconto R\$\s15,00 · Valor final R\$\s135,00/)).toBeVisible();
    await page.screenshot({ path: `${CAPTURAS}/desconto-painel-${largura}.png` });
    await painel.getByRole('button', { name: 'Dar desconto' }).click();

    await expect(page.getByText(/Desconto dado\. A cobrança passou a R\$\s135,00\./)).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Sem motivo digitado, o campo nem vai.
    expect(corpos(ajuste, 'desconto')).toEqual([{ percentual: 10, versao: 0 }]);

    await page.getByRole('button', { name: 'Abrir cobrança de Bruna Teste' }).click();
    await expect(modalDaBruna(page).getByLabel(/^Valor: R\$\s135,00$/)).toBeVisible();
    await expect(modalDaBruna(page).getByText(/^Valor original R\$\s150,00$/)).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: desconto em reais que zera a cobrança: a mensagem da API no campo e confirmar desabilitado`, async ({ page }) => {
    const ajuste = estadoDoAjuste();
    const { errosDaPagina } = await abrir(page, largura, VENCIDA, ajuste);
    await abrirDarDesconto(page);
    const folha = page.getByRole('dialog', { name: 'Dar desconto' });
    await folha.getByLabel('Valor do desconto').pressSequentially('15000');
    await expect(folha.getByLabel('Valor do desconto')).toHaveValue(/R\$\s150,00/);
    await expect(folha.getByText('O valor final precisa ser de pelo menos R$ 0,01.')).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Dar desconto' })).toBeDisabled();
    await expect(folha.getByText('Corrija o desconto para ver o valor final.')).toBeVisible();
    await page.screenshot({ path: `${CAPTURAS}/desconto-erro-${largura}.png` });
    expect(corpos(ajuste, 'desconto')).toHaveLength(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: ajuste indisponível (Kiwify): "Mudar vencimento" desabilitado, sem "Dar desconto" e o motivo escrito uma vez`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, {
      ...VENCIDA, ajuste: { permitido: false, motivo: MOTIVO_KIWIFY, descontoPermitido: false, descontoMotivo: MOTIVO_KIWIFY },
    });
    const detalhe = modalDaBruna(page);
    await expect(detalhe.getByRole('button', { name: /^Mudar vencimento/ })).toBeDisabled();
    await expect(detalhe.getByText(MOTIVO_KIWIFY, { exact: true })).toHaveCount(1);
    // D18: "Dar desconto" moraria no ⋯ (que tem outras ações); não está lá.
    const mais = await abrirMaisDaCobranca(page, detalhe);
    await expect(mais.getByRole('button', { name: /^Cancelar cobrança/ })).toBeVisible();
    await expect(mais.getByRole('button', { name: /^Dar desconto/ })).toHaveCount(0);
    await mais.getByRole('button', { name: 'Fechar' }).click();
    await expect(mais).toHaveCount(0);
    await detalhe.getByText(MOTIVO_KIWIFY, { exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${CAPTURAS}/indisponivel-${largura}.png` });
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: parcela de contrato fechado ou acordo: só "Mudar vencimento", sem "Dar desconto", e o motivo do desconto escrito`, async ({ page }) => {
    const ajuste = estadoDoAjuste();
    const { errosDaPagina } = await abrir(page, largura, {
      ...VENCIDA, ajuste: { ...AJUSTE_PERMITIDO, descontoPermitido: false, descontoMotivo: MOTIVO_SEM_DESCONTO },
    }, ajuste);
    const detalhe = modalDaBruna(page);
    await expect(detalhe.getByRole('button', { name: 'Mudar vencimento' })).toBeEnabled();
    // O motivo de não haver desconto fica em "Contrato e acordo", uma vez.
    await expect(detalhe.getByText(MOTIVO_SEM_DESCONTO, { exact: true })).toHaveCount(1);
    await expect(detalhe.getByRole('group', { name: 'Contrato e acordo' }).getByText(MOTIVO_SEM_DESCONTO, { exact: true })).toBeVisible();
    const mais = await abrirMaisDaCobranca(page, detalhe);
    await expect(mais.getByRole('button', { name: /^Cancelar cobrança/ })).toBeVisible();
    await expect(mais.getByRole('button', { name: /^Dar desconto/ })).toHaveCount(0);
    await mais.getByRole('button', { name: 'Fechar' }).click();
    await expect(mais).toHaveCount(0);
    await detalhe.getByRole('button', { name: 'Mudar vencimento' }).scrollIntoViewIfNeeded();
    await semRolagemHorizontal(page);
    await page.screenshot({ path: `${CAPTURAS}/sem-desconto-${largura}.png` });
    // O vencimento continua valendo: abre a folha própria.
    await detalhe.getByRole('button', { name: 'Mudar vencimento' }).click();
    await expect(page.getByRole('dialog', { name: 'Mudar vencimento' })).toBeVisible();
    expect(corpos(ajuste, 'previa')).toHaveLength(0);
    expect(errosDaPagina).toEqual([]);
  });
}

test('conflito ao mudar o vencimento: avisa, recarrega e fecha', async ({ page }) => {
  const ajuste = estadoDoAjuste({ recusa: { rota: 'vencimento', status: 409, codigo: 'CONFLITO_EDICAO', mensagem: 'Alguém alterou este registro.' } });
  const { errosDaPagina } = await abrir(page, 1280, VENCIDA, ajuste);
  await modalDaBruna(page).getByRole('button', { name: 'Mudar vencimento' }).click();
  const folha = page.getByRole('dialog', { name: 'Mudar vencimento' });
  await folha.getByLabel('Novo vencimento').fill('10/11/2026');
  await folha.getByRole('button', { name: 'Mudar vencimento' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Mudar vencimento' }).click();
  await expect(page.getByText('A cobrança foi alterada em outro lugar. Recarregamos para você conferir.')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

test('ajuste que deixou de valer ao confirmar o desconto: a mensagem da API no campo', async ({ page }) => {
  const ajuste = estadoDoAjuste({ recusa: { rota: 'desconto', status: 409, codigo: 'AJUSTE_INDISPONIVEL', mensagem: 'Há um pagamento em andamento no Overtraining Pay.' } });
  const { errosDaPagina } = await abrir(page, 390, VENCIDA, ajuste);
  await abrirDarDesconto(page);
  const folha = page.getByRole('dialog', { name: 'Dar desconto' });
  await folha.getByLabel('Valor do desconto').pressSequentially('1000');
  await expect(folha.getByLabel(/^Valor final: R\$\s140,00$/)).toBeVisible();
  await folha.getByRole('button', { name: 'Dar desconto' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Dar desconto' }).click();
  await expect(folha.getByText('Há um pagamento em andamento no Overtraining Pay.')).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Dar desconto' })).toBeDisabled();
  await page.screenshot({ path: `${CAPTURAS}/desconto-indisponivel-390.png` });
  expect(errosDaPagina).toEqual([]);
});

test('sem FINANCEIRO_ALTERAR, nem "Mudar vencimento" nem o ⋯ (onde mora o "Dar desconto") aparecem', async ({ page }) => {
  await abrir(page, 1280, VENCIDA, estadoDoAjuste(), ['FINANCEIRO_LER']);
  const detalhe = modalDaBruna(page);
  await expect(detalhe.getByLabel(/^Vencimento: 05\/10\/2026/)).toBeVisible();
  await expect(detalhe.getByRole('button', { name: /^Mudar vencimento/ })).toHaveCount(0);
  await expect(botaoMaisDaCobranca(detalhe)).toHaveCount(0);
});

test('na cobrança paga, nem "Mudar vencimento" nem "Dar desconto" aparecem (nem desabilitados)', async ({ page }) => {
  const paga: CobrancaResponse = {
    ...VENCIDA, situacao: 'PAGA', vencida: false, diasDeAtraso: null, pagoEm: '2026-10-15', forma: 'PIX_DIRETO', provedor: 'MANUAL', baixaPorNome: 'Treinador Teste',
  };
  await abrir(page, 1280, paga);
  const detalhe = modalDaBruna(page);
  await expect(detalhe.getByText('Paga', { exact: true })).toBeVisible();
  await expect(detalhe.getByRole('button', { name: /^Mudar vencimento/ })).toHaveCount(0);
  const mais = await abrirMaisDaCobranca(page, detalhe);
  await expect(mais.getByRole('button', { name: /^Desfazer baixa/ })).toBeVisible();
  await expect(mais.getByRole('button', { name: /^Dar desconto/ })).toHaveCount(0);
});
