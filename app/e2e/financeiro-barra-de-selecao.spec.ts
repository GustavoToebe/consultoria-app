import { expect, test, type Locator, type Page } from '@playwright/test';

import type { CobrancaResponse } from '../src/api/financeiroTipos';
import { erroApi, simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';
import { barraDeSelecao, esperarAcaoApagada, MAIS_DO_LOTE, nomesDasAcoesDoLote } from './barra-de-selecao';
import { AJUSTE_PERMITIDO, COBRANCA_ATRASADA, estadoFinanceiro, RECEBIMENTO_CONFIGURADO, rotasDoFinanceiro, sessaoComFinanceiro, type EstadoFinanceiro } from './financeiro-falso';
import { modalDaCobranca } from './modal-da-cobranca';

/**
 * Financeiro › Cobranças, redesenho D18 (parte 1): a barra de seleção no topo (contagem, total exato, "Limpar seleção",
 * "Selecionar todas desta página" e as ações à vista, com o excedente no "Mais" e "Cancelar" nunca primeiro nele), a
 * compacta que flutua no rodapé quando a do topo sai da vista, a linha marcada com fundo e borda da cor de ação, o ⋯ de cada
 * linha, o link direto (`?cobranca=<id>`) que abre o modal e, ao fechar, devolve à lista com os filtros, e os estados de
 * erro e vazio. Relógio em 19/10/2026; só dados fictícios, API simulada.
 */

const CAPTURAS = 'test-results/financeiro-barra-de-selecao';

const cobranca = (n: number, alunoNome: string, parcial: Partial<CobrancaResponse> = {}): CobrancaResponse => ({
  ...COBRANCA_ATRASADA, id: `c0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, alunoNome, criadoEm: '2026-09-20T12:00:00Z', ...parcial,
});
const BRUNA = cobranca(1, 'Bruna Teste');
// Outro aluno: renegociar as duas juntas fica apagado, com o motivo. Com o `ajuste` que a API manda na em aberto ("Mudar vencimento" no ⋯).
const CAIO = cobranca(2, 'Caio Teste', {
  alunoId: 'a0000000-0000-4000-8000-000000000909', valorCentavos: 20_000, vencimento: '2026-10-10', diasDeAtraso: 9, ajuste: { ...AJUSTE_PERMITIDO },
});
const DORA = cobranca(3, 'Dora Teste', { valorCentavos: 10_000, competencia: '2026-11-05', vencimento: '2026-11-05', vencida: false, diasDeAtraso: null });
const PAGA = cobranca(4, 'Elis Teste', { situacao: 'PAGA', vencida: false, diasDeAtraso: null, pagoEm: '2026-10-12', forma: 'PIX_DIRETO', provedor: 'MANUAL', versao: 1 });

const comCobrancas = (parcial: Partial<EstadoFinanceiro> = {}) =>
  estadoFinanceiro({ cobrancas: [BRUNA, CAIO, DORA, PAGA].map((c) => ({ ...c })), recebimento: { ...RECEBIMENTO_CONFIGURADO }, ...parcial });

async function abrir(page: Page, estado: EstadoFinanceiro, consulta = '') {
  await fixarHoje(page);
  const api = await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estado) });
  // `filtro=nenhum`: a lista sem o filtro padrão (A receber, mês atual), que tem o spec próprio.
  await page.goto(`/treinador/financeiro?aba=cobrancas&filtro=nenhum${consulta}`);
  return api;
}

async function semRolagemHorizontal(page: Page) {
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sobra).toBeLessThanOrEqual(0);
}

/** A cor da borda esquerda de 3 px da linha (tabela) ou do cartão (celular) em que está a caixa. */
const bordaDaLinha = (caixa: Locator) => caixa.evaluate((el) => {
  let no: HTMLElement | null = el as HTMLElement;
  while (no && getComputedStyle(no).borderLeftWidth !== '3px') no = no.parentElement;
  return no ? { borda: getComputedStyle(no).borderLeftColor, fundo: getComputedStyle(no).backgroundColor } : null;
});

/** Rola até o fim a caixa de rolagem da tela (a `Tela` rola por dentro, não o documento). */
const rolarAteOFim = (page: Page) => page.evaluate(() => {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('*'))) {
    const estilo = getComputedStyle(el);
    if (el.scrollHeight > el.clientHeight + 1 && /(auto|scroll)/.test(estilo.overflowY)) el.scrollTop = el.scrollHeight;
  }
  window.scrollTo(0, document.documentElement.scrollHeight);
});
const rolarAoTopo = (page: Page) => page.evaluate(() => {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('*'))) if (el.scrollTop > 0) el.scrollTop = 0;
  window.scrollTo(0, 0);
});

for (const largura of [1280, 390]) {
  test(`barra de seleção em ${largura}px: contagem e total exato, ações na ordem, "Mais" sem "Cancelar" na frente e a linha marcada`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrir(page, comCobrancas());

    // Nada marcado: a barra convida a marcar e oferece a página toda.
    await expect(page.getByText('Registrar vários pagamentos')).toBeVisible();
    await expect(page.getByRole('group', { name: 'Cobranças selecionadas' })).toHaveCount(0);

    const caixaDaBruna = page.getByRole('checkbox', { name: /^Selecionar cobrança de Bruna/ });
    const caixaDaDora = page.getByRole('checkbox', { name: /^Selecionar cobrança de Dora/ });
    const antes = await bordaDaLinha(caixaDaBruna);
    await caixaDaBruna.click();
    await page.getByRole('checkbox', { name: /^Selecionar cobrança de Caio/ }).click();

    const barra = barraDeSelecao(page);
    // 150,00 + 200,00: a soma exata, em centavos, ao lado da contagem.
    await expect(barra).toContainText('2 cobranças selecionadas · R$ 350,00');
    await expect(barra.getByRole('button', { name: 'Limpar seleção' })).toBeVisible();
    await expect(barra.getByRole('button', { name: 'Selecionar todas desta página' })).toBeVisible();
    expect(await nomesDasAcoesDoLote(page)).toEqual(['Registrar pagamento (2)', 'Gerar links', 'Lembrar no WhatsApp', 'Renegociar', 'Exportar', 'Cancelar']);

    // A linha marcada ganha a borda da cor de ação e o fundo suave; a não marcada fica sem.
    const marcada = await bordaDaLinha(caixaDaBruna);
    const solta = await bordaDaLinha(caixaDaDora);
    expect(marcada).not.toBeNull();
    expect(marcada?.borda).not.toBe(solta?.borda);
    expect(marcada?.fundo).not.toBe(solta?.fundo);
    expect(antes?.borda).toBe(solta?.borda);

    // Alunos diferentes: "Renegociar" apagado, com o motivo (dica na web larga, escrito abaixo no celular, detalhe no "Mais").
    await esperarAcaoApagada(page, /^Renegociar/, 'As cobranças são de alunos diferentes. Renegocie um aluno por vez: filtre pelo aluno e marque só as dele.');
    const menu = page.getByRole('dialog', { name: MAIS_DO_LOTE });
    if (await menu.count()) await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);

    const mais = barra.getByRole('button', { name: MAIS_DO_LOTE });
    if (largura === 390) await expect(mais).toBeVisible();
    if (await mais.count()) {
      await mais.click();
      await expect(menu.getByRole('button').first()).not.toHaveAccessibleName(/^Cancelar/);
      await page.screenshot({ path: `${CAPTURAS}/mais-${largura}.png` });
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);
    }
    await semRolagemHorizontal(page);
    await page.screenshot({ path: `${CAPTURAS}/selecao-${largura}.png`, fullPage: true });

    // A principal abre a mesma revisão de antes, com as marcadas.
    await barra.getByRole('button', { name: 'Registrar pagamento (2)' }).click();
    const revisao = page.getByRole('dialog', { name: 'Revisar pagamentos' });
    await expect(revisao.getByText('Bruna Teste')).toBeVisible();
    await expect(revisao.getByText('Caio Teste')).toBeVisible();
    await revisao.getByRole('button', { name: 'Voltar' }).click();

    // Limpar esvazia a barra e tira o destaque da linha.
    await barra.getByRole('button', { name: 'Limpar seleção' }).click();
    await expect(page.getByRole('group', { name: 'Cobranças selecionadas' })).toHaveCount(0);
    expect((await bordaDaLinha(caixaDaBruna))?.borda).toBe(solta?.borda);
    expect(errosDaPagina).toEqual([]);
  });

  test(`⋯ da linha em ${largura}px: as ações da cobrança, na ordem, e cada uma abre o mesmo caminho do lote`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await abrir(page, comCobrancas());
    const menuDoCaio = page.getByRole('button', { name: /^Ações da cobrança de Caio Teste/ });
    await menuDoCaio.click();
    const menu = page.getByRole('dialog', { name: /^Caio Teste · / });
    const nomes = (await menu.getByRole('button').allInnerTexts()).map((t) => t.split('\n')[0].trim()).filter((t) => t && t !== 'Fechar');
    expect(nomes).toEqual(['Registrar pagamento', 'Enviar pelo WhatsApp', 'Gerar link', 'Mudar vencimento', 'Renegociar', 'Cancelar']);
    await semRolagemHorizontal(page);
    await page.screenshot({ path: `${CAPTURAS}/menu-da-linha-${largura}.png` });
    // Esc fecha o menu sem fazer nada.
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);

    // Registrar pagamento: a revisão só com ela (a seleção não muda).
    await menuDoCaio.click();
    await menu.getByRole('button', { name: /^Registrar pagamento/ }).click();
    const revisao = page.getByRole('dialog', { name: 'Revisar pagamentos' });
    await expect(revisao.getByText('Caio Teste')).toBeVisible();
    await expect(revisao.getByText('Bruna Teste')).toHaveCount(0);
    await revisao.getByRole('button', { name: 'Voltar' }).click();
    await expect(page.getByRole('group', { name: 'Cobranças selecionadas' })).toHaveCount(0);

    // Cancelar: a confirmação destrutiva de uma, com o motivo opcional, e o pedido só dela.
    await menuDoCaio.click();
    await menu.getByRole('button', { name: /^Cancelar/ }).click();
    const confirmar = page.getByRole('alertdialog', { name: 'Cancelar 1 cobrança?' });
    await expect(confirmar).toContainText('R$ 200,00');
    await confirmar.getByRole('button', { name: 'Cancelar 1 cobrança' }).click();
    await expect(page.getByRole('dialog', { name: 'Resultado do cancelamento' })).toBeVisible();
    const envio = pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/cobrancas/cancelar-em-lote');
    expect(envio?.corpo).toEqual({ itens: [{ cobrancaId: CAIO.id, versao: CAIO.versao }], motivo: null });
    expect(errosDaPagina).toEqual([]);
  });
}

test('a barra compacta flutua no rodapé quando a do topo sai da vista e não cobre a última linha', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  const muitas = Array.from({ length: 25 }, (_, i) => cobranca(10 + i, `Aluno Ficticio ${String(i + 1).padStart(2, '0')}`));
  const { errosDaPagina } = await abrir(page, estadoFinanceiro({ cobrancas: muitas }));
  await page.getByRole('checkbox', { name: /^Selecionar cobrança de Aluno Ficticio 01/ }).click();
  await expect(barraDeSelecao(page)).toContainText('1 cobrança selecionada');
  const grupos = page.getByRole('group', { name: 'Cobranças selecionadas' });
  await expect(grupos).toHaveCount(1);

  await rolarAteOFim(page);
  await expect(grupos).toHaveCount(2);
  const flutuante = grupos.nth(1);
  await expect(flutuante).toContainText('1 selecionada');
  await expect(flutuante.getByRole('button', { name: 'Registrar pagamento (1)' })).toBeVisible();
  // O espaço no fim entrou depois de a barra aparecer: rola de novo e a última linha fica acima dela.
  await rolarAteOFim(page);
  const ultima = await page.getByRole('checkbox', { name: /^Selecionar cobrança de Aluno Ficticio 25/ }).boundingBox();
  const barra = await flutuante.boundingBox();
  expect((ultima?.y ?? 0) + (ultima?.height ?? 0)).toBeLessThanOrEqual(barra?.y ?? 0);
  await page.screenshot({ path: `${CAPTURAS}/flutuante-1280.png` });

  // A ação da compacta é a mesma da do topo.
  await flutuante.getByRole('button', { name: 'Registrar pagamento (1)' }).click();
  await expect(page.getByRole('dialog', { name: 'Revisar pagamentos' }).getByText('Aluno Ficticio 01')).toBeVisible();
  await page.getByRole('dialog', { name: 'Revisar pagamentos' }).getByRole('button', { name: 'Voltar' }).click();

  // De volta ao topo, a compacta some.
  await rolarAoTopo(page);
  await expect(grupos).toHaveCount(1);
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [1280, 390]) {
  test(`link direto em ${largura}px: abre a cobrança no modal, trocar e fechar mexem só no endereço e os filtros ficam`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrir(page, comCobrancas(), `&situacao=ABERTA&cobranca=${CAIO.id}`);
    const modal = modalDaCobranca(page, 'Caio Teste');
    await expect(modal).toBeVisible();
    await page.screenshot({ path: `${CAPTURAS}/link-direto-${largura}.png` });

    // Esc fecha: o endereço perde só a cobrança e a lista continua com o filtro.
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
    await expect(page).not.toHaveURL(/cobranca=/);
    await expect(page).toHaveURL(/situacao=ABERTA/);
    await expect(page.getByRole('button', { name: 'Abrir cobrança de Elis Teste' })).toHaveCount(0);

    // Tocar a linha abre e põe a cobrança no endereço.
    await page.getByRole('button', { name: 'Abrir cobrança de Bruna Teste' }).click();
    await expect(page).toHaveURL(new RegExp(`cobranca=${BRUNA.id}`));
    await expect(page).toHaveURL(/situacao=ABERTA/);
    await expect(modalDaCobranca(page, 'Bruna Teste')).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

test('erro da lista: a mensagem com "Tentar de novo" e nenhuma barra de seleção; tentar de novo traz a lista', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await fixarHoje(page);
  let falhar = true;
  const estado = comCobrancas();
  const rotas = rotasDoFinanceiro(estado);
  const lista = rotas['GET /financeiro/cobrancas'];
  const api = await simularApi(page, {
    ...(await sessaoComFinanceiro(page)), ...rotas,
    'GET /financeiro/cobrancas': (p, route) => {
      if (falhar) return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify(erroApi(500, 'Erro inesperado.', 'ERRO_INESPERADO').corpo) });
      return typeof lista === 'function' ? lista(p, route) : route.fallback();
    },
  });
  await page.goto('/treinador/financeiro?aba=cobrancas&filtro=nenhum');
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  await expect(page.getByText('Registrar vários pagamentos')).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Cobranças selecionadas' })).toHaveCount(0);
  await page.screenshot({ path: `${CAPTURAS}/erro-1280.png`, fullPage: true });
  falhar = false;
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByText('Registrar vários pagamentos')).toBeVisible();
  expect(api.errosDaPagina.filter((e) => !/500/.test(e))).toEqual([]);
});

for (const largura of [1280, 390]) {
  test(`lista vazia em ${largura}px: o vazio explica e não há barra nem ⋯`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrir(page, estadoFinanceiro({ cobrancas: [] }));
    await expect(page.getByText('Nenhuma cobrança nesta lista')).toBeVisible();
    await expect(page.getByText('Registrar vários pagamentos')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Ações da cobrança de/ })).toHaveCount(0);
    await semRolagemHorizontal(page);
    await page.screenshot({ path: `${CAPTURAS}/vazio-${largura}.png`, fullPage: true });
    expect(errosDaPagina).toEqual([]);
  });
}

test('só leitura: sem caixa, sem barra e sem ⋯ (a linha continua abrindo a cobrança)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await fixarHoje(page);
  const api = await simularApi(page, { ...(await sessaoComFinanceiro(page, ['FINANCEIRO_LER'])), ...rotasDoFinanceiro(comCobrancas()) });
  await page.goto('/treinador/financeiro?aba=cobrancas&filtro=nenhum');
  await expect(page.getByRole('button', { name: 'Abrir cobrança de Bruna Teste' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /^Selecionar cobrança de/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Ações da cobrança de/ })).toHaveCount(0);
  await expect(page.getByText('Registrar vários pagamentos')).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

const TEMAS = [
  { nome: 'escuro', preferencias: { tema: 'ESCURO' } },
  { nome: 'areia', preferencias: { tema: 'AREIA' } },
  { nome: 'contraste-alto', preferencias: { tema: 'CLARO', contraste: 'ALTO' } },
] as const;

for (const { nome, preferencias } of TEMAS) for (const largura of [1280, 390]) {
  test(`tema ${nome} em ${largura}px: barra com seleção e linha marcada, sem rolagem horizontal`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify(p)), [TREINADOR.id, preferencias] as const);
    const { errosDaPagina } = await abrir(page, comCobrancas());
    await page.getByRole('checkbox', { name: /^Selecionar cobrança de Bruna/ }).click();
    await expect(barraDeSelecao(page)).toContainText('1 cobrança selecionada · R$ 150,00');
    await expect(barraDeSelecao(page).getByRole('button', { name: 'Registrar pagamento (1)' })).toBeVisible();
    await semRolagemHorizontal(page);
    await page.screenshot({ path: `${CAPTURAS}/${nome}-selecao-${largura}.png`, fullPage: true });
    expect(errosDaPagina).toEqual([]);
  });
}
