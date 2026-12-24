import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, type Locator, type Page, test } from '@playwright/test';

import type { AgendaPessoal, OcorrenciaDeEvento } from '../src/api/agendaTipos';
import type { AtualizacaoDaLista } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { json, PERMISSOES_TREINADOR, type PedidoFalso, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada, esperarAssentar } from './layoutEstavel';

/**
 * O canto "Dia todo" da Semana (pedido de 22/12, `docs/regras/app-agenda.md`): o rótulo no desenho das horas, a seta que mostra
 * todos, o "+7", a faixa aberta com rolagem por dentro e a faixa das horas recolhidas. Com `CAPTURAS_PASTA`, grava as PNG.
 * Relógio em segunda, 19/10/2026, 12:00. Só dados fictícios.
 */
const LARGURAS = [[1280, 800], [1366, 768], [1920, 1080], [2560, 1440], [3440, 1440]] as const;
const PASTA = process.env.CAPTURAS_PASTA;
const SEGUNDA = 'segunda-feira, 19 de outubro de 2026';
const NOME_LONGO = 'Maximiliana Fictícia de Albuquerque Demonstração Sobrenome Comprido';

const id = (prefixo: string, n: number) => `${prefixo}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const instante = (data: string, hora: string) => new Date(`${data}T${hora}:00-03:00`).toISOString();
let vez = 0;
const atualizacoes = (data: string, quantas: number): AtualizacaoDaLista[] => Array.from({ length: quantas }, (_, i) => {
  vez += 1;
  return {
    id: id('d', vez), pastaId: id('f', vez), alunoId: id('a', vez), nomeAluno: i === 0 ? NOME_LONGO : `Aluno Fictício ${String(i).padStart(2, '0')}`, dataAtualizacao: data, fase: 'ABERTA',
    diasParaData: 0, diasDeAtraso: 0, atrasoAte: null,
  };
});
/** Por dia da semana de hoje: 11, 0, 4, 5 e 6. A semana seguinte não tem nada escondido. */
const DA_SEMANA = [...atualizacoes('2026-10-19', 11), ...atualizacoes('2026-10-21', 4), ...atualizacoes('2026-10-22', 5), ...atualizacoes('2026-10-23', 6)];
const ATUALIZACOES = [...DA_SEMANA, ...atualizacoes('2026-10-27', 5)];
const AGENDAS: AgendaPessoal[] = [{ id: id('b', 1), nome: 'Pessoal', cor: 'TURQUESA', versao: 0 }];
const evento = (n: number, data: string, hora: string, horaFim: string, titulo: string): OcorrenciaDeEvento => ({
  eventoId: id('e', n), agendaId: AGENDAS[0].id, dataOriginal: data, data, hora, horaFim, diaInteiro: false, titulo,
  local: null, descricao: null, recorrente: false, lembretesMinutos: [], inicio: instante(data, hora), fim: instante(data, horaFim),
});
const entre = (p: PedidoFalso, data: string) => data >= (p.busca.get('de') ?? '') && data <= (p.busca.get('ate') ?? '');

const API: RespostasApi = {
  'GET /inscricoes': { corpo: { itens: [], total: 0 } },
  'GET /painel': { corpo: { atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 11, alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [] } },
  'GET /alunos': { corpo: { itens: [], total: 0 } },
  'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
  'GET /atualizacoes': (p, route) => json(route, ATUALIZACOES.filter((a) => entre(p, a.dataAtualizacao!))),
  'GET /agenda/agendas': { corpo: AGENDAS },
  'GET /agenda/compromissos': { corpo: [] },
  'GET /agenda/eventos': { corpo: [] },
  'GET /agenda/resumo': { corpo: { dias: [] } },
};

async function abrir(page: Page, largura: number, altura: number, rotas: RespostasApi = {}, caminho = '/treinador/agenda') {
  await page.setViewportSize({ width: largura, height: altura });
  await fixarHoje(page);
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'AGENDA_LER', 'AGENDA_ALTERAR', 'ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER'] })), ...API, ...rotas,
  });
  await page.goto(caminho);
  await expect(page.getByRole('radiogroup', { name: 'Visão do calendário' })).toBeVisible();
  // A margem da `Tela` muda logo depois do primeiro quadro: medir antes disso compara duas larguras.
  if (largura >= 1280) await esperarAssentar(page, 'css:[data-coluna]', 7);
}
const foto = async (page: Page, nome: string) => {
  if (!PASTA) return;
  mkdirSync(PASTA, { recursive: true });
  // A troca de visão esmaece em 120 ms: a foto espera o fim.
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(PASTA, `${nome}.png`) });
};
const caixa = async (l: Locator) => (await caixaParada(l))!;
const direita = (c: { x: number; width: number }) => c.x + c.width;
const meio = (c: { y: number; height: number }) => c.y + c.height / 2;
const semRolagemLateral = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
const daFaixa = (page: Page) => page.getByTestId('faixa-de-dia-inteiro');
const seta = (page: Page) => daFaixa(page).getByRole('button', { name: /^Mostrar (todos|menos)/ });
const desenho = (page: Page) => seta(page).locator('> div').first();
const colunas = (page: Page) => page.locator('[data-coluna]').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width)]; }));
const cabecalhos = (page: Page) => page.getByRole('button', { name: /^Abrir o dia / }).evaluateAll((l) => l.map((e) => { const r = e.parentElement!.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width)]; }));
const letra = (l: Locator) => l.evaluate((e) => { const c = getComputedStyle(e); return [c.fontSize, c.fontFamily, c.fontWeight, c.color, c.lineHeight]; });

for (const [largura, altura] of LARGURAS) {
  test.describe(`${largura}px`, () => {
    test('recolhida: "Dia todo" no desenho das horas, a seta na última linha e o "+7" no prumo do texto', async ({ page }) => {
      await abrir(page, largura, altura);
      const faixa = daFaixa(page);
      // 11, 0, 4, 5 e 6 itens: 4 e "+7", nada, 4, 5 e 4 e "+2".
      await expect(faixa.getByRole('button', { name: /^Abrir atualização/ })).toHaveCount(4 + 4 + 5 + 4);
      const mais = faixa.getByRole('button', { name: `Mais 7 de dia inteiro em ${SEGUNDA}. Ver todos` });
      await expect(mais).toHaveText('+7');
      await expect(faixa.getByText(/^\+\d+$/)).toHaveText(['+7', '+2']);
      await expect(seta(page)).toHaveAccessibleName('Mostrar todos (mais 9)');
      await expect(seta(page)).toHaveAttribute('aria-expanded', 'false');

      const rotulo = faixa.getByText('Dia todo', { exact: true });
      const hora = page.getByText('07:00', { exact: true });
      expect(await letra(rotulo)).toEqual(await letra(hora));
      const [r, h, s, m, primeiro, f] = await Promise.all([rotulo, hora, desenho(page), mais, faixa.getByRole('button', { name: /^Abrir atualização/ }).first(), faixa].map(caixa));
      const linhas = await rotulo.evaluate((e) => { const faixaDoTexto = document.createRange(); faixaDoTexto.selectNodeContents(e); return faixaDoTexto.getClientRects().length; });
      expect(linhas).toBe(1);
      expect(Math.abs(direita(r) - direita(h))).toBeLessThanOrEqual(1);
      expect(Math.abs(meio(r) - meio(primeiro))).toBeLessThanOrEqual(1);
      expect([s.width, s.height]).toEqual([32, 32]);
      const alvo = await caixa(seta(page));
      expect(Math.min(alvo.width, alvo.height)).toBeGreaterThanOrEqual(44);
      expect(Math.abs(direita(s) - direita(r))).toBeLessThanOrEqual(1);
      expect(Math.abs(meio(s) - meio(m))).toBeLessThanOrEqual(1);
      // Pelo menos 8 px da borda e do primeiro dia.
      const [primeiraColuna] = await colunas(page);
      for (const c of [r, s]) {
        expect(c.x - f.x).toBeGreaterThanOrEqual(8);
        expect(primeiraColuna[0] - direita(c)).toBeGreaterThanOrEqual(8);
      }
      const texto = await caixa(faixa.getByText('Aluno Fictício 01').first());
      expect(Math.abs((await caixa(mais.getByText('+7'))).x - texto.x)).toBeLessThanOrEqual(1);
      // O "+7" responde ao mouse com um fundo.
      const fundo = () => mais.evaluate((e) => getComputedStyle(e).backgroundColor);
      const parado = await fundo();
      await mais.hover();
      await expect.poll(fundo).not.toBe(parado);
      expect(await cabecalhos(page)).toEqual(await colunas(page));
      await semRolagemLateral(page);
      await foto(page, `${largura}-recolhida`);
    });

    test('aberta: 30 itens num dia rolam por dentro, com o cabeçalho parado e a grade à vista', async ({ page }) => {
      const trinta = [...DA_SEMANA, ...atualizacoes('2026-10-20', 30)];
      await abrir(page, largura, altura, { 'GET /atualizacoes': (p, route) => json(route, trinta.filter((a) => entre(p, a.dataAtualizacao!))) });
      const cabecalho = page.getByRole('button', { name: /^Abrir o dia terça-feira, 20 de outubro/ });
      const antes = { cabecalho: await caixa(cabecalho), colunas: await colunas(page) };
      await page.getByRole('button', { name: 'Mostrar todos (mais 35)' }).click();
      const faixa = daFaixa(page);
      await expect(faixa.getByRole('button', { name: /^Abrir atualização/ })).toHaveCount(DA_SEMANA.length + 30);
      await expect(seta(page)).toHaveAccessibleName('Mostrar menos');
      const f = await caixa(faixa);
      expect(f.height).toBeLessThanOrEqual(altura * 0.4 + 2);
      const ultimo = faixa.getByRole('button', { name: 'Abrir atualização de Aluno Fictício 29' });
      await expect(ultimo).not.toBeInViewport();
      await faixa.getByRole('button', { name: /^Abrir atualização/ }).first().hover();
      await page.mouse.wheel(0, 5000);
      await expect(ultimo).toBeInViewport();
      expect(await caixa(cabecalho)).toEqual(antes.cabecalho);
      expect(await colunas(page)).toEqual(antes.colunas);
      expect(await cabecalhos(page)).toEqual(antes.colunas);
      // A grade de horas continua embaixo, com pelo menos uma hora à vista; a seta fica no fim da faixa.
      await expect(page.getByText('07:00', { exact: true })).toBeInViewport();
      expect(f.y + f.height - (await caixa(desenho(page))).y).toBeLessThanOrEqual(40);
      await semRolagemLateral(page);
      await foto(page, `${largura}-aberta-30`);
    });

    test('a escolha vale nas outras semanas, sem seta onde nada está escondido e sem mudar as colunas', async ({ page }) => {
      await abrir(page, largura, altura);
      await seta(page).click();
      await expect(seta(page)).toHaveAccessibleName('Mostrar menos');
      const antes = await colunas(page);
      await page.getByRole('button', { name: 'Próxima semana' }).click();
      // Cinco num dia cabem: todos à vista, sem "+N" nem seta.
      await expect(daFaixa(page).getByRole('button', { name: /^Abrir atualização/ })).toHaveCount(5);
      await expect(seta(page)).toHaveCount(0);
      await expect(daFaixa(page).getByText(/^\+\d+$/)).toHaveCount(0);
      expect(await colunas(page)).toEqual(antes);
      await foto(page, `${largura}-sem-seta`);
      // Semana sem nada de dia inteiro: a faixa some e as colunas ficam iguais.
      await page.getByRole('button', { name: 'Próxima semana' }).click();
      await expect(daFaixa(page)).toHaveCount(0);
      expect(await colunas(page)).toEqual(antes);
      await page.getByRole('button', { name: 'Hoje', exact: true }).click();
      await expect(seta(page)).toHaveAccessibleName('Mostrar menos');
      expect(await colunas(page)).toEqual(antes);
    });

    test('horas recolhidas: a faixa inteira clica, com a seta no prumo da de cima e o aviso do que há nelas', async ({ page }) => {
      await abrir(page, largura, altura, { 'GET /agenda/eventos': (p, route) => json(route, [evento(1, '2026-10-20', '04:00', '05:00', 'Voo fictício'), evento(2, '2026-10-21', '05:00', '08:00', 'Prova fictícia')].filter((e) => entre(p, e.data))) });
      // Com item de madrugada ela abre sozinha; recolhida pela pessoa, o aviso continua.
      const madrugada = page.getByRole('button', { name: /^(Mostrar|Recolher) 00:00 – 06:00/ });
      await expect(madrugada).toHaveAccessibleName(/^Recolher 00:00 – 06:00 · 2\seventos$/);
      const voo = page.getByRole('button', { name: /^Abrir evento Voo fictício/ });
      await expect(voo).toBeInViewport();
      await madrugada.scrollIntoViewIfNeeded();
      await madrugada.click();
      await expect(madrugada).toHaveAccessibleName(/^Mostrar 00:00 – 06:00 · 2\seventos$/);
      await expect(madrugada).toHaveText(/^00:00 – 06:00 · 2\seventos$/);
      await expect(voo).toHaveCount(0);
      // O que passa das 06:00 mostra o pedaço à vista, a partir do começo da grade.
      const prova = await caixa(page.getByRole('button', { name: /^Abrir evento Prova fictícia/ }));
      const daMadrugada = await caixa(madrugada);
      expect(Math.abs(prova.y - (daMadrugada.y + daMadrugada.height))).toBeLessThanOrEqual(3);
      expect(prova.height).toBeGreaterThan(80);
      expect(prova.height).toBeLessThanOrEqual(97);
      expect(daMadrugada.height).toBe(32);
      const [primeiraColuna] = await colunas(page);
      const icone = await caixa(madrugada.locator('svg'));
      const deCima = await caixa(seta(page).locator('svg'));
      expect(Math.abs(icone.x - deCima.x)).toBeLessThanOrEqual(1);
      const texto = await caixa(madrugada.getByText(/00:00/));
      expect(texto.x - primeiraColuna[0]).toBeGreaterThanOrEqual(6);
      expect(texto.x - primeiraColuna[0]).toBeLessThanOrEqual(12);
      await foto(page, `${largura}-madrugada`);
      // A ponta direita também clica.
      await page.mouse.click(direita(daMadrugada) - 12, meio(daMadrugada));
      await expect(voo).toBeVisible();
    });
  });
}

test('teclado: Tab chega na seta e no "+7", Enter abre e Esc fecha, com o foco de volta', async ({ page }) => {
  await abrir(page, 1366, 768);
  await page.getByRole('button', { name: /^Abrir o dia domingo/ }).focus();
  await page.keyboard.press('Tab');
  await expect(seta(page)).toBeFocused();
  await expect(page.getByText('Mostrar todos (mais 9)').last()).toBeVisible();
  await foto(page, '1366-foco-na-seta');
  await page.keyboard.press('Enter');
  await expect(seta(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(seta(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(seta(page)).toHaveAttribute('aria-expanded', 'false');
  // De dentro da lista aberta, o Esc recolhe e o foco vai para a seta (o item focado pode ter sumido).
  await page.keyboard.press('Enter');
  await daFaixa(page).getByRole('button', { name: 'Abrir atualização de Aluno Fictício 10' }).focus();
  await page.keyboard.press('Escape');
  await expect(seta(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(seta(page)).toBeFocused();

  // Os quatro itens da segunda e o "+7".
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('Tab');
  const mais = daFaixa(page).getByRole('button', { name: /^Mais 7 de dia inteiro/ });
  await expect(mais).toBeFocused();
  await page.keyboard.press('Enter');
  const doDia = page.getByRole('dialog', { name: 'Segunda-feira, 19 de outubro de 2026' });
  await expect(doDia.getByRole('button', { name: /^Abrir atualização/ })).toHaveCount(11);
  // O nome inteiro, sem reticências.
  const nome = doDia.getByText(NOME_LONGO);
  expect(await nome.evaluate((e) => e.scrollWidth <= e.clientWidth && getComputedStyle(e).textOverflow !== 'ellipsis')).toBe(true);
  await foto(page, '1366-lista-do-dia');
  await page.keyboard.press('Escape');
  await expect(doDia).toBeHidden();
  await expect(mais).toBeFocused();

  // Da lista ao aluno.
  await mais.click();
  // A lista ainda se ajusta ao "+7" depois de abrir: tocar antes perde o toque (o mesmo de `agenda-presencial`).
  await esperarAssentar(page, 'css:[role="dialog"]');
  await doDia.getByRole('button', { name: /^Abrir atualização de Aluno Fictício 05/ }).click();
  await page.getByTestId('balao-do-item').getByRole('button', { name: 'Abrir ficha', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${DA_SEMANA[5].alunoId}`));
});

for (const largura of [360, 390, 430]) {
  test(`celular ${largura}px: a Semana é a lista por dia, com os 11 do dia e sem rolagem lateral`, async ({ page }) => {
    await abrir(page, largura, 844, {}, '/treinador/agenda?visao=semana');
    await expect(page.getByRole('button', { name: /^Abrir atualização/ })).toHaveCount(DA_SEMANA.length);
    await expect(daFaixa(page)).toHaveCount(0);
    await semRolagemLateral(page);
    await foto(page, `${largura}-semana`);
  });
}

test('capturas no tema escuro', async ({ page }) => {
  test.skip(!PASTA, 'só com CAPTURAS_PASTA');
  await page.addInitScript((quem) => localStorage.setItem(`treinos:${quem}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), TREINADOR.id);
  await abrir(page, 1366, 768);
  await foto(page, '1366-recolhida-escuro');
  await seta(page).click();
  await foto(page, '1366-aberta-escuro');
});
