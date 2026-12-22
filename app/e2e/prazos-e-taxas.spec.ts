import { expect, test, type Page } from '@playwright/test';

import type { OvertrainingPayConfigResponse, TaxasOvertrainingPayResponse } from '../src/api/financeiroOvertrainingPay';
import { fixarHoje } from './aluno';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { estadoFinanceiro, RECEBIMENTO_CONFIGURADO, rotasDoFinanceiro } from './financeiro-falso';

/**
 * Folha "Prazos e taxas" do Overtraining Pay, aberta do passo 1 da homologação (`docs/planos/overtraining-pay-taxas-21-12.md`).
 * Taxas fictícias de propósito (não são as do Asaas): o app só mostra o que a API manda. `CAPTURAS` = pasta das capturas.
 */
const LARGURAS = [390, 1280] as const;

const CONFIG: OvertrainingPayConfigResponse = {
  situacao: 'NAO_CONFIGURADA', etapas: null, tipoPessoa: null, documentoMascarado: null, nomeTitular: null, emailFinanceiro: null,
  telefoneMascarado: null, cep: null, enderecoResumo: null, rendaMensalCentavos: null, bancoCodigo: null, bancoNome: null, tipoConta: null,
  agenciaMascarada: null, contaMascarada: null, repasseAutomatico: true, onboardingUrl: null, cobrancasLiquidadas: 0, homologadaEm: null, versao: null,
};

const taxa = (codigo: string, valorFixoCentavos: number, percentualMilesimos: number, prazoDias: number | null, franquiaMensal: number | null = null) =>
  ({ codigo, descricao: null, valorFixoCentavos, percentualMilesimos, unidade: 'por transação', franquiaMensal, prazoDias });

const TAXAS: TaxasOvertrainingPayResponse = {
  disponivel: true,
  aviso: 'Valores fictícios do teste.',
  atualizadoEm: '2026-10-10T15:30:00Z',
  taxas: [taxa('PIX', 150, 0, 1), taxa('BOLETO', 300, 0, null), taxa('CREDITO_1X', 50, 2000, 20), taxa('CREDITO_2_A_6', 50, 5000, 20), taxa('PIX_SAIDA', 100, 0, 0, 10), taxa('TED', 700, 0, null)],
  split: { modo: 'ISENTO', percentualBps: 0 },
};
const FORA_DO_AR: TaxasOvertrainingPayResponse = { ...TAXAS, disponivel: false, aviso: 'Não foi possível ler as taxas do Asaas agora. Tente de novo em alguns minutos.', atualizadoEm: null, taxas: [] };

/** Uma resposta por busca; a última se repete. Número = status de erro. */
async function abrirRecebimento(page: Page, largura: number, respostas: (TaxasOvertrainingPayResponse | number)[], opcoes: { tema?: string; config?: OvertrainingPayConfigResponse; alterar?: boolean } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  await page.addInitScript(([id, tema]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema })), [TREINADOR.id, opcoes.tema ?? 'CLARO'] as const);
  let busca = 0;
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      pagamentosHabilitados: true, overtrainingPayHabilitado: true,
      permissoes: [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER', ...(opcoes.alterar === false ? [] : ['FINANCEIRO_ALTERAR'])],
    })),
    ...rotasDoFinanceiro(estadoFinanceiro({ recebimento: { ...RECEBIMENTO_CONFIGURADO } })),
    'GET /inscricoes': { corpo: [] },
    'GET /financeiro/overtraining-pay': { corpo: opcoes.config ?? CONFIG },
    'GET /financeiro/overtraining-pay/taxas': (_p, route) => {
      const r = respostas[Math.min(busca++, respostas.length - 1)];
      return typeof r === 'number' ? route.fulfill({ status: r, contentType: 'application/json', body: JSON.stringify({ codigo: 'ERRO_INTERNO', mensagem: 'Falha simulada.' }) }) : json(route, r);
    },
  });
  await page.goto('/treinador/financeiro?aba=recebimento');
  return api;
}

const folhaDe = (page: Page) => page.getByRole('dialog', { name: 'Prazos e taxas' });
async function abrirFolha(page: Page) {
  await page.getByRole('button', { name: 'Ver prazos e taxas' }).click();
  await expect(folhaDe(page)).toBeVisible();
  return folhaDe(page);
}
async function capturar(page: Page, nome: string) {
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${nome}.png` });
}
async function semRolagemHorizontal(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

for (const largura of LARGURAS) {
  test(`passo 1 explica o Asaas e a folha simula cada forma em ${largura}px`, async ({ page }) => {
    const api = await abrirRecebimento(page, largura, [TAXAS]);
    await expect(page.getByText('Como o Asaas funciona')).toBeVisible();
    for (const nome of ['Quem recebe', 'Quando cai', 'Quando você pode sacar']) await expect(page.getByText(nome, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Ver prazos e taxas' }).scrollIntoViewIfNeeded();
    await capturar(page, `passo1-${largura}`);

    const folha = await abrirFolha(page);
    await expect(folha.getByLabel('Quanto o aluno paga')).toHaveValue(/R\$\s?100,00/);
    await expect(folha.getByRole('button', { name: /^Cartão, você recebe R\$\s97,50$/ })).toHaveAttribute('aria-expanded', 'false');
    await expect(folha.getByRole('button', { name: /^Boleto, você recebe R\$\s97,00$/ })).toBeVisible();
    // Parcelado não aparece: a cobrança do app é à vista.
    await expect(folha.getByText(/2 a 6/)).toHaveCount(0);
    await capturar(page, `folha-fechada-${largura}`);

    // Pelo teclado, como no acordeão da APG.
    const pix = folha.getByRole('button', { name: /^Pix, você recebe R\$\s98,50$/ });
    await pix.focus();
    await page.keyboard.press('Enter');
    await expect(pix).toHaveAttribute('aria-expanded', 'true');
    await expect(folha.getByRole('listitem').filter({ hasText: 'Prazo para receber' })).toContainText('1 dia');
    await pix.click();

    // Prazo sem valor é "—".
    const boleto = folha.getByRole('button', { name: /^Boleto,/ });
    await boleto.click();
    await expect(folha.getByRole('listitem').filter({ hasText: 'Prazo para receber' })).toContainText('—');
    await boleto.click();

    await folha.getByRole('button', { name: /^Cartão,/ }).click();
    await expect(folha.getByText(/R\$\s0,50 \+ 2% por transação/)).toBeVisible();
    await folha.getByRole('button', { name: 'Transferência' }).click();
    await expect(folha.getByText('As primeiras 10 do mês são grátis.')).toBeVisible();
    await capturar(page, `folha-aberta-${largura}`);

    // Outro valor refaz a conta; sem valor, "—" (nunca zero).
    const campo = folha.getByLabel('Quanto o aluno paga');
    await campo.fill('200');
    await expect(folha.getByRole('button', { name: /^Pix, você recebe R\$\s198,50$/ })).toBeVisible();
    await campo.fill('');
    await expect(folha.getByRole('button', { name: 'Pix, você recebe —' })).toBeVisible();
    await expect(folha.getByText('Informe um valor para ver quanto você recebe.')).toBeVisible();

    await semRolagemHorizontal(page);
    await page.keyboard.press('Escape');
    await expect(folha).toBeHidden();
    await expect(page.getByRole('button', { name: 'Ver prazos e taxas' })).toBeFocused();
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`Central fora do ar em ${largura}px: "—", o aviso e tentar de novo`, async ({ page }) => {
    await abrirRecebimento(page, largura, [FORA_DO_AR, TAXAS], { tema: 'ESCURO' });
    const folha = await abrirFolha(page);
    await expect(folha.getByText(FORA_DO_AR.aviso!)).toBeVisible();
    for (const forma of ['Cartão', 'Pix', 'Boleto']) await expect(folha.getByRole('button', { name: `${forma}, você recebe —` })).toBeVisible();
    await capturar(page, `fora-do-ar-escuro-${largura}`);
    await folha.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(folha.getByRole('button', { name: /^Pix, você recebe R\$\s98,50$/ })).toBeVisible();
    await expect(folha.getByText(FORA_DO_AR.aviso!)).toHaveCount(0);
  });

  test(`erro da API em ${largura}px: mensagem com tentar de novo`, async ({ page }) => {
    await abrirRecebimento(page, largura, [500, TAXAS]);
    const folha = await abrirFolha(page);
    await expect(folha.getByRole('alert')).toBeVisible();
    await expect(folha.getByRole('button', { name: /^Pix/ })).toHaveCount(0);
    await capturar(page, `erro-${largura}`);
    await folha.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(folha.getByRole('button', { name: /^Pix, você recebe R\$\s98,50$/ })).toBeVisible();
  });
}

test('retenção da plataforma vira linha própria e entra na conta', async ({ page }) => {
  await abrirRecebimento(page, 390, [{ ...TAXAS, split: { modo: 'TAXA_PLATAFORMA', percentualBps: 1000 } }], { tema: 'ESCURO' });
  const folha = await abrirFolha(page);
  await folha.getByRole('button', { name: /^Pix, você recebe R\$\s88,50$/ }).click();
  await expect(folha.getByRole('listitem').filter({ hasText: 'Taxa da plataforma' })).toContainText('10% por cobrança');
  await capturar(page, 'plataforma-escuro-390');
});

test('abatimento da mensalidade é só uma nota, fora da conta', async ({ page }) => {
  await abrirRecebimento(page, 390, [{ ...TAXAS, split: { modo: 'ABATER_MENSALIDADE', percentualBps: 1000 } }]);
  const folha = await abrirFolha(page);
  await expect(folha.getByRole('button', { name: /^Pix, você recebe R\$\s98,50$/ })).toBeVisible();
  await expect(folha.getByText(/depende da fatura do mês e não entra na simulação/)).toBeVisible();
});

test('conta ativa e só leitura: sem a explicação, com o botão', async ({ page }) => {
  await abrirRecebimento(page, 1280, [TAXAS], { config: { ...CONFIG, situacao: 'ATIVA', nomeTitular: 'Treinadora Teste', versao: 1 }, alterar: false });
  await expect(page.getByRole('button', { name: 'Ver prazos e taxas' })).toBeVisible();
  await expect(page.getByText('Como o Asaas funciona')).toHaveCount(0);
  await capturar(page, 'ativa-leitura-1280');
  await abrirFolha(page);
});
