import { expect, test, type Locator, type Page } from '@playwright/test';

import type { CobrancaResponse } from '../src/api/financeiroTipos';
import { erroApi, simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';
import { barraDeSelecao, esperarAcaoApagada, MAIS_DO_LOTE, nomesDasAcoesDoLote } from './barra-de-selecao';
import { AJUSTE_PERMITIDO, COBRANCA_ATRASADA, estadoFinanceiro, RECEBIMENTO_CONFIGURADO, rotasDoFinanceiro, sessaoComFinanceiro, type EstadoFinanceiro } from './financeiro-falso';
import { modalDaCobranca } from './modal-da-cobranca';
import { caixaParada } from './layoutEstavel';

/**
 * Financeiro › Cobranças, redesenho D18 (parte 1): a barra de seleção no topo (contagem, total exato, "Limpar seleção",
 * "Selecionar todas desta página" e as ações à vista, com o excedente no "Mais" e "Cancelar" nunca primeiro nele), a
 * compacta que flutua no rodapé quando a do topo sai da vista, a linha marcada na seleção neutra, o ⋯ de cada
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

/** O fundo e a borda esquerda da linha (tabela) ou do cartão (celular) em que está a caixa: o primeiro ancestral com fundo pintado. */
const bordaDaLinha = (caixa: Locator) => caixa.evaluate((el) => {
  let no: HTMLElement | null = el as HTMLElement;
  while (no && getComputedStyle(no).backgroundColor === 'rgba(0, 0, 0, 0)') no = no.parentElement;
  return no ? { borda: getComputedStyle(no).borderLeftColor, esquerda: getComputedStyle(no).borderLeftWidth, fundo: getComputedStyle(no).backgroundColor } : null;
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
    // Empilhada no celular, as ações vêm logo abaixo dos links (antes, um vão de ~200 px entre eles).
    const ultimoLink = (await caixaParada(barra.getByRole('button', { name: 'Selecionar todas desta página' })))!;
    const principal = (await caixaParada(barra.getByRole('button', { name: 'Registrar pagamento (2)' })))!;
    expect(principal.y - (ultimoLink.y + ultimoLink.height)).toBeLessThan(40);

    // A linha marcada usa a seleção neutra do app (D18.3, decidido pelo Gustavo): só o fundo muda, sem borda de 3 px na cor de ação.
    const marcada = await bordaDaLinha(caixaDaBruna);
    const solta = await bordaDaLinha(caixaDaDora);
    expect(marcada).not.toBeNull();
    expect(marcada?.fundo).not.toBe(solta?.fundo);
    expect(marcada?.esquerda).not.toBe('3px');
    expect(antes?.fundo).toBe(solta?.fundo);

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
    expect((await bordaDaLinha(caixaDaBruna))?.fundo).toBe(solta?.fundo);
    expect(errosDaPagina).toEqual([]);
  });

  test(`⋯ da linha em ${largura}px: as ações da cobrança, na ordem, e cada uma abre o mesmo caminho do lote`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const estado = comCobrancas();
    estado.cobrancas = estado.cobrancas.map((c) => (c.id === CAIO.id ? { ...c, recebidoEmParteCentavos: 4_000 } : c));
    const { pedidos, errosDaPagina } = await abrir(page, estado);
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
    await expect(confirmar).toContainText(/Os R\$\s40,00 já recebidos em parte continuam pagos\./);
    await confirmar.getByRole('button', { name: 'Cancelar 1 cobrança' }).click();
    await expect(page.getByRole('dialog', { name: 'Resultado do cancelamento' })).toBeVisible();
    const envio = pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/cobrancas/cancelar-em-lote');
    expect(envio?.corpo).toEqual({ itens: [{ cobrancaId: CAIO.id, versao: CAIO.versao }], motivo: null });
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [1280, 390]) {
  test(`a barra compacta em ${largura}px: presa ao rodapé no meio da rolagem e, no fim, abaixo da última linha`, async ({ page }) => {
    const alturaDaJanela = 700;
    await page.setViewportSize({ width: largura, height: alturaDaJanela });
    const muitas = Array.from({ length: 25 }, (_, i) => cobranca(10 + i, `Aluno Ficticio ${String(i + 1).padStart(2, '0')}`));
    const { errosDaPagina } = await abrir(page, estadoFinanceiro({ cobrancas: muitas }));
    await page.getByRole('checkbox', { name: /^Selecionar cobrança de Aluno Ficticio 01/ }).click();
    await expect(barraDeSelecao(page)).toContainText('1 cobrança selecionada');
    const grupos = page.getByRole('group', { name: 'Cobranças selecionadas' });
    await expect(grupos).toHaveCount(1);
    const caixaDa = (n: string) => page.getByRole('checkbox', { name: new RegExp(`^Selecionar cobrança de Aluno Ficticio ${n}`) });

    // No meio: a do topo saiu da vista e o fim da lista ainda está abaixo da janela; a compacta fica inteira dentro da janela.
    await caixaDa('13').scrollIntoViewIfNeeded();
    await expect(grupos).toHaveCount(2);
    const flutuante = grupos.nth(1);
    await expect(flutuante).toContainText('1 selecionada');
    await expect(flutuante.getByRole('button', { name: 'Registrar pagamento (1)' })).toBeVisible();
    const topo = await caixaParada(grupos.first());
    expect((topo?.y ?? 0) + (topo?.height ?? 0)).toBeLessThanOrEqual(0);
    expect((await caixaParada(caixaDa('25')))?.y ?? 0).toBeGreaterThan(alturaDaJanela);
    const noMeio = await caixaParada(flutuante);
    expect(noMeio?.y ?? -1).toBeGreaterThanOrEqual(0);
    expect((noMeio?.y ?? 0) + (noMeio?.height ?? 0)).toBeLessThanOrEqual(alturaDaJanela);
    await page.screenshot({ path: `${CAPTURAS}/flutuante-meio-${largura}.png` });

    // No fim: a compacta ocupa o lugar dela depois da lista (não cobre a última linha nem a paginação).
    await rolarAteOFim(page);
    const ultima = await caixaParada(caixaDa('25'));
    const barra = await caixaParada(flutuante);
    expect((ultima?.y ?? 0) + (ultima?.height ?? 0)).toBeLessThanOrEqual(barra?.y ?? 0);
    await page.screenshot({ path: `${CAPTURAS}/flutuante-${largura}.png` });

    // A ação da compacta é a mesma da do topo.
    await flutuante.getByRole('button', { name: 'Registrar pagamento (1)' }).click();
    await expect(page.getByRole('dialog', { name: 'Revisar pagamentos' }).getByText('Aluno Ficticio 01')).toBeVisible();
    await page.getByRole('dialog', { name: 'Revisar pagamentos' }).getByRole('button', { name: 'Voltar' }).click();

    // De volta à barra do topo (no celular ela fica abaixo dos totais, fora da primeira tela), a compacta some.
    await rolarAoTopo(page);
    await grupos.first().scrollIntoViewIfNeeded();
    await expect(grupos).toHaveCount(1);
    expect(errosDaPagina).toEqual([]);
  });
}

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

test('fechar e reabrir a mesma linha antes de o histórico assentar: o modal reaberto fica aberto', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrir(page, comCobrancas());
  const linha = page.getByRole('button', { name: 'Abrir cobrança de Bruna Teste' });
  await linha.click();
  const modal = modalDaCobranca(page, 'Bruna Teste');
  await expect(modal).toBeVisible();
  // O Esc (o Modal da Folha fecha no keyup) e o toque na mesma linha na mesma tarefa: a Folha ainda devolve a entrada dela
  // no histórico quando a cobrança reabre, e o fechar atrasado não pode tirar a reaberta do endereço.
  // A cada quadro, anota se o modal sumiu: o fechar atrasado tiraria a cobrança e o voltar da Folha a traria de novo, então
  // só o "sumiu em algum quadro" mostra o defeito.
  await page.evaluate(() => {
    const janela = window as unknown as { __modalSumiu?: boolean };
    const aberto = () => [...document.querySelectorAll('[role="dialog"]')].some((d) => d.textContent?.includes('Cobrança · Bruna Teste'));
    const vigiar = () => { if (!aberto()) janela.__modalSumiu = true; requestAnimationFrame(vigiar); };
    document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', bubbles: true }));
    document.querySelector<HTMLElement>('[aria-label="Abrir cobrança de Bruna Teste"]')?.click();
    requestAnimationFrame(vigiar);
  });
  await page.waitForTimeout(2000);
  expect(await page.evaluate(() => (window as unknown as { __modalSumiu?: boolean }).__modalSumiu ?? false)).toBe(false);
  await expect(modal).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`cobranca=${BRUNA.id}`));
  expect(errosDaPagina).toEqual([]);
});

test('voltar e avançar do navegador depois de fechar o modal: nenhum dos dois reabre a cobrança', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrir(page, comCobrancas());
  const modal = modalDaCobranca(page, 'Bruna Teste');
  await page.getByRole('button', { name: 'Abrir cobrança de Bruna Teste' }).click();
  await expect(modal).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);
  await expect(page).not.toHaveURL(/cobranca=/);
  // Abrir e fechar não deixam entrada no histórico: o voltar sai da lista (aqui, a página em branco de antes do teste),
  // nunca reabre a cobrança fechada.
  await page.goBack();
  await expect(page).not.toHaveURL(/treinador\/financeiro/);
  // O avançar volta à lista com os filtros, sem a cobrança e sem o modal.
  await page.goForward();
  await expect(page).toHaveURL(/aba=cobrancas&filtro=nenhum/);
  await expect(page.getByRole('button', { name: 'Abrir cobrança de Bruna Teste' })).toBeVisible();
  await expect(page).not.toHaveURL(/cobranca=/);
  await expect(modal).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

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

for (const { nome, preferencias } of [
  { nome: 'claro', preferencias: { tema: 'CLARO' } },
  { nome: 'escuro', preferencias: { tema: 'ESCURO' } },
  { nome: 'areia', preferencias: { tema: 'AREIA' } },
] as const) {
  test(`390px no tema ${nome}: a compacta sem corte (contagem e ações dentro dela e da janela) e o valor do cartão numa linha`, async ({ page }) => {
    const janela = { width: 390, height: 700 };
    await page.setViewportSize(janela);
    await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify(p)), [TREINADOR.id, preferencias] as const);
    const muitas = Array.from({ length: 25 }, (_, i) => cobranca(10 + i, `Aluno Ficticio ${String(i + 1).padStart(2, '0')}`));
    const { errosDaPagina } = await abrir(page, estadoFinanceiro({ cobrancas: muitas }));
    await page.getByRole('checkbox', { name: /^Selecionar cobrança de Aluno Ficticio 01/ }).click();
    await page.getByRole('checkbox', { name: /^Selecionar cobrança de Aluno Ficticio 13/ }).scrollIntoViewIfNeeded();
    const flutuante = page.getByRole('group', { name: 'Cobranças selecionadas' }).nth(1);
    await expect(flutuante.getByRole('button', { name: 'Registrar pagamento (1)' })).toBeVisible();
    const caixa = (await caixaParada(flutuante))!;
    // A contagem continua à vista (não encolhe até sumir).
    const contagem = (await caixaParada(flutuante.getByText(/^1 selecionada/)))!;
    expect(contagem.width).toBeGreaterThan(60);
    // Nenhum botão passa da borda da barra nem da janela.
    for (const botao of await flutuante.getByRole('button').all()) {
      const b = (await caixaParada(botao))!;
      expect(b.x).toBeGreaterThanOrEqual(caixa.x - 0.5);
      expect(b.x + b.width).toBeLessThanOrEqual(caixa.x + caixa.width + 0.5);
      expect(b.x + b.width).toBeLessThanOrEqual(janela.width);
      expect(b.y + b.height).toBeLessThanOrEqual(caixa.y + caixa.height + 0.5);
    }
    // O valor de cada cartão fica numa linha só (antes a caixa e o ⋯ o quebravam em "R$ 150,0 / 0").
    const linhasDoValor = await page.evaluate(() => {
      const valor = 'R$\u00a0150,00';
      const linhas: number[] = [];
      const andar = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let no = andar.nextNode(); no; no = andar.nextNode()) {
        const i = no.textContent?.indexOf(valor) ?? -1;
        if (i < 0 || !(no.parentElement?.closest('[role="list"]'))) continue;
        const r = document.createRange();
        r.setStart(no, i);
        r.setEnd(no, i + valor.length);
        linhas.push(new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size);
      }
      return linhas;
    });
    expect(linhasDoValor.length).toBeGreaterThanOrEqual(25);
    expect(linhasDoValor.every((n) => n === 1)).toBe(true);
    await semRolagemHorizontal(page);
    await page.screenshot({ path: `${CAPTURAS}/estreita-${nome}-390.png` });
    expect(errosDaPagina).toEqual([]);
  });
}
