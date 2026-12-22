import { readFile } from 'node:fs/promises';

import { expect, test, type Locator, type Page } from '@playwright/test';

import type { CobrancaResponse } from '../src/api/financeiroTipos';
import { fixarHoje } from './aluno';
import { json, simularApi, TREINADOR, erroApi, type RespostasApi } from './api-falsa';
import { COBRANCA_ATRASADA, estadoFinanceiro, filtrarCobrancasFalsas, rotasDoFinanceiro, sessaoComFinanceiro } from './financeiro-falso';

/**
 * O topo das Cobranças (21/12, `docs/planos/cobrancas-topo-21-12.md`): busca, mês, segmentado com contagem, Filtros, Exportar
 * CSV e Nova cobrança avulsa numa linha só; o mês e a situação não viram chip; "Limpar filtros" tira só o que veio do painel;
 * trocar mês ou situação não esvazia a lista. Relógio em 19/10/2026. Só dados fictícios, API simulada.
 */

const c = (n: number, alunoNome: string, parcial: Partial<CobrancaResponse>): CobrancaResponse => ({
  ...COBRANCA_ATRASADA, id: `c0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, alunoNome, criadoEm: '2026-09-28T12:00:00Z',
  vencida: false, diasDeAtraso: null, ...parcial,
});
const LISTA = [
  c(1, 'Ana Teste', { vencimento: '2026-10-05', vencida: true, diasDeAtraso: 14 }),
  c(2, 'Bruno Teste', { vencimento: '2026-10-22' }),
  c(3, 'Caio Teste', { vencimento: '2026-10-28', criadoEm: '2026-10-10T12:00:00Z' }),
  c(4, 'Dora Teste', { situacao: 'PAGA', vencimento: '2026-10-10', pagoEm: '2026-10-11', forma: 'PIX_DIRETO', provedor: 'MANUAL' }),
  c(5, 'Elis Teste', { situacao: 'CANCELADA', vencimento: '2026-10-15' }),
  c(6, 'Fabio Teste', { vencimento: '2026-09-05', vencida: true, diasDeAtraso: 44 }),
  c(7, 'Gil Teste', { vencimento: '2026-11-05' }),
  c(8, 'Helena Teste', { situacao: 'CONTESTADA', vencimento: '2026-10-08', pagoEm: '2026-10-08', forma: 'PIX_DIRETO' }),
];

async function abrir(page: Page, { consulta = '', rotas = () => ({}), cobrancas = LISTA }: {
  consulta?: string; cobrancas?: CobrancaResponse[]; rotas?: (estado: ReturnType<typeof estadoFinanceiro>) => RespostasApi;
} = {}) {
  await fixarHoje(page);
  const estado = estadoFinanceiro({ cobrancas: cobrancas.map((x) => ({ ...x })) });
  const api = await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estado), ...rotas(estado) });
  await page.goto(`/treinador/financeiro?aba=cobrancas${consulta}`);
  return api;
}

const segmento = (page: Page) => page.getByRole('radiogroup', { name: 'Situação das cobranças' });
const da = (page: Page, rotulo: string) => segmento(page).getByRole('radio', { name: new RegExp(`^${rotulo}(, |$)`) });
const chips = (page: Page) => page.getByRole('button', { name: /^Tirar filtro: / });
const linhas = (page: Page) => page.getByRole('button', { name: /^Abrir (cobrança|avulsa) de / });
const mes = (page: Page, texto: string) => page.getByRole('button', { name: `Mês de vencimento: ${texto}. Escolher.` });
const semFolha = (page: Page) => page.waitForFunction(() => !(window.history.state as { folhaNivel?: number } | null)?.folhaNivel);
async function abrirOMes(page: Page, rotulo: string) {
  await page.getByRole('button', { name: /^Mês de vencimento: .*Escolher\.$/ }).click();
  await page.getByRole('listbox', { name: 'Mês de vencimento' }).getByRole('option', { name: rotulo, exact: true }).click();
}
async function escolherMes(page: Page, rotulo: string) {
  await abrirOMes(page, rotulo);
  await semFolha(page);
}
async function noPainel(page: Page, mexer: (painel: Locator) => Promise<void>) {
  await page.getByRole('button', { name: /^Filtros, / }).click();
  const painel = page.getByRole('dialog', { name: 'Filtros de cobranças' });
  await mexer(painel);
  await painel.getByRole('button', { name: /^(Aplicar filtros|Mostrar )/ }).click();
  await expect(painel).toHaveCount(0);
  await semFolha(page);
}
const canceladas = (painel: Locator) => painel.getByRole('group', { name: 'Situação' }).getByRole('button', { name: 'Canceladas', exact: true }).click();
const emitidasEmSetembro = (painel: Locator) => painel.getByRole('group', { name: 'Emissão' }).getByLabel('Até').fill('30/09/2026');

for (const largura of [390, 1280]) {
  test(`situação (${largura}px): A receber sem nenhum chip; a do painel vira chip, solta o segmentado e o segmento a troca`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { naoTratadas, errosDaPagina } = await abrir(page);
    await expect(da(page, 'A receber')).toBeChecked();
    await expect(linhas(page)).toHaveCount(3);
    await expect(chips(page)).toHaveCount(0);
    await expect(page.getByText('Filtrando:')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Filtros, nenhum ligado' })).toBeVisible();

    await noPainel(page, canceladas);
    await expect(page.getByRole('button', { name: 'Tirar filtro: Situação: Canceladas' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Filtros, 1 ligado' })).toBeVisible();
    await expect(segmento(page).getByRole('radio', { checked: true })).toHaveCount(0);
    await expect(linhas(page)).toHaveCount(1);
    await expect(mes(page, 'Outubro 2026')).toBeVisible();

    await da(page, 'Pagas').click();
    await expect(chips(page)).toHaveCount(0);
    await expect(da(page, 'Pagas')).toBeChecked();
    await expect(page.getByRole('button', { name: 'Abrir cobrança de Dora Teste' })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
    expect(naoTratadas).toEqual([]);
  });

  test(`mês (${largura}px): setas, lista, todos os meses, período e voltar para este mês, sempre sem chip`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await abrir(page);
    const vencimentos = () => { const p = pedidos.filter((x) => x.caminho === '/financeiro/cobrancas').at(-1); return [p?.busca.get('de') ?? null, p?.busca.get('ate') ?? null]; };
    const voltar = page.getByRole('button', { name: 'Voltar para este mês' });
    await expect(mes(page, 'Outubro 2026')).toBeVisible();
    await expect(voltar).toHaveCount(0);

    await page.getByRole('button', { name: 'Mês de vencimento seguinte' }).click();
    await expect(mes(page, 'Novembro 2026')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Abrir cobrança de Gil Teste' })).toBeVisible();
    expect(vencimentos()).toEqual(['2026-11-01', '2026-11-30']);
    await voltar.click();
    await expect(mes(page, 'Outubro 2026')).toBeVisible();
    await expect(voltar).toHaveCount(0);
    await page.getByRole('button', { name: 'Mês de vencimento anterior' }).click();
    await expect(page.getByRole('button', { name: 'Abrir cobrança de Fabio Teste' })).toBeVisible();

    await escolherMes(page, 'Novembro 2026');
    await expect(page).toHaveURL(/mesVencimento=2026-11/);
    await escolherMes(page, 'Todos os meses');
    await expect(linhas(page)).toHaveCount(5);
    expect(vencimentos()).toEqual([null, null]);
    // Sem um mês em vigor as setas não têm de onde partir.
    await expect(page.getByRole('button', { name: /^Mês de vencimento seguinte/ })).toBeDisabled();
    await expect(voltar).toBeVisible();

    await abrirOMes(page, 'Escolher período');
    const folha = page.getByRole('dialog', { name: 'Período de vencimento' });
    await expect(folha.getByRole('button', { name: /^Ver o período/ })).toBeDisabled();
    await folha.getByLabel('De', { exact: true }).fill('01/09/2026');
    await folha.getByLabel('Até', { exact: true }).fill('10/10/2026');
    await folha.getByRole('button', { name: /^Ver o período/ }).click();
    await expect(folha).toHaveCount(0);
    await expect(linhas(page)).toHaveCount(2);
    expect(vencimentos()).toEqual(['2026-09-01', '2026-10-10']);
    await expect(chips(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Filtros, nenhum ligado' })).toBeVisible();
    await voltar.click();
    await expect(page).toHaveURL(/mesVencimento=2026-10/);
    await expect(linhas(page)).toHaveCount(3);
    expect(errosDaPagina).toEqual([]);
  });

  test(`contagens (${largura}px): cada número é o da lista, com e sem filtro; Limpar filtros preserva o mês e o segmento`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await abrir(page);
    const conferir = async (esperado: Record<string, number>) => {
      for (const [rotulo, n] of Object.entries(esperado)) {
        await da(page, rotulo).click();
        await expect(da(page, rotulo)).toBeChecked();
        await expect(da(page, rotulo)).toHaveAccessibleName(`${rotulo}, ${n}`);
        await expect(linhas(page)).toHaveCount(n);
      }
    };
    await conferir({ 'A receber': 3, Inadimplentes: 1, Pagas: 1, Todas: 6 });
    await noPainel(page, emitidasEmSetembro);
    await expect(chips(page)).toHaveCount(1);
    await conferir({ Todas: 5, Pagas: 1, Inadimplentes: 1, 'A receber': 2 });

    await page.getByRole('button', { name: 'Mês de vencimento seguinte' }).click();
    await conferir({ 'A receber': 1 });
    await page.getByRole('button', { name: 'Limpar filtros aplicados' }).click();
    await expect(chips(page)).toHaveCount(0);
    await expect(page.getByText('Filtrando:')).toHaveCount(0);
    await expect(mes(page, 'Novembro 2026')).toBeVisible();
    await expect(da(page, 'A receber')).toBeChecked();
  });

  test(`Exportar CSV (${largura}px): sai só o filtrado; lista vazia desliga o botão com o motivo`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos } = await abrir(page);
    await expect(linhas(page)).toHaveCount(3);
    const exportar = page.getByRole('button', { name: /^Exportar CSV das cobranças filtradas/ });
    await exportar.hover();
    await expect(page.getByText('Exporta só o que está filtrado: 3 cobranças.').filter({ visible: true })).toBeVisible();
    await page.getByRole('textbox', { name: 'Buscar nome do aluno' }).fill('bruno');
    await expect(linhas(page)).toHaveCount(1);
    const baixando = page.waitForEvent('download');
    await exportar.click();
    const arquivo = await baixando;
    const texto = await readFile((await arquivo.path())!, 'utf8');
    expect(arquivo.suggestedFilename()).toBe('cobrancas-2026-10-19.csv');
    expect(texto).toContain('Bruno Teste');
    expect(texto.trim().split('\n')).toHaveLength(2);
    const pedido = pedidos.find((p) => p.caminho === '/financeiro/exportacao/cobrancas')!;
    expect([pedido.busca.getAll('situacao'), pedido.busca.get('de'), pedido.busca.get('ate'), pedido.busca.get('busca')])
      .toEqual([['A_VENCER', 'VENCIDA'], '2026-10-01', '2026-10-31', 'bruno']);

    await page.getByRole('textbox', { name: 'Buscar nome do aluno' }).fill('ninguém');
    await expect(page.getByText('Nenhum aluno com este nome tem cobrança neste mês.', { exact: false })).toBeVisible();
    await expect(exportar).toBeDisabled();
  });
}

test('trocar mês e situação não pisca: nenhum quadro sem lista, o topo parado, e o que já foi visto volta na hora', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  let demora = 0;
  await abrir(page, { rotas: (estado) => ({
    'GET /financeiro/cobrancas': async (p, route) => {
      await new Promise((ok) => setTimeout(ok, demora));
      const { itens, contagens } = filtrarCobrancasFalsas(estado, p);
      const valorCentavos = itens.reduce((s, x) => s + x.valorCentavos, 0);
      const totais = { quantidade: itens.length, valorCentavos, avulsas: { quantidade: 0, valorCentavos: 0 }, mensalidades: { quantidade: itens.length, valorCentavos } };
      return json(route, { itens, total: itens.length, pagina: 0, totais, contagens });
    },
  }) });
  await expect(linhas(page)).toHaveCount(3);
  demora = 500;
  await page.evaluate(() => {
    const w = window as unknown as { vazios: number; topos: string[]; quadros: number };
    w.vazios = 0; w.quadros = 0; w.topos = [];
    const olhar = () => {
      w.quadros += 1;
      if (!document.querySelector('[aria-label^="Abrir cobrança de "]')) w.vazios += 1;
      const r = document.querySelector('[aria-label="Situação das cobranças"]')?.getBoundingClientRect();
      const topo = r ? `${Math.round(r.top)}|${Math.round(r.height)}` : 'sumiu';
      if (w.topos.at(-1) !== topo) w.topos.push(topo);
      requestAnimationFrame(olhar);
    };
    requestAnimationFrame(olhar);
  });
  await da(page, 'Pagas').click();
  await expect(linhas(page)).toHaveCount(1);
  await page.getByRole('radio', { name: /^Todas, / }).click();
  await expect(linhas(page)).toHaveCount(6);
  await page.getByRole('button', { name: 'Mês de vencimento seguinte' }).click();
  await expect(page.getByRole('button', { name: 'Abrir cobrança de Gil Teste' })).toBeVisible();
  // Já visto: vem da memória, antes da resposta de meio segundo.
  await page.getByRole('button', { name: 'Mês de vencimento anterior' }).click();
  await expect(linhas(page)).toHaveCount(6, { timeout: 350 });
  const medido = await page.evaluate(() => { const w = window as unknown as { vazios: number; topos: string[]; quadros: number }; return { vazios: w.vazios, topos: w.topos, quadros: w.quadros }; });
  expect(medido.quadros).toBeGreaterThan(20);
  expect(medido.vazios).toBe(0);
  expect(medido.topos).toHaveLength(1);
});

test('erro da API: a mensagem com "Tentar de novo", sem número inventado nos segmentos; e o ⓘ do título explica cada situação', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  let falhar = true;
  await abrir(page, { rotas: (estado) => ({
    'GET /financeiro/cobrancas': (p, route) => {
      if (falhar) { const e = erroApi(500, 'Falha simulada.', 'ERRO_INTERNO'); return json(route, e.corpo, e.status); }
      const { itens, contagens } = filtrarCobrancasFalsas(estado, p);
      return json(route, { itens, total: itens.length, pagina: 0, totais: null, contagens });
    },
  }) });
  const tentar = page.getByRole('button', { name: /Tentar de novo/ });
  await expect(tentar).toBeVisible();
  await expect(da(page, 'A receber')).toHaveAccessibleName('A receber');
  falhar = false;
  await tentar.click();
  await expect(da(page, 'A receber')).toHaveAccessibleName('A receber, 3');

  await page.getByRole('button', { name: 'Sobre esta tela' }).click();
  await expect(page.getByText(/^A receber: /)).toBeVisible();
  await expect(page.getByText(/^Inadimplentes: /)).toBeVisible();
});

// Teste-guarda do topo: tudo com 44 px, mesmo centro vertical na linha, nada passa da largura da tela.
const caixaDe = async (l: Locator) => (await l.boundingBox())!;
for (const [largura, altura] of [[1280, 800], [1366, 768], [1920, 1080], [2560, 1440], [3440, 1440]] as const) {
  test(`guarda do topo em ${largura}px: mesma altura e mesmo centro, com e sem "Voltar para este mês"`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    await abrir(page);
    await expect(linhas(page).first()).toBeVisible();
    const conferir = async (nome: string) => {
      const buscaDoAluno = page.getByRole('textbox', { name: 'Buscar nome do aluno' });
      const doMes = page.getByRole('group', { name: 'Mês de vencimento', exact: true });
      const filtros = page.getByRole('button', { name: /^Filtros, / });
      const exportar = page.getByRole('button', { name: /^Exportar CSV das/ });
      const nova = page.getByRole('button', { name: 'Nova cobrança avulsa' });
      const voltar = page.getByRole('button', { name: 'Voltar para este mês' });
      const primeira = [buscaDoAluno, doMes, filtros, ...(await voltar.count() ? [voltar] : [])];
      const segunda = [segmento(page), exportar, nova];
      const centros = async (ls: Locator[]) => Promise.all(ls.map(async (l) => { const b = await caixaDe(l); return b.y + b.height / 2; }));
      const grupos = largura >= 1920 ? [[...primeira, ...segunda]] : [primeira, segunda];
      for (const g of grupos) {
        const ys = await centros(g);
        expect(Math.max(...ys) - Math.min(...ys), `${nome}: centros ${ys.join(' ')}`).toBeLessThanOrEqual(1);
      }
      for (const l of [doMes, segmento(page), filtros, exportar, nova]) expect((await caixaDe(l)).height, nome).toBeCloseTo(44, 0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), nome).toBeLessThanOrEqual(0);
      const fim = await caixaDe(nova);
      expect(fim.x + fim.width).toBeLessThanOrEqual(largura);
    };
    await conferir('mês atual');
    if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/topo-${largura}.png` });
    await page.getByRole('button', { name: 'Mês de vencimento seguinte' }).click();
    await expect(mes(page, 'Novembro 2026')).toBeVisible();
    await conferir('outro mês');
    if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/topo-${largura}-outro-mes.png` });
  });
}

test('guarda do topo em 390px: o segmentado rola na própria faixa, a nova cobrança ocupa a largura e a tela não rola de lado', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrir(page, { consulta: '&situacao=PAGA&mesVencimento=2026-10' });
  await expect(linhas(page).first()).toBeVisible();
  const nova = await caixaDe(page.getByRole('button', { name: 'Nova cobrança avulsa' }));
  expect(nova.width).toBeGreaterThanOrEqual(390 - 2 * 24);
  // Com o contador, o "Filtros" continua ao lado da busca; o mês e o exportar fecham a mesma largura.
  await noPainel(page, emitidasEmSetembro);
  const y = async (l: Locator) => { const b = await caixaDe(l); return b.y + b.height / 2; };
  expect(Math.abs(await y(page.getByRole('button', { name: 'Filtros, 1 ligado' })) - await y(page.getByRole('textbox', { name: 'Buscar nome do aluno' })))).toBeLessThanOrEqual(1);
  expect(Math.abs(await y(page.getByRole('group', { name: 'Mês de vencimento', exact: true })) - await y(page.getByRole('button', { name: /^Exportar CSV das/ })))).toBeLessThanOrEqual(1);
  // Quem chega em "Pagas" vê o segmento escolhido inteiro.
  const pagas = await caixaDe(da(page, 'Pagas'));
  expect(pagas.x).toBeGreaterThanOrEqual(0);
  expect(pagas.x + pagas.width).toBeLessThanOrEqual(390);
  for (const l of [da(page, 'Pagas'), page.getByRole('button', { name: 'Mês de vencimento anterior' }), page.getByRole('button', { name: /^Exportar CSV das/ }), page.getByRole('button', { name: /^Filtros, / })]) {
    const b = await caixaDe(l);
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(b.width).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

for (const tema of ['CLARO', 'ESCURO'] as const) for (const largura of [390, 1280, 1920]) {
  test(`captura do topo ${largura}px ${tema}`, async ({ page }) => {
    test.skip(!process.env.CAPTURAS, 'Só para olhar a tela.');
    await page.setViewportSize({ width: largura, height: 900 });
    await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
    await abrir(page);
    await expect(linhas(page).first()).toBeVisible();
    const foto = (nome: string) => page.screenshot({ path: `${process.env.CAPTURAS}/${nome}-${largura}-${tema}.png` });
    await foto('normal');
    await noPainel(page, canceladas);
    await foto('chip');
    await page.getByRole('button', { name: 'Mês de vencimento seguinte' }).click();
    await expect(page.getByText(/^Nenhuma cobrança.* em 11\/2026/).first()).toBeVisible();
    await foto('vazio');
    await page.getByRole('button', { name: /^Mês de vencimento: .*Escolher\.$/ }).click();
    await expect(page.getByRole('listbox', { name: 'Mês de vencimento' })).toBeVisible();
    await foto('lista-do-mes');
  });
}
