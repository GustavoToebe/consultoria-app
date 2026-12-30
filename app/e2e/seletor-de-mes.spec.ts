import { expect, test, type Locator, type Page } from '@playwright/test';

import type { CobrancaResponse, LancamentoResponse } from '../src/api/financeiroTipos';
import { fixarHoje } from './aluno';
import { erroApi, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { COBRANCA_ATRASADA, LANCAMENTO_SIMPLES, estadoFinanceiro, rotasDoFinanceiro, sessaoComFinanceiro } from './financeiro-falso';
import { abrirSeletorDeMes, escolherMes, nomeDoMes, painelDoMes } from './seletor-de-mes';
import { caixaParada } from './layoutEstavel';

/**
 * O seletor de mês (22/12, `ui/SeletorDeMes`) nas Cobranças e nos Lançamentos: a borda inteira em qualquer estado, a largura que não
 * muda, a grade de meses com a contagem, os atalhos, o período no mesmo popover, o teclado e o encaixe na janela. Relógio em
 * 19/10/2026. Só dados fictícios, API simulada. `CAPTURAS=<pasta>` grava as imagens.
 */
const c = (n: number, alunoNome: string, vencimento: string, parcial: Partial<CobrancaResponse> = {}): CobrancaResponse => ({
  ...COBRANCA_ATRASADA, id: `c0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, alunoNome, criadoEm: '2025-09-28T12:00:00Z',
  vencimento, vencida: vencimento < '2026-10-19', diasDeAtraso: vencimento < '2026-10-19' ? 5 : null, ...parcial,
});
const LISTA = [
  c(1, 'Ana Teste', '2026-10-05'), c(2, 'Bruno Teste', '2026-10-22'), c(3, 'Caio Teste', '2026-10-28'), c(4, 'Dora Teste', '2025-11-10'),
  c(5, 'Elis Teste', '2026-12-05'), c(6, 'Fabio Teste', '2027-01-05'), c(7, 'Gil Teste', '2024-03-05', { situacao: 'PAGA', vencida: false, diasDeAtraso: null }),
];

async function abrir(page: Page, largura: number, { altura = 900, consulta = '', tema, rotas = {} }: { altura?: number; consulta?: string; tema?: 'CLARO' | 'ESCURO'; rotas?: RespostasApi } = {}) {
  await page.setViewportSize({ width: largura, height: altura });
  await fixarHoje(page);
  if (tema) await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  const estado = estadoFinanceiro({ cobrancas: LISTA.map((x) => ({ ...x })) });
  const api = await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estado), ...rotas });
  await page.goto(`/treinador/financeiro?aba=cobrancas${consulta}`);
  await expect(nomeDoMes(page)).toBeVisible();
  return api;
}
const grupo = (page: Page) => page.getByRole('group', { name: 'Mês de vencimento', exact: true });
const anterior = (page: Page) => page.getByRole('button', { name: 'Mês de vencimento anterior', exact: true });
const seguinte = (page: Page) => page.getByRole('button', { name: 'Mês de vencimento seguinte', exact: true });
const texto = (page: Page, t: string) => page.getByRole('button', { name: `Mês de vencimento: ${t}. Escolher.` });
const linha = (page: Page, nome: string) => page.getByRole('button', { name: `Abrir cobrança de ${nome}` });
const caixa = async (l: Locator) => { const b = (await caixaParada(l))!; return { x: b.x, y: b.y, w: b.width, h: b.height }; };
const foto = async (page: Page, nome: string) => { if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${nome}.png` }); };
const tranquilo = (page: Page) => page.mouse.move(2, 2);

for (const tema of ['CLARO', 'ESCURO'] as const) {
  test(`borda inteira e nada anda: mouse em cada parte, pressionado, foco e aberto (${tema.toLowerCase()})`, async ({ page }) => {
    await abrir(page, 1280, { tema });
    await expect(linha(page, 'Ana Teste')).toBeVisible();
    const partes = [anterior(page), nomeDoMes(page), seguinte(page)];
    const repouso = await Promise.all([grupo(page), ...partes, page.getByRole('button', { name: /^Filtros, / })].map(caixa));
    const iguais = async (quando: string) => expect(await Promise.all([grupo(page), ...partes, page.getByRole('button', { name: /^Filtros, / })].map(caixa)), quando).toEqual(repouso);
    // O realce (o desenho de dentro da parte) fica a 4 px da borda de fora, com o raio de fora menos a folga; o contorno é o último do grupo.
    const medir = (parte: Locator) => parte.evaluate((el) => {
      const externo = el.closest('[data-partes]')!;
      const contorno = getComputedStyle(externo.lastElementChild!);
      const realce = el.firstElementChild!;
      const [g, r, a, s] = [externo.getBoundingClientRect(), realce.getBoundingClientRect(), el.getBoundingClientRect(), getComputedStyle(realce)];
      return {
        fundo: s.backgroundColor, raio: s.borderTopLeftRadius, contorno: [contorno.borderTopWidth, contorno.borderRightWidth, contorno.borderBottomWidth, contorno.borderLeftWidth].join(' '),
        folga: [r.top - g.top, g.bottom - r.bottom, r.left - a.left, a.right - r.right].map(Math.round), raioDeFora: contorno.borderTopLeftRadius,
      };
    });
    const nada = 'rgba(0, 0, 0, 0)';
    for (const [i, parte] of partes.entries()) {
      await tranquilo(page);
      await expect.poll(async () => (await medir(parte)).fundo).toBe(nada);
      await parte.hover();
      await expect.poll(async () => (await medir(parte)).fundo).not.toBe(nada);
      const emCima = await medir(parte);
      expect(emCima).toMatchObject({ raio: '6px', raioDeFora: '10px', contorno: '1px 1px 1px 1px', folga: [4, 4, 4, 4] });
      await iguais(`mouse na parte ${i}`);
      if (process.env.CAPTURAS) await grupo(page).screenshot({ path: `${process.env.CAPTURAS}/parte-${i}-mouse-${tema}.png` });
      await page.mouse.down();
      await expect.poll(async () => (await medir(parte)).fundo).not.toBe(emCima.fundo);
      await iguais(`pressionada a parte ${i}`);
      if (process.env.CAPTURAS) await grupo(page).screenshot({ path: `${process.env.CAPTURAS}/parte-${i}-pressionada-${tema}.png` });
      await tranquilo(page);
      await page.mouse.up();
    }
    expect(await page.evaluate(() => getSelection()?.toString() ?? ''), 'arrastar para fora não seleciona o nome').not.toContain('Outubro');
    // Aberto: o nome fica realçado sem o mouse, e o anel do teclado cabe dentro da borda.
    await expect(painelDoMes(page)).toHaveCount(0);
    await page.keyboard.press('Tab');
    for (const [i, parte] of partes.entries()) {
      await parte.focus();
      const anel = await parte.evaluate((el) => { const s = getComputedStyle(el); return { estilo: s.outlineStyle, largura: parseFloat(s.outlineWidth), recuo: parseFloat(s.outlineOffset) }; });
      expect(anel, `foco na parte ${i}`).toEqual({ estilo: 'solid', largura: 2, recuo: -6 });
      await iguais(`foco na parte ${i}`);
      if (process.env.CAPTURAS) await grupo(page).screenshot({ path: `${process.env.CAPTURAS}/parte-${i}-foco-${tema}.png` });
    }
    await nomeDoMes(page).click();
    await expect(painelDoMes(page)).toBeVisible();
    await tranquilo(page);
    expect((await medir(nomeDoMes(page))).fundo).not.toBe(nada);
    await expect(nomeDoMes(page)).toHaveAttribute('aria-expanded', 'true');
    await iguais('aberto');
    await foto(page, `aberto-1280-${tema}`);
  });
}

for (const largura of [390, 1280]) {
  test(`largura fixa em ${largura}px: os 12 meses e os outros textos no mesmo lugar, alvos de 44 e a seta clicável sem mexer o mouse`, async ({ page }) => {
    await abrir(page, largura, { consulta: '&situacao=A_VENCER,VENCIDA&mesVencimento=2026-01' });
    const medidas = async () => ({ grupo: await caixa(grupo(page)), seta: await caixa(seguinte(page)) });
    await expect(texto(page, 'Janeiro 2026')).toBeVisible();
    const janeiro = await medidas();
    expect(janeiro.grupo.h).toBe(44);
    expect([janeiro.seta.w, janeiro.seta.h]).toEqual([44, 44]);
    await seguinte(page).hover();
    for (const nome of ['Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']) {
      await page.mouse.down();
      await page.mouse.up();
      await expect(texto(page, `${nome} 2026`)).toBeVisible();
      expect(await medidas(), nome).toEqual(janeiro);
    }
    for (const [opcao, mostra] of [['Próximos 7 dias', 'Próximos 7 dias'], ['Todos os meses', 'Todos os meses']]) {
      await escolherMes(page, opcao);
      await expect(texto(page, mostra)).toBeVisible();
      expect(await medidas(), opcao).toEqual(janeiro);
    }
    // Todo texto cabe inteiro na largura reservada, inclusive o período de anos diferentes.
    await page.goto('/treinador/financeiro?aba=cobrancas&de=2025-12-20&ate=2027-01-05');
    await expect(texto(page, '20/12/25 a 05/01/27')).toBeVisible();
    expect(await medidas()).toEqual(janeiro);
    expect(await nomeDoMes(page).getByText('20/12/25 a 05/01/27').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  });

  test(`grade em ${largura}px: contagem, limite dos anos, mês de outro ano e "Este mês"; lista, totais e CSV seguem a escolha`, async ({ page }) => {
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura);
    const ultimo = (caminho: string) => { const p = pedidos.filter((x) => x.caminho === caminho).at(-1); return [p?.busca.get('de') ?? null, p?.busca.get('ate') ?? null]; };
    await expect(linha(page, 'Ana Teste')).toBeVisible();
    expect(ultimo('/financeiro/cobrancas/meses')).toEqual([null, null]);
    expect(pedidos.filter((p) => p.caminho === '/financeiro/cobrancas/meses')).toHaveLength(1);
    let painel = await abrirSeletorDeMes(page);
    const mes = (nome: string) => painel.getByRole('button', { name: new RegExp(`^${nome}`) });
    await expect(painel.getByRole('group', { name: 'Meses de 2026' }).getByRole('button')).toHaveCount(12);
    await expect(mes('Outubro 2026')).toHaveAccessibleName('Outubro 2026, 3 cobranças, mês atual');
    await expect(mes('Outubro 2026')).toHaveAttribute('aria-pressed', 'true');
    await expect(mes('Dezembro 2026')).toHaveAccessibleName('Dezembro 2026, 1 cobrança');
    await expect(mes('Novembro 2026')).toHaveAccessibleName('Novembro 2026, nenhuma cobrança');
    for (const b of await painel.getByRole('button').all()) { const t = await caixa(b); expect(Math.min(t.w, t.h)).toBeGreaterThanOrEqual(44); }
    // A receber: de novembro de 2025 a janeiro de 2027 (a de 2024 está paga).
    await painel.getByRole('button', { name: 'Próximo ano' }).click();
    await expect(mes('Janeiro 2027')).toHaveAccessibleName('Janeiro 2027, 1 cobrança');
    await expect(painel.getByRole('button', { name: 'Próximo ano' })).toBeDisabled();
    await painel.getByRole('button', { name: 'Ano anterior' }).click();
    await painel.getByRole('button', { name: 'Ano anterior' }).click();
    await expect(painel.getByRole('button', { name: 'Ano anterior' })).toBeDisabled();
    await mes('Novembro 2025').click();
    await expect(painel).toHaveCount(0);
    await expect(texto(page, 'Novembro 2025')).toBeVisible();
    await expect(linha(page, 'Dora Teste')).toBeVisible();
    await expect(linha(page, 'Ana Teste')).toHaveCount(0);
    await expect(page.getByLabel(/^Total: |^Totais/).or(page.getByText('Totais', { exact: true })).first()).toBeVisible();
    expect(ultimo('/financeiro/cobrancas')).toEqual(['2025-11-01', '2025-11-30']);
    const baixando = page.waitForEvent('download');
    await page.getByRole('button', { name: /^Exportar CSV das/ }).click();
    await baixando;
    expect(ultimo('/financeiro/exportacao/cobrancas')).toEqual(['2025-11-01', '2025-11-30']);
    // Trocar de mês não pede as contagens de novo; trocar a situação pede (os outros filtros valem nelas).
    expect(pedidos.filter((p) => p.caminho === '/financeiro/cobrancas/meses')).toHaveLength(1);
    await page.getByRole('radio', { name: /^Pagas/ }).click();
    await expect.poll(() => pedidos.filter((p) => p.caminho === '/financeiro/cobrancas/meses').at(-1)?.busca.getAll('situacao')).toEqual(['PAGA']);

    // Mês sem cobrança continua clicável, e o vazio diz qual é.
    painel = await abrirSeletorDeMes(page);
    await mes('Junho 2025').click();
    await expect(page.getByText(/^Nenhuma cobrança.* em 06\/2025/).first()).toBeVisible();
    await foto(page, `vazio-${largura}`);
    await escolherMes(page, 'Este mês');
    await expect(texto(page, 'Outubro 2026')).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`fora de um mês e período em ${largura}px: setas apagadas com o motivo; Voltar não muda nada, Aplicar troca o texto`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, largura);
    await escolherMes(page, 'Próximos 7 dias');
    await expect(texto(page, 'Próximos 7 dias')).toBeVisible();
    await expect(linha(page, 'Bruno Teste')).toBeVisible();
    for (const seta of [anterior(page), seguinte(page)]) {
      await expect(seta).toBeDisabled();
      await expect(seta).toHaveAccessibleDescription('Escolha um mês para navegar');
    }
    const antes = pedidos.length;
    if (largura >= 768) {
      await seguinte(page).hover();
      await expect(page.getByText('Escolha um mês para navegar').filter({ visible: true })).toBeVisible();
      expect(await seguinte(page).evaluate((el) => getComputedStyle(el.firstElementChild!).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
      await seguinte(page).click({ force: true });
      await tranquilo(page);
    }

    const painel = await abrirSeletorDeMes(page);
    await painel.getByRole('button', { name: 'Escolher período' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    const aplicar = painel.getByRole('button', { name: 'Aplicar' });
    await expect(aplicar).toBeDisabled();
    await painel.getByRole('button', { name: '20 de outubro de 2026' }).click();
    await expect(aplicar).toBeDisabled();
    // O segundo toque antes do primeiro: os dois trocam de lugar.
    await painel.getByRole('button', { name: /^5 de outubro de 2026/ }).click();
    await expect(painel.getByRole('button', { name: '5 de outubro de 2026, início', exact: true })).toBeVisible();
    await expect(painel.getByRole('button', { name: '20 de outubro de 2026, fim' })).toBeVisible();
    await foto(page, `periodo-${largura}`);
    await painel.getByRole('button', { name: 'Voltar' }).click();
    await expect(painel.getByRole('group', { name: 'Meses de 2026' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(painel).toHaveCount(0);
    await expect(texto(page, 'Próximos 7 dias')).toBeVisible();
    expect(pedidos.length).toBe(antes);

    await abrirSeletorDeMes(page);
    await painel.getByRole('button', { name: 'Escolher período' }).click();
    await painel.getByRole('button', { name: /^5 de outubro de 2026/ }).click();
    await painel.getByRole('button', { name: '20 de outubro de 2026' }).click();
    await aplicar.click();
    await expect(painel).toHaveCount(0);
    await expect(texto(page, '05/10 a 20/10')).toBeVisible();
    await expect(page).toHaveURL(/de=2026-10-05&ate=2026-10-20/);
    await expect(linha(page, 'Ana Teste')).toBeVisible();
    await expect(linha(page, 'Bruno Teste')).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}

test('teclado: Enter abre no mês em vigor, as setas andam e viram o ano, Enter escolhe, Esc fecha sem mudar e o Tab sai', async ({ page }) => {
  await abrir(page, 1280);
  await expect(linha(page, 'Ana Teste')).toBeVisible();
  await nomeDoMes(page).focus();
  await page.keyboard.press('Enter');
  const painel = painelDoMes(page);
  const mes = (nome: string) => painel.getByRole('button', { name: new RegExp(`^${nome}`) });
  await expect(mes('Outubro 2026')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(mes('Julho 2026')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(painel).toHaveCount(0);
  await expect(texto(page, 'Outubro 2026')).toBeFocused();

  await page.keyboard.press('Enter');
  for (const tecla of ['ArrowDown', 'ArrowRight']) await page.keyboard.press(tecla);
  await expect(mes('Fevereiro 2027')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(texto(page, 'Janeiro 2027')).toBeFocused();
  await expect(linha(page, 'Fabio Teste')).toBeVisible();

  // Período pelo teclado: a grade de dias anda e Enter marca as pontas.
  await page.keyboard.press('Enter');
  await painel.getByRole('button', { name: 'Escolher período' }).focus();
  await page.keyboard.press('Enter');
  await painel.getByLabel('Dias de Janeiro 2027').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(painel.getByRole('button', { name: '2 de janeiro de 2027, início' })).toBeVisible();
  await expect(painel.getByRole('button', { name: '9 de janeiro de 2027, fim' })).toBeVisible();
  await painel.getByRole('button', { name: 'Aplicar' }).focus();
  await page.keyboard.press('Tab');
  await expect(painel).toHaveCount(0);
  await expect(texto(page, 'Janeiro 2027')).toBeVisible();
});

test('o último ano com cobrança: a seta apaga com o motivo e não perde o foco', async ({ page }) => {
  await abrir(page, 1280, { consulta: '&situacao=A_VENCER,VENCIDA&mesVencimento=2027-12' });
  await expect(texto(page, 'Dezembro 2027')).toBeVisible();
  await expect(seguinte(page)).toBeDisabled();
  await expect(seguinte(page)).toHaveAccessibleDescription('Nenhuma cobrança em 2028 com estes filtros.');
  await anterior(page).click();
  await expect(texto(page, 'Novembro 2027')).toBeVisible();
  await seguinte(page).focus();
  await page.keyboard.press('Enter');
  await expect(texto(page, 'Dezembro 2027')).toBeVisible();
  await expect(seguinte(page)).toBeFocused();
});

test('sem as contagens (API anterior): a grade funciona sem número, sem apagar mês e sem limite de ano', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, { rotas: { 'GET /financeiro/cobrancas/meses': erroApi(404, 'Não encontrado.', 'NAO_ENCONTRADO') } });
  await expect(linha(page, 'Ana Teste')).toBeVisible();
  const painel = await abrirSeletorDeMes(page);
  await expect(painel.getByRole('button', { name: 'Novembro 2026', exact: true })).toBeVisible();
  for (let i = 0; i < 3; i += 1) await painel.getByRole('button', { name: 'Ano anterior' }).click();
  await painel.getByRole('button', { name: 'Março 2023', exact: true }).click();
  await expect(texto(page, 'Março 2023')).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test.describe('toque', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('o realce não fica preso depois de soltar', async ({ page }) => {
    await abrir(page, 390);
    await seguinte(page).tap();
    await expect(texto(page, 'Novembro 2026')).toBeVisible();
    await expect.poll(() => seguinte(page).evaluate((el) => getComputedStyle(el.firstElementChild!).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    // A dica do nome é do mouse e do teclado: o toque não a abre.
    await expect(page.getByText('Próximo mês').filter({ visible: true })).toHaveCount(0);
  });
});

for (const [largura, altura] of [[1280, 720], [1366, 768], [1920, 1080], [2560, 1440], [3440, 1440], [390, 844]] as const) {
  test(`o popover inteiro na janela, colado à esquerda e sem rolar em ${largura}×${altura}`, async ({ page }) => {
    await abrir(page, largura, { altura, tema: largura === 1366 || largura === 390 ? 'ESCURO' : 'CLARO' });
    await expect(linha(page, 'Ana Teste')).toBeVisible();
    const painel = await abrirSeletorDeMes(page);
    const conferir = async (nome: string) => {
      const b = await caixa(painel);
      expect(b.x, nome).toBeGreaterThanOrEqual(0);
      expect(b.y, nome).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w, nome).toBeLessThanOrEqual(largura);
      expect(b.y + b.h, nome).toBeLessThanOrEqual(altura);
      if (largura >= 768) expect(Math.abs(b.x - (await caixa(grupo(page))).x), nome).toBeLessThanOrEqual(1);
      expect(await painel.evaluate((el) => [el, ...el.querySelectorAll('*')].filter((n) => /auto|scroll/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 1).length), `${nome}: rola`).toBe(0);
      await foto(page, `janela-${largura}-${nome}`);
    };
    await conferir('meses');
    await painel.getByRole('button', { name: 'Escolher período' }).click();
    await painel.getByRole('button', { name: '12 de outubro de 2026' }).click();
    await conferir('periodo');
  });
}

for (const largura of [390, 1280]) {
  test(`Extrato em ${largura}px: o mesmo seletor, sem "Próximos 7 dias"; mês, período e todos os meses vão ao pedido e o vazio oferece todos`, async ({ page }) => {
    const lancamento = (n: number, data: string): LancamentoResponse => ({
      id: `l0000000-0000-4000-8000-00000000000${n}`, data, descricao: `Lançamento ${n}`, valorCentavos: 5_000, tipo: 'SAIDA', categoria: null, criadoEm: '2026-10-10T12:00:00Z', versao: 0, ...LANCAMENTO_SIMPLES,
    });
    const todos = [lancamento(1, '2026-10-10'), lancamento(2, '2026-09-10')];
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, { rotas: {
      'GET /financeiro/extrato': (p, route) => {
        const itens = todos.filter((l) => (!p.busca.get('de') || l.data >= p.busca.get('de')!) && (!p.busca.get('ate') || l.data <= p.busca.get('ate')!)).map((l) => ({
          origem: 'LANCAMENTO', id: l.id, data: l.data, tipo: l.tipo, valorCentavos: l.valorCentavos, contaId: null, destinoId: null, categoria: null, grupo: null,
          descricao: l.descricao, alunoNome: null, cobranca: null, lancamento: l, transferencia: null,
        }));
        const saiu = itens.reduce((soma, i) => soma + i.valorCentavos, 0);
        return route.fulfill({ json: { itens, total: itens.length, pagina: 0, entrouCentavos: 0, saiuCentavos: saiu, diferencaCentavos: -saiu }, headers: { 'access-control-allow-origin': '*' } });
      },
    } });
    await page.goto('/treinador/financeiro?aba=lancamentos');
    const seletor = 'Mês do extrato';
    const pedido = () => { const p = pedidos.filter((x) => x.caminho === '/financeiro/extrato').at(-1); return [p?.busca.get('de') ?? null, p?.busca.get('ate') ?? null]; };
    await expect(page.getByRole('button', { name: `${seletor}: Outubro 2026. Escolher.` })).toBeVisible();
    const painel = await abrirSeletorDeMes(page, seletor);
    await expect(painel.getByRole('button', { name: 'Próximos 7 dias' })).toHaveCount(0);
    await foto(page, `extrato-mes-${largura}`);
    await painel.getByRole('button', { name: 'Setembro 2026' }).click();
    await expect(page.getByRole('button', { name: `${seletor}: Setembro 2026. Escolher.` })).toBeVisible();
    await expect(page.getByText('Lançamento 2', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Lançamento 1', { exact: true })).toHaveCount(0);
    expect(pedido()).toEqual(['2026-09-01', '2026-09-30']);
    await page.getByRole('button', { name: `${seletor} anterior` }).click();
    await expect(page.getByText('Nenhuma movimentação neste período')).toBeVisible();
    await expect(page.getByText('Nada entrou nem saiu nestas datas.')).toBeVisible();
    await page.getByRole('button', { name: 'Ver todos os meses' }).click();
    await expect(page.getByText('Lançamento 1', { exact: true }).first()).toBeVisible();
    expect(pedido()).toEqual([null, null]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('botão dentro do campo (calendário): o realce não cobre a borda do campo', async ({ page }) => {
  await abrir(page, 1280);
  await page.getByRole('button', { name: /^Filtros, / }).click();
  const painel = page.getByRole('dialog', { name: 'Filtros de cobranças' });
  const botao = painel.getByRole('button', { name: 'Abrir calendário' }).first();
  await botao.scrollIntoViewIfNeeded();
  await botao.hover();
  const campo = await caixa(painel.getByLabel('De (Emissão)', { exact: true }));
  const realce = await botao.evaluate((el) => { const r = el.firstElementChild!.getBoundingClientRect(); return { y: r.y, w: r.width, h: r.height, x: r.x, fundo: getComputedStyle(el.firstElementChild!).backgroundColor }; });
  expect(realce.fundo).not.toBe('rgba(0, 0, 0, 0)');
  expect([realce.y - campo.y, campo.y + campo.h - realce.y - realce.h, campo.x + campo.w - realce.x - realce.w].map(Math.round)).toEqual([4, 4, 4]);
  await foto(page, 'campo-com-botao');
});
