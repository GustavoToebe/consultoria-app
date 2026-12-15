import { expect, test, type Locator, type Page } from '@playwright/test';

import type { CobrancaResponse, LembretesDaCobranca } from '../src/api/financeiroTipos';
import { fixarHoje } from './aluno';
import { simularApi } from './api-falsa';
import {
  COBRANCA_ATRASADA, estadoFinanceiro, LINK_DE_PAGAMENTO, RECEBIMENTO_CONFIGURADO, rotasDoFinanceiro, sessaoComFinanceiro, type EstadoFinanceiro,
} from './financeiro-falso';

/**
 * Modal da cobrança (D18, 14/12; antes a folha de 23/11, `docs/planos/folha-da-cobranca.md`): título "Cobrança · <aluno>",
 * "Abrir ficha" e o selo no topo, a origem e o ID com cópia, o valor e o prazo relativo na cor da situação, a barra de ações
 * (sem rodapé fixo), "Cobrar ▾" com WhatsApp, link e mensagem, a linha do tempo com a competência e os blocos ("Como cobrar",
 * "Contrato e acordo", "Pagamento", "Lembretes por e-mail"). Relógio fixo em 19/10/2026; só dados fictícios, API simulada.
 */

const cobranca = (id: string, alunoNome: string, parcial: Partial<CobrancaResponse>): CobrancaResponse => ({
  ...COBRANCA_ATRASADA, id: `c0000000-0000-4000-8000-${id.padStart(12, '0')}`, alunoNome, criadoEm: '2026-09-28T12:00:00Z', ...parcial,
});
/** Em aberto, vence em 26/10 (hoje + 7), sem telefone e sem recebimento online. */
const EM_ABERTO = cobranca('1', 'Bruna Teste', { vencimento: '2026-10-26', vencida: false, diasDeAtraso: null, planoNome: 'Plano Cauã' });
/** Vencida há 14 dias, com recebimento e telefone. */
const VENCIDA = cobranca('2', 'Caio Teste', {});
const PAGA = cobranca('3', 'Dora Teste', {
  situacao: 'PAGA', vencimento: '2026-10-10', vencida: false, diasDeAtraso: null, pagoEm: '2026-10-15', forma: 'PIX_DIRETO', provedor: 'MANUAL',
  baixaPor: 'u1', baixaPorNome: 'Treinador Teste', versao: 1,
});
/** Parcela de um acordo (sem contratação) e parcela de contrato fechado (a mesma `RENEGOCIACAO`, com a contratação). */
const PARCELA_DO_ACORDO = cobranca('4', 'Eva Teste', {
  contratacaoId: null, competencia: null, vencimento: '2026-10-26', vencida: false, diasDeAtraso: null, tipo: 'RENEGOCIACAO',
  descricao: 'Renegociação (Parcela 1/2)', acordoId: 'f0000000-0000-4000-8000-000000000001',
});
const PARCELA_DO_CONTRATO = cobranca('5', 'Fábio Teste', {
  competencia: null, vencimento: '2026-10-26', vencida: false, diasDeAtraso: null, tipo: 'RENEGOCIACAO', descricao: 'Parcela 1/12',
  acordoId: 'f0000000-0000-4000-8000-000000000002',
});
/** Sem telefone e sem lembrete enviado, mas com responsável financeiro. */
const SEM_TELEFONE: LembretesDaCobranca = { itens: [], whatsapp: { telefone: null, mensagem: 'Olá.' }, motivoSemWhatsapp: null, alunoDesligou: false, paraResponsavel: true };
const COM_TUDO: LembretesDaCobranca = {
  itens: [{ id: 'l1', tipo: 'ANTES', situacao: 'ENVIADO', motivo: null, dataPrevista: '2026-10-02', enviadoEm: '2026-10-02T12:07:00Z', atualizadoEm: '2026-10-02T12:07:00Z' }],
  whatsapp: { telefone: '(45) 99999-8888', mensagem: 'Olá, Caio.' }, motivoSemWhatsapp: null, alunoDesligou: false, paraResponsavel: true,
};
const LINHA_DOS_LEMBRETES = 'Os lembretes vão ao responsável.';

async function abrir(page: Page, largura: number, estado: EstadoFinanceiro, nome: string, rotulo = `Abrir cobrança de ${nome}`) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  // A cópia vai para uma variável da página (o Chromium sem permissão recusaria a área de transferência).
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: (texto: string) => { (window as unknown as { __copiado?: string }).__copiado = texto; return Promise.resolve(); } },
    });
  });
  const api = await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estado) });
  // Sem o filtro padrão (A receber): a paga também abre daqui.
  await page.goto('/treinador/financeiro?aba=cobrancas&filtro=nenhum');
  // O rótulo da linha diz o tipo, como o selo: "Abrir parcela do acordo de" só na parcela de acordo de verdade.
  await page.getByRole('button', { name: rotulo }).click();
  // O nome do diálogo é o título: com o menu "Cobrar" ou o ⋯ abertos por cima há outro diálogo na página.
  return { ...api, modal: page.getByRole('dialog', { name: `Cobrança · ${nome}` }) };
}

const cor = (l: Locator) => l.evaluate((el) => getComputedStyle(el).color);
const topo = async (l: Locator) => Math.round((await l.boundingBox())!.y);
const copiado = (page: Page) => page.evaluate(() => (window as unknown as { __copiado?: string }).__copiado);

for (const largura of [390, 1280]) {
  test(`${largura}px: em aberto, sem telefone e sem recebimento online`, async ({ page }) => {
    const estado = estadoFinanceiro({ cobrancas: [EM_ABERTO], lembretesDasCobrancas: { [EM_ABERTO.id]: SEM_TELEFONE } });
    const { modal, errosDaPagina } = await abrir(page, largura, estado, 'Bruna Teste');
    await expect(modal).toBeVisible();
    // Tela inteira no celular; 760 px centralizado no PC.
    const caixa = (await modal.boundingBox())!;
    expect(Math.round(caixa.width)).toBe(largura === 390 ? 390 : 760);

    // Topo: "Abrir ficha" leva à ficha (o nome já está no título); a origem logo abaixo.
    const ficha = modal.getByRole('link', { name: 'Abrir ficha de Bruna Teste' });
    await expect(ficha).toHaveAttribute('href', `/treinador/alunos/${EM_ABERTO.alunoId}?aba=ficha`);
    await expect(modal.getByText('Mensalidade · Plano Cauã')).toBeVisible();
    // Prazo relativo a mais de 3 dias: texto secundário (a cor da origem), não a do selo.
    const prazo = modal.getByText('Vence em 7 dias');
    await expect(prazo).toBeVisible();
    expect(await cor(prazo)).toBe(await cor(modal.getByText('Mensalidade · Plano Cauã')));

    // A linha do tempo (no lugar das quatro datas): os quatro marcos numa linha (390 px ainda cabe) e o chip da competência.
    await expect(modal.getByLabel('Competência: 10/2026')).toBeVisible();
    const marcos = ['Emissão: 28/09/2026', 'Vencimento: 26/10/2026', 'Lembretes: Nenhum enviado', 'Pagamento: —, Em aberto'].map((r) => modal.getByLabel(r));
    for (const m of marcos) await expect(m).toBeVisible();
    expect(new Set(await Promise.all(marcos.map(topo))).size).toBe(1);

    // "Como cobrar": a linha do recebimento com o link "Configurar", o motivo do WhatsApp com "Adicionar telefone" e o responsável.
    const comoCobrar = modal.getByRole('group', { name: 'Como cobrar' });
    await expect(comoCobrar.getByText('Configure o recebimento online para mandar o link.')).toBeVisible();
    await expect(comoCobrar.getByRole('link', { name: 'Configurar o recebimento online' })).toBeVisible();
    await expect(modal.getByText('O aluno não tem telefone no cadastro.')).toHaveCount(1);
    await expect(comoCobrar.getByRole('link', { name: 'Adicionar telefone de Bruna Teste' }))
      .toHaveAttribute('href', `/treinador/alunos/${EM_ABERTO.alunoId}?editar=1`);
    await expect(comoCobrar.getByText(LINHA_DOS_LEMBRETES)).toBeVisible();

    // A barra abaixo do valor, sem rodapé fixo repetindo as ações.
    await expect(modal.locator('[data-rodape-da-folha]')).toHaveCount(0);
    const registrar = modal.getByRole('button', { name: 'Registrar pagamento' });
    await expect(registrar).toBeVisible();
    expect(await topo(registrar)).toBeGreaterThan(await topo(prazo));
    if (largura === 1280) expect(await topo(modal.getByRole('button', { name: 'Cobrar: escolher como' }))).toBe(await topo(registrar));

    // "Cobrar ▾": WhatsApp apagado (o motivo vai no item), link apagado com a frase do recebimento e "Copiar mensagem" copia o texto.
    await modal.getByRole('button', { name: 'Cobrar: escolher como' }).click();
    const cobrar = page.getByRole('dialog', { name: 'Cobrar Bruna Teste' });
    await expect(cobrar.getByRole('button', { name: /^Enviar pelo WhatsApp/ })).toBeDisabled();
    await expect(cobrar.getByRole('button', { name: /^Gerar link de pagamento, Configure o recebimento online/ })).toBeDisabled();
    await cobrar.getByRole('button', { name: /^Copiar mensagem/ }).click();
    await expect(page.getByText('Mensagem copiada.')).toBeVisible();
    expect(await copiado(page)).toBe('Olá.');
    await expect(cobrar).toHaveCount(0);

    // ⋯: Renegociar e, por último, em vermelho, "Cancelar cobrança".
    await modal.getByRole('button', { name: 'Mais ações da cobrança' }).click();
    const mais = page.getByRole('dialog', { name: 'Mais ações' });
    const itens = mais.getByRole('button');
    await expect(mais.getByRole('button', { name: /^Renegociar/ })).toBeVisible();
    await expect(itens.last()).toHaveAccessibleName(/^Cancelar cobrança/);
    await mais.getByRole('button', { name: 'Fechar' }).click();
    await expect(mais).toHaveCount(0);
    await expect(modal).toBeVisible();

    // "Abrir ficha" leva à ficha e fecha o modal.
    await ficha.click();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${EM_ABERTO.alunoId}`));
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: vencida, com recebimento online e telefone; o link, o id encurtado e a cópia do inteiro`, async ({ page }) => {
    const estado = estadoFinanceiro({ cobrancas: [VENCIDA], recebimento: { ...RECEBIMENTO_CONFIGURADO }, lembretesDasCobrancas: { [VENCIDA.id]: COM_TUDO } });
    const { modal, errosDaPagina } = await abrir(page, largura, estado, 'Caio Teste');

    // Vencida: os dias de atraso na cor do selo "Vencida", e o marco do vencimento diz "Em atraso" (além da cor).
    const prazo = modal.getByText('14 dias de atraso');
    await expect(prazo).toBeVisible();
    expect(await cor(prazo)).toBe(await cor(modal.getByText('Vencida', { exact: true })));
    await expect(modal.getByLabel('Vencimento: 05/10/2026, Em atraso')).toBeVisible();
    await expect(modal.getByLabel('Lembretes: 1 enviado')).toBeVisible();

    await modal.getByRole('button', { name: 'Cobrar: escolher como' }).click();
    const cobrar = page.getByRole('dialog', { name: 'Cobrar Caio Teste' });
    await expect(cobrar.getByRole('button', { name: /^Enviar pelo WhatsApp/ })).toBeEnabled();
    await cobrar.getByRole('button', { name: /^Gerar link de pagamento/ }).click();
    await expect(page.getByText('Link copiado.')).toBeVisible();
    expect(await copiado(page)).toBe(LINK_DE_PAGAMENTO);
    await expect(modal.getByText(/Configure o recebimento online/)).toHaveCount(0);
    await expect(modal.getByRole('link', { name: /Adicionar telefone/ })).toHaveCount(0);

    // O histórico dos lembretes num bloco próprio; a linha do responsável fica em "Como cobrar", uma vez.
    await expect(modal.getByRole('group', { name: 'Lembretes por e-mail' }).getByText('Enviado em 02/10/2026')).toBeVisible();
    await expect(modal.getByText(LINHA_DOS_LEMBRETES)).toHaveCount(1);

    // O id encurtado no subtítulo; "Copiar ID" leva o inteiro.
    await expect(modal.getByText('ID c0000000…0002', { exact: true })).toBeVisible();
    await modal.getByRole('button', { name: 'Copiar ID da cobrança' }).click();
    await expect(page.getByText('ID copiado.')).toBeVisible();
    expect(await copiado(page)).toBe(VENCIDA.id);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: paga, sem "Cobrar" e com as ações que valem no menu`, async ({ page }) => {
    const estado = estadoFinanceiro({ cobrancas: [PAGA], recebimento: { ...RECEBIMENTO_CONFIGURADO }, lembretesDasCobrancas: { [PAGA.id]: COM_TUDO } });
    const { modal, errosDaPagina } = await abrir(page, largura, estado, 'Dora Teste');

    const prazo = modal.getByText('Paga em 15/10/2026 · Pix direto');
    await expect(prazo).toBeVisible();
    expect(await cor(prazo)).toBe(await cor(modal.getByText('Paga', { exact: true })));
    await expect(modal.getByLabel('Pagamento: 15/10/2026, Pix direto')).toBeVisible();
    await expect(modal.getByRole('group', { name: 'Como cobrar' })).toHaveCount(0);
    await expect(modal.getByRole('button', { name: /Cobrar|Registrar pagamento|Mudar vencimento/ })).toHaveCount(0);
    // Fora do aberto o histórico dos lembretes continua à vista, com a linha do responsável no próprio bloco.
    const lembretes = modal.getByRole('group', { name: 'Lembretes por e-mail' });
    await expect(lembretes.getByText(LINHA_DOS_LEMBRETES)).toBeVisible();
    await expect(modal.getByRole('group', { name: 'Pagamento' }).getByText('Baixa dada por Treinador Teste')).toBeVisible();

    // Sem outra ação na barra, o menu vira um botão com texto.
    await modal.getByRole('button', { name: 'Ações da cobrança' }).click();
    const mais = page.getByRole('dialog', { name: 'Mais ações' });
    for (const b of ['Desfazer baixa', 'Marcar contestação', 'Marcar estorno']) await expect(mais.getByRole('button', { name: new RegExp(`^${b}`) })).toBeVisible();
    for (const b of ['Cancelar cobrança', 'Renegociar']) await expect(mais.getByRole('button', { name: new RegExp(`^${b}`) })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: "Ver cobranças originais" só na parcela de acordo, nunca na parcela do contrato fechado`, async ({ page }) => {
    const estado = estadoFinanceiro({ cobrancas: [PARCELA_DO_ACORDO, PARCELA_DO_CONTRATO] });
    const { modal, errosDaPagina } = await abrir(page, largura, estado, 'Eva Teste', 'Abrir parcela do acordo de Eva Teste');
    const acordo = modal.getByRole('group', { name: 'Contrato e acordo' });
    await expect(acordo.getByText(/Parcela de um acordo de renegociação/)).toBeVisible();
    await expect(acordo.getByRole('link', { name: 'Ver cobranças originais' }))
      .toHaveAttribute('href', new RegExp(`alunoId=${PARCELA_DO_ACORDO.alunoId}.*situacao=RENEGOCIADA`));
    await modal.getByRole('button', { name: 'Fechar' }).click();
    await expect(modal).toHaveCount(0);

    // A parcela do contrato anual é `RENEGOCIACAO` com a contratação: sem aviso nem link do acordo (o bug de 14/12).
    // A parcela do contrato fechado é cobrança do contrato: o rótulo da linha também não fala em acordo.
    await page.getByRole('button', { name: 'Abrir cobrança de Fábio Teste' }).click();
    const contrato = page.getByRole('dialog', { name: 'Cobrança · Fábio Teste' });
    await expect(contrato).toBeVisible();
    await expect(contrato.getByText(/acordo de renegociação/)).toHaveCount(0);
    await expect(contrato.getByRole('link', { name: 'Ver cobranças originais' })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}
