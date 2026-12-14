import { expect, test, type Page } from '@playwright/test';

import type { CobrancaResponse, LancamentoResponse, PlanoResponse } from '../src/api/financeiroTipos';
import { fixarHoje } from './aluno';
import { simularApi, TREINADOR } from './api-falsa';
import { COBRANCA_ATRASADA, estadoFinanceiro, rotasDoFinanceiro, sessaoComFinanceiro, type EstadoFinanceiro } from './financeiro-falso';

/**
 * Financeiro em tela larga (23/11, `docs/planos/financeiro-em-tela-larga.md`): Cobranças e Lançamentos sem teto de largura
 * (o espaço vira colunas), a cobrança no modal único de 760 px (D18, 14/12; o painel fixo à direita da faixa `ultralarga`
 * foi aposentado), com o teclado (foco no título, ← → e Esc), e a grade de Planos de 1 a 6 colunas. Relógio fixo em 19/10/2026; só dados fictícios, API simulada.
 */

const cobranca = (n: number, alunoNome: string, parcial: Partial<CobrancaResponse> = {}): CobrancaResponse => ({
  ...COBRANCA_ATRASADA, id: `c0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, alunoNome, criadoEm: '2026-09-28T12:00:00Z', ...parcial,
});
const COBRANCAS = [cobranca(1, 'Ana Teste'), cobranca(2, 'Bruno Teste', { vencimento: '2026-10-26', vencida: false, diasDeAtraso: null })];

const plano = (n: number, parcial: Partial<PlanoResponse> = {}): PlanoResponse => ({
  id: `f0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, nome: `Plano ${n}`, valorCentavos: 15_000 + n * 100, periodicidade: 'MENSAL',
  arquivado: false, criadoEm: '2026-10-01T12:00:00Z', versao: 0, tempoMinimoMeses: null, regraDeSaida: null, linkDePagamento: null,
  incluiTreino: true, incluiDieta: true, ...parcial,
});

const lancamento = (n: number): LancamentoResponse => ({
  id: `d0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, data: '2026-10-1' + (n % 9), descricao: `Lançamento ${n}`, valorCentavos: 5_000,
  tipo: n % 2 ? 'ENTRADA' : 'SAIDA', categoria: 'Equipamentos', criadoEm: '2026-10-10T12:00:00Z', versao: 0,
});

async function abrir(page: Page, largura: number, estado: EstadoFinanceiro, aba: string, menuRecolhido = false) {
  await page.setViewportSize({ width: largura, height: 1080 });
  await fixarHoje(page);
  await page.addInitScript(([recolhido, id]) => {
    if (recolhido) localStorage.setItem('menu-lateral-recolhido', '1');
    localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' }));
  }, [menuRecolhido, TREINADOR.id] as const);
  const api = await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estado) });
  await page.goto(`/treinador/financeiro?aba=${aba}`);
  return api;
}

/** A borda direita do conteúdo: a do cabeçalho de abas (que já ocupa a largura útil). */
async function bordaDoConteudo(page: Page) {
  const abas = (await page.getByRole('tablist').first().boundingBox())!;
  return abas.x + abas.width;
}

for (const largura of [1920, 2560]) {
  test(`${largura}px: a tabela de Cobranças ocupa a largura toda e a cobrança abre no modal`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, estadoFinanceiro({ cobrancas: COBRANCAS }), 'cobrancas');
    const tabela = page.getByRole('table', { name: 'Cobranças' });
    await expect(tabela).toBeVisible();
    const caixa = (await tabela.boundingBox())!;
    // Só o recuo do cartão separa a tabela da borda do conteúdo (antes parava em 2400 ou 1800 px).
    expect(caixa.x + caixa.width).toBeGreaterThan((await bordaDoConteudo(page)) - 48);
    await page.getByRole('button', { name: 'Abrir cobrança de Ana Teste' }).click();
    await expect(page.getByRole('dialog', { name: 'Cobrança · Ana Teste' })).toBeVisible();
    // O painel fixo à direita foi aposentado (D18): nenhuma região de detalhe ao lado da tabela.
    await expect(page.getByRole('region', { name: /Cobrança/ })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: Lançamentos sem teto e com as colunas distribuídas (Descrição 2, Data 1, Valor à direita)`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, estadoFinanceiro({ lancamentos: [1, 2, 3].map(lancamento) }), 'lancamentos');
    const tabela = page.getByRole('table', { name: 'Lançamentos avulsos' });
    await expect(tabela).toBeVisible();
    const caixa = (await tabela.boundingBox())!;
    expect(caixa.x + caixa.width).toBeGreaterThan((await bordaDoConteudo(page)) - 48);
    const larguraDe = async (nome: string) => (await tabela.getByRole('columnheader', { name: nome }).boundingBox())!.width;
    const [descricao, data, tipo, categoria] = await Promise.all(['Descrição', 'Data', 'Tipo', 'Categoria'].map(larguraDe));
    expect(Math.abs(descricao / data - 2)).toBeLessThan(0.1);
    expect(Math.abs(tipo - data)).toBeLessThan(2);
    expect(Math.abs(categoria - data)).toBeLessThan(2);
    expect(errosDaPagina).toEqual([]);
  });
}

// O modal tem o mesmo formato em toda largura de PC (760 px, centralizado) e ocupa a tela inteira no celular; a tabela não encolhe.
for (const [largura, recolhido] of [[390, false], [1280, false], [1920, false], [2560, true], [3440, true]] as const) {
  test(`${largura}px${recolhido ? ' com o menu recolhido' : ''}: modal único da cobrança, centralizado, sem encolher a tabela`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, estadoFinanceiro({ cobrancas: COBRANCAS }), 'cobrancas', recolhido);
    const linha = page.getByRole('button', { name: 'Abrir cobrança de Ana Teste' });
    await linha.click();
    const modal = page.getByRole('dialog', { name: 'Cobrança · Ana Teste' });
    await expect(modal).toBeVisible();
    const caixa = (await modal.boundingBox())!;
    if (largura === 390) {
      expect(Math.round(caixa.width)).toBe(390);
    } else {
      expect(Math.round(caixa.width)).toBe(760);
      expect(Math.abs(caixa.x + caixa.width / 2 - largura / 2)).toBeLessThan(2);
    }
    await expect(modal.getByText('14 dias de atraso')).toBeVisible();
    // Esc fecha e o foco volta à linha que abriu.
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
    await expect(linha).toBeFocused();
    expect(errosDaPagina).toEqual([]);
  });
}

test('1280 px: teclado no modal: foco no título, ← e → alternam pela lista, Esc da confirmação fecha só ela', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, estadoFinanceiro({ cobrancas: COBRANCAS }), 'cobrancas');
  const linha = page.getByRole('button', { name: 'Abrir cobrança de Ana Teste' });
  await linha.click();
  const ana = page.getByRole('dialog', { name: 'Cobrança · Ana Teste' });
  await expect(ana).toBeVisible();
  // O foco vai ao título do modal.
  await expect.poll(() => page.evaluate(() => document.activeElement?.textContent)).toBe('Cobrança · Ana Teste');
  // Na primeira da lista a anterior não existe; → vai à próxima (a ordem da tabela), ← volta.
  await expect(ana.getByRole('button', { name: 'Cobrança anterior' })).toBeDisabled();
  await page.keyboard.press('ArrowRight');
  const bruno = page.getByRole('dialog', { name: 'Cobrança · Bruno Teste' });
  await expect(bruno).toBeVisible();
  await expect(bruno.getByText('Vence em 7 dias')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.activeElement?.textContent)).toBe('Cobrança · Bruno Teste');
  await expect(bruno.getByRole('button', { name: 'Próxima cobrança' })).toBeDisabled();
  await page.keyboard.press('ArrowRight');
  await expect(bruno).toBeVisible();
  await bruno.getByRole('button', { name: 'Cobrança anterior' }).click();
  await expect(ana).toBeVisible();

  // A confirmação aberta do ⋯: o Esc fecha só ela; as setas não trocam a cobrança por trás dela.
  await ana.getByRole('button', { name: 'Mais ações da cobrança' }).click();
  await page.getByRole('dialog', { name: 'Mais ações' }).getByRole('button', { name: /^Cancelar cobrança/ }).click();
  const confirmacao = page.getByRole('alertdialog', { name: 'Cancelar esta cobrança?' });
  await expect(confirmacao).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(ana).toBeVisible();
  // Esc no modal fecha e o foco volta à linha que abriu (a da Ana, mesmo depois de passar pela do Bruno).
  await ana.getByRole('button', { name: 'Fechar' }).focus();
  await page.keyboard.press('Escape');
  await expect(ana).toHaveCount(0);
  await expect(linha).toBeFocused();
  expect(errosDaPagina).toEqual([]);
});

test('2560 px com o menu recolhido: na cobrança paga as ações que valem ficam no menu do modal', async ({ page }) => {
  const paga = cobranca(3, 'Dora Teste', {
    situacao: 'PAGA', vencimento: '2026-10-10', vencida: false, diasDeAtraso: null, pagoEm: '2026-10-15', forma: 'PIX_DIRETO', provedor: 'MANUAL',
    baixaPor: 'u1', baixaPorNome: 'Treinador Teste', versao: 1,
  });
  const { errosDaPagina } = await abrir(page, 2560, estadoFinanceiro({ cobrancas: [paga] }), 'cobrancas', true);
  // A aba abre em "A receber" (30/11): a cobrança paga só aparece em "Todas".
  await page.getByRole('radiogroup', { name: 'Atalhos de cobranças' }).getByRole('radio', { name: 'Todas' }).click();
  await page.getByRole('button', { name: 'Abrir cobrança de Dora Teste' }).click();
  const modal = page.getByRole('dialog', { name: 'Cobrança · Dora Teste' });
  await expect(modal).toBeVisible();
  await modal.getByRole('button', { name: 'Ações da cobrança' }).click();
  const mais = page.getByRole('dialog', { name: 'Mais ações' });
  for (const b of ['Marcar contestação', 'Marcar estorno', 'Desfazer baixa']) await expect(mais.getByRole('button', { name: new RegExp(`^${b}`) })).toBeVisible();
  // "Marcar estorno" (perigo) vem depois das outras.
  await expect(mais.getByRole('button').last()).toHaveAccessibleName(/^Marcar estorno/);
  expect(errosDaPagina).toEqual([]);
});

test('3440 x 1440 com zoom do navegador: os quatro Totais numa linha, nunca 3 + 1 (largura fracionária da grade)', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 3440, estadoFinanceiro({ cobrancas: COBRANCAS }), 'cobrancas');
  await page.setViewportSize({ width: 3440, height: 1440 });
  const totais = ['Total', 'Pago', 'Em aberto', 'Vencido'].map((r) => page.locator(`[aria-label^="${r}:"]`).first());
  await expect(totais[3]).toBeVisible();
  const topos = () => Promise.all(totais.map(async (t) => Math.round((await t.boundingBox())!.y)));
  // Com 110% e 125% a grade mede 3008,4 e 2952 px; o onLayout arredondava para cima e o "Vencido" caía sozinho para baixo.
  for (const zoom of ['1.1', '1.25', '0.8']) {
    await page.evaluate((z) => { document.documentElement.style.zoom = z; }, zoom);
    await expect.poll(async () => new Set(await topos()).size).toBe(1);
  }
  expect(errosDaPagina).toEqual([]);
});

test('Planos: grade de 1 a 6 colunas pela largura, linhas equilibradas até a borda; arquivados com o selo', async ({ page }) => {
  // Cartões na primeira linha (09/12: com mais de uma linha, as linhas equilibram e cada uma enche a largura).
  const colunas = async () => page.getByRole('button', { name: /^Abrir plano / }).evaluateAll((els) => {
    const topo = els[0].getBoundingClientRect().top;
    return els.filter((el) => Math.abs(el.getBoundingClientRect().top - topo) < 2).length;
  });
  const estado = estadoFinanceiro({
    planos: [...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => plano(n, n === 2 ? { tempoMinimoMeses: 5, linkDePagamento: 'https://pagamento.exemplo.invalid/p' } : {})),
      plano(9, { arquivado: true, nome: 'Plano antigo' })],
  });
  const { errosDaPagina } = await abrir(page, 2560, estado, 'planos');
  await expect(page.getByRole('button', { name: 'Abrir plano Plano 1' })).toBeVisible();
  // tela larga: revisão (24/11): 2560 com o menu aberto (~2256 px de grade) tem teto 5; 8 planos ficam em 5 + 3, porque 4 + 4
  // esticaria o cartão para ~550 px, acima de `LARGURA_MAXIMA_DO_CARTAO` (#205; jest `colunasDosPlanos(2256, 8)` = 5).
  await expect.poll(colunas).toBe(5);
  const segundo = page.getByRole('button', { name: 'Abrir plano Plano 2' });
  await expect(segundo.getByText('Mínimo de 5 meses · Treino e dieta')).toBeVisible();
  await expect(segundo.getByText('Com link de pagamento')).toBeVisible();
  await expect(segundo.getByText('R$ 152,00')).toBeVisible();

  // Com os arquivados (9 planos, teto 5): 5 + 4 (o corte do teto está no jest de `colunasDosPlanos`).
  await page.getByRole('switch', { name: 'Mostrar arquivados' }).click();
  const antigo = page.getByRole('button', { name: 'Abrir plano Plano antigo' });
  await expect(antigo.getByText('Arquivado', { exact: true })).toBeVisible();
  await expect.poll(colunas).toBe(5);

  // O cartão abre o plano, como a linha da tabela de antes.
  await antigo.click();
  await expect(page.getByRole('dialog', { name: 'Plano' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click();

  // 1280 com o menu aberto: ~970 px de grade (abaixo da faixa normal), teto 2; 9 planos ficam em 2 + 2 + 2 + 2 + 1.
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect.poll(colunas).toBe(2);
  await page.setViewportSize({ width: 390, height: 900 });
  await expect.poll(colunas).toBe(1);
  expect(errosDaPagina).toEqual([]);
});
