import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, type Locator, type Page, test } from '@playwright/test';

import type { AgendaPessoal, Compromisso, OcorrenciaDeEvento, SituacaoCompromisso } from '../src/api/agendaTipos';
import type { AtualizacaoDaLista } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { erroApi, json, PERMISSOES_TREINADOR, type PedidoFalso, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Etapa visual da Agenda (`docs/planos/agenda-visual-22-12.md`): o Dia em duas áreas, a faixa de dia inteiro da Semana com
 * "+N" e a seta que mostra todos, o Mês com quantos itens couberem e as atualizações agrupadas, a intensidade e a lista do dia no Ano, hoje
 * no círculo em todas, o horário de trabalho e a lateral. Com `CAPTURAS_PASTA`, cada passo também grava a PNG.
 * Relógio em segunda, 19/10/2026, 12:00. Só dados fictícios.
 */
const LARGURAS = [[1280, 800], [1366, 768], [1920, 1080], [2560, 1440], [3440, 1440]] as const;
const HOJE = '2026-10-19';
const SEGUNDA = 'segunda-feira, 19 de outubro de 2026';
const PASTA = process.env.CAPTURAS_PASTA;

const NOMES = ['Ana Fictícia', 'Bruno Exemplo', 'Carla Teste', 'Diego Modelo', 'Elisa Amostra', 'Fábio Demonstração', 'Gina Fictícia', 'Hugo Exemplo', 'Iara Teste', 'João Modelo', 'Lia Amostra'];
const id = (prefixo: string, n: number) => `${prefixo}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const instante = (data: string, hora: string) => new Date(`${data}T${hora}:00-03:00`).toISOString();

let vez = 0;
function compromisso(data: string, hora: string, horaFim: string, quem: number, situacao: SituacaoCompromisso = 'AGENDADO'): Compromisso {
  vez += 1;
  return {
    id: id('c', vez), responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome, cancelado: situacao === 'CANCELADO',
    participantes: [{ id: id('a', quem), nome: NOMES[quem], situacao }], serieId: null, tipo: 'OUTRO', ocorrenciaDaSerie: null, totalDaSerie: null,
    inicio: instante(data, hora), fim: instante(data, horaFim), data, hora, horaFim, duracaoMinutos: 60, local: null, observacao: null, versao: 0, lembretesMinutos: [],
  };
}
const COMPROMISSOS: Compromisso[] = [
  compromisso(HOJE, '07:00', '08:00', 0, 'REALIZADO'),
  compromisso(HOJE, '09:00', '10:00', 1),
  compromisso(HOJE, '10:30', '12:00', 2, 'CANCELADO'),
  compromisso(HOJE, '14:00', '15:00', 3),
  // Quinta com um por hora: mais do que cabe na célula do Mês.
  ...Array.from({ length: 13 }, (_, i) => compromisso('2026-10-22', `${String(7 + i).padStart(2, '0')}:00`, `${String(8 + i).padStart(2, '0')}:00`, i % NOMES.length)),
  // Fora do horário de trabalho: a madrugada daquela semana abre sozinha.
  compromisso('2026-10-28', '04:30', '05:30', 4),
];
const AGENDAS: AgendaPessoal[] = [{ id: id('b', 1), nome: 'Pessoal', cor: 'TURQUESA', versao: 0 }];
const EVENTOS: OcorrenciaDeEvento[] = [{
  eventoId: id('e', 1), agendaId: AGENDAS[0].id, dataOriginal: HOJE, data: HOJE, hora: null, horaFim: null, diaInteiro: true, titulo: 'Congresso fictício',
  local: null, descricao: null, recorrente: false, lembretesMinutos: [], inicio: instante(HOJE, '00:00'), fim: instante('2026-10-20', '00:00'),
}];
const atualizacao = (n: number, data: string, extra: Partial<AtualizacaoDaLista> = {}): AtualizacaoDaLista => ({
  id: id('d', n), pastaId: id('f', n), alunoId: id('a', n), nomeAluno: NOMES[n % NOMES.length], dataAtualizacao: data, fase: 'ABERTA', diasParaData: 0,
  diasDeAtraso: 0, atrasoAte: null, ...extra,
});
/** 11 na segunda (hoje), 7 na quarta, uma adiada para amanhã e uma atrasada na sexta passada. */
const ATUALIZACOES: AtualizacaoDaLista[] = [
  ...Array.from({ length: 11 }, (_, i) => atualizacao(i, HOJE)),
  ...Array.from({ length: 7 }, (_, i) => atualizacao(20 + i, '2026-10-21', { diasParaData: 2 })),
  atualizacao(40, '2026-10-15', { atrasoAte: '2026-10-20', diasParaData: 1 }),
  atualizacao(41, '2026-10-16', { fase: 'ATRASADA', diasDeAtraso: 3, diasParaData: -3 }),
];
const entre = (p: PedidoFalso, data: string) => data >= (p.busca.get('de') ?? '') && data <= (p.busca.get('ate') ?? '');

const API: RespostasApi = {
  'GET /inscricoes': { corpo: { itens: [], total: 0 } },
  'GET /painel': { corpo: { atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 13, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 11, alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [] } },
  'GET /alunos': { corpo: { itens: [], total: 0 } },
  'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
  'GET /atualizacoes': { corpo: ATUALIZACOES },
  'GET /agenda/agendas': { corpo: AGENDAS },
  'GET /agenda/compromissos': (p, route) => json(route, COMPROMISSOS.filter((c) => entre(p, c.data))),
  'GET /agenda/eventos': (p, route) => json(route, EVENTOS.filter((e) => entre(p, e.data))),
  'GET /agenda/resumo': (p, route) => {
    const datas = [...new Set([...COMPROMISSOS, ...EVENTOS].map((x) => x.data))].filter((d) => entre(p, d)).sort();
    return json(route, { dias: datas.map((data) => ({ data, compromissos: COMPROMISSOS.filter((c) => c.data === data).length, eventos: EVENTOS.filter((e) => e.data === data).length })) });
  },
};

async function abrir(page: Page, caminho: string, largura: number, altura: number, rotas: RespostasApi = {}) {
  await page.setViewportSize({ width: largura, height: altura });
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'AGENDA_LER', 'AGENDA_ALTERAR', 'ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER'] })), ...API, ...rotas,
  });
  await page.goto(caminho);
  await expect(page.getByRole('radiogroup', { name: 'Visão do calendário' })).toBeVisible();
  return api;
}
const foto = async (page: Page, nome: string) => {
  if (!PASTA) return;
  mkdirSync(PASTA, { recursive: true });
  // A troca de visão esmaece em 120 ms: a foto espera o fim.
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(PASTA, `${nome}.png`) });
};
const caixa = async (l: Locator) => (await caixaParada(l))!;
const semRolagemLateral = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
/** O círculo de hoje: preenchido, com o número 19. */
async function hojeNoCirculo(onde: Locator) {
  const circulo = onde.getByTestId('hoje-no-circulo').first();
  await expect(circulo).toHaveText('19');
  expect(await circulo.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
}
/** O balão inteiro dentro da janela. */
async function dentroDaJanela(page: Page, balao: Locator) {
  await expect(balao).toBeVisible();
  await expect.poll(async () => {
    const c = await caixa(balao);
    const { width, height } = page.viewportSize()!;
    return c.x >= 0 && c.y >= 0 && c.x + c.width <= width && c.y + c.height <= height;
  }).toBe(true);
}

for (const [largura, altura] of LARGURAS) {
  test.describe(`${largura}px`, () => {
    test('Dia: a grade de horas e, à direita, o "Dia inteiro" com a contagem por tipo', async ({ page }) => {
      await abrir(page, '/treinador/agenda?visao=dia', largura, altura);
      const conteudo = page.getByTestId('conteudo-da-agenda');
      const lista = page.getByTestId('dia-inteiro');
      await expect(lista.getByText('1 evento · 11 atualizações')).toBeVisible();
      await expect(lista.getByRole('button', { name: /^Abrir atualização de / })).toHaveCount(11);
      const pista = await caixa(page.getByTestId('pista-dos-blocos').locator('..'));
      const daLista = await caixa(lista);
      expect(daLista.x).toBeGreaterThanOrEqual(pista.x + pista.width);
      // As duas áreas dividem a largura toda: nada vazio à direita.
      const area = await caixa(conteudo);
      expect(area.x + area.width - (daLista.x + daLista.width)).toBeLessThanOrEqual(8);
      expect(daLista.width).toBeGreaterThan(area.width * 0.3);
      await hojeNoCirculo(conteudo);
      // A hora vem antes do nome; o cancelado é riscado, com o selo, e sem perder contraste.
      const bruno = conteudo.getByRole('button', { name: /^Abrir compromisso de Bruno Exemplo/ });
      expect((await caixa(bruno.getByText('09:00 – 10:00'))).y).toBeLessThan((await caixa(bruno.getByText('Bruno Exemplo'))).y);
      const cancelado = conteudo.getByRole('button', { name: /Carla Teste.*cancelado/ });
      await expect(cancelado.getByText('Carla Teste')).toHaveCSS('text-decoration-line', 'line-through');
      await expect(cancelado.getByText('Cancelado')).toBeVisible();
      await semRolagemLateral(page);
      await foto(page, `${largura}-dia`);
    });

    test('Semana: até 4 de dia inteiro e o "+N"; a seta mostra todos', async ({ page }) => {
      await abrir(page, '/treinador/agenda', largura, altura);
      const faixa = page.getByTestId('faixa-de-dia-inteiro');
      const mais = faixa.getByRole('button', { name: `Mais 8 de dia inteiro em ${SEGUNDA}. Ver todos` });
      await expect(mais).toHaveText('+8');
      // Segunda: 3 atualizações e o evento; quarta: 4 das 7.
      await expect(faixa.getByRole('button', { name: /^Abrir atualização/ })).toHaveCount(3 + 4);
      await hojeNoCirculo(page.getByTestId('conteudo-da-agenda'));
      await semRolagemLateral(page);
      await foto(page, `${largura}-semana`);

      await mais.click();
      const doDia = page.getByRole('dialog', { name: 'Segunda-feira, 19 de outubro de 2026' });
      await dentroDaJanela(page, doDia);
      await expect(doDia.getByText('4 compromissos · 1 evento · 11 atualizações')).toBeVisible();
      await foto(page, `${largura}-semana-mais`);
      await page.keyboard.press('Escape');
      await expect(doDia).toBeHidden();
      await expect(mais).toBeFocused();

      await faixa.getByRole('button', { name: 'Mostrar todos (mais 11)' }).click();
      await expect(faixa.getByRole('button', { name: /^Abrir atualização/ })).toHaveCount(11 + 7);
      await expect(page.getByTestId('pista-dos-blocos').first()).toBeVisible();
      await foto(page, `${largura}-semana-expandida`);
      await faixa.getByRole('button', { name: 'Mostrar menos' }).click();
      await expect(mais).toBeVisible();
    });

    test('Mês: as semanas dividem a altura, as atualizações viram um grupo e o "+N" abre a lista do dia', async ({ page }) => {
      await abrir(page, '/treinador/agenda?visao=mes', largura, altura);
      const conteudo = page.getByTestId('conteudo-da-agenda');
      const semanas = page.getByTestId('semana-do-mes');
      // Outubro de 2026 cabe em cinco semanas; a sexta, só de novembro, não aparece.
      await expect(semanas).toHaveCount(5);
      const alturas = await semanas.evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().height)));
      expect(Math.max(...alturas) - Math.min(...alturas)).toBeLessThanOrEqual(1);
      await hojeNoCirculo(conteudo);
      const grupo = conteudo.getByRole('button', { name: `11 atualizações em ${SEGUNDA}. Ver todas` });
      await expect(grupo).toBeVisible();
      // Quinta tem 13: o que se vê e o "+N" somam 13, e o "+N" fica dentro da célula.
      const quinta = conteudo.getByRole('button', { name: /^quinta-feira, 22 de outubro de 2026, 13 itens/ });
      const mais = conteudo.getByRole('button', { name: /^Mais \d+ em quinta-feira, 22 de outubro/ });
      const vistos = await quinta.getByText(/^\d\d:00 /).count();
      expect(vistos + Number((await mais.innerText()).replace('+', ''))).toBe(13);
      if (altura >= 1080) expect(vistos).toBeGreaterThan(3);
      const daSemana = await caixa(semanas.nth(3));
      const doMais = await caixa(mais);
      expect(doMais.y + doMais.height).toBeLessThanOrEqual(daSemana.y + daSemana.height);
      await semRolagemLateral(page);
      await foto(page, `${largura}-mes`);

      await grupo.click();
      const doDia = page.getByTestId('itens-do-dia');
      await dentroDaJanela(page, doDia);
      await expect(doDia.getByRole('button', { name: /^Abrir atualização/ })).toHaveCount(11);
      await expect(doDia.getByRole('button', { name: /^Abrir compromisso/ })).toHaveCount(0);
      await foto(page, `${largura}-mes-grupo`);
      await doDia.getByRole('button', { name: 'Fechar' }).click();
      await expect(grupo).toBeFocused();

      await mais.click();
      await dentroDaJanela(page, doDia);
      await expect(doDia.getByRole('button', { name: /^Abrir compromisso/ })).toHaveCount(13);
      // O item abre o balão dele no mesmo lugar, e o Esc devolve o foco ao "+N".
      await doDia.getByRole('button', { name: /^Abrir compromisso/ }).first().click();
      await dentroDaJanela(page, page.getByTestId('balao-do-item'));
      await expect(doDia).toBeHidden();
      await page.keyboard.press('Escape');
      await expect(mais).toBeFocused();
    });

    test('Ano: a cor pela quantidade, a dica com o resumo e a lista do dia', async ({ page }) => {
      const api = await abrir(page, '/treinador/agenda?visao=ano', largura, altura);
      const conteudo = page.getByTestId('conteudo-da-agenda');
      const dia = (nome: RegExp) => conteudo.getByRole('button', { name: nome });
      const hoje = dia(/^segunda-feira, 19 de outubro de 2026, hoje, 4 compromissos, 1 evento, 11 atualizações\. Ver o dia$/);
      await hoje.scrollIntoViewIfNeeded();
      await hojeNoCirculo(conteudo);
      const fundo = (l: Locator) => l.locator('> div').first().evaluate((e) => getComputedStyle(e).backgroundColor);
      const cheio = await fundo(hoje);
      const fraco = await fundo(dia(/^quarta-feira, 28 de outubro de 2026/));
      const vazio = await fundo(dia(/^domingo, 25 de outubro de 2026/));
      expect(new Set([cheio, fraco, vazio]).size).toBe(3);
      await hoje.hover();
      await expect(page.getByTestId('dica-do-dia')).toHaveText('4 compromissos, 1 evento, 11 atualizações');
      await foto(page, `${largura}-ano`);
      // Abrir o Ano não baixa listas; só o dia tocado pede as dele.
      expect(api.pedidos.filter((p) => /^\/agenda\/(compromissos|eventos)$/.test(p.caminho))).toHaveLength(0);
      await hoje.click();
      const doDia = page.getByTestId('itens-do-dia');
      await dentroDaJanela(page, doDia);
      await expect(doDia.getByRole('button', { name: /^Abrir (compromisso|evento)/ })).toHaveCount(5);
      await expect(page.getByTestId('dica-do-dia')).toBeHidden();
      await foto(page, `${largura}-ano-dia`);
      await doDia.getByRole('button', { name: 'Abrir o dia' }).click();
      await expect(page).toHaveURL(/visao=dia/);
      await page.goBack();
      await conteudo.getByRole('button', { name: 'Abrir outubro de 2026' }).click();
      await expect(page).toHaveURL(/visao=mes/);
      await expect(doDia).toBeHidden();
    });
  });
}

test('horário de trabalho: 6h às 22h, o resto recolhido, aberto sozinho com item ali e configurável nos Filtros', async ({ page }) => {
  await abrir(page, '/treinador/agenda?visao=dia', 1366, 768);
  const antes = page.getByRole('button', { name: 'Mostrar 00:00 – 06:00' });
  await expect(antes).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('05:00', { exact: true })).toHaveCount(0);
  await antes.click();
  await expect(page.getByText('05:00', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Recolher 00:00 – 06:00' }).click();
  await expect(page.getByText('05:00', { exact: true })).toHaveCount(0);

  // A semana com um compromisso às 04:30 mostra a madrugada inteira, e a faixa diz o que há nela.
  await page.getByRole('radio', { name: 'Semana', exact: true }).click();
  await page.getByRole('button', { name: 'Próxima semana' }).click();
  await expect(page.getByRole('button', { name: /Abrir compromisso de Elisa Amostra/ })).toBeInViewport();
  await expect(page.getByRole('button', { name: /^Recolher 00:00 – 06:00 · 1\scompromisso$/ })).toHaveAttribute('aria-expanded', 'true');

  // Das 08:00 às 18:00, pelo painel; não é filtro: nenhuma etiqueta e o endereço igual.
  await page.getByRole('button', { name: 'Hoje', exact: true }).click();
  await page.getByRole('button', { name: /^Filtros/ }).click();
  const painel = page.getByRole('dialog', { name: 'Filtros da agenda' });
  await painel.getByRole('button', { name: /^Início do trabalho/ }).click();
  await page.getByRole('option', { name: '08:00' }).click();
  await painel.getByRole('button', { name: /^Fim do trabalho/ }).click();
  await page.getByRole('option', { name: '18:00' }).click();
  await foto(page, '1366-filtros');
  await painel.getByRole('button', { name: /Aplicar/ }).click();
  await expect(painel).toBeHidden();
  // Segunda às 07:00 há um compromisso: a manhã fica inteira; depois das 18:00, recolhido (quinta vai até as 20:00, então abre também).
  await page.getByRole('radio', { name: 'Dia', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Mostrar 18:00 – 24:00' })).toBeAttached();
  await expect(page.getByRole('button', { name: 'Filtros, nenhum ligado' })).toBeVisible();
});

test('sem agrupar: a preferência no painel mostra cada atualização no Mês e continua depois de recarregar', async ({ page }) => {
  await abrir(page, '/treinador/agenda?visao=mes', 1920, 1080);
  const grupo = page.getByRole('button', { name: /^11 atualizações em/ });
  await expect(grupo).toBeVisible();
  await page.getByRole('button', { name: /^Filtros/ }).click();
  const painel = page.getByRole('dialog', { name: 'Filtros da agenda' });
  await expect(painel.getByRole('switch', { name: 'Agrupar atualizações' })).toBeChecked();
  await painel.getByRole('switch', { name: 'Agrupar atualizações' }).click();
  await painel.getByRole('button', { name: /Aplicar/ }).click();
  await expect(grupo).toBeHidden();
  await page.reload();
  await expect(page.getByRole('button', { name: new RegExp(`^Mais \\d+ em ${SEGUNDA}`) })).toBeVisible();
  await expect(grupo).toBeHidden();
});

test('lateral: um mini calendário só, com o pontinho nos dias que têm item, e "13 atrasadas" num botão', async ({ page }) => {
  await abrir(page, '/treinador/agenda', 2560, 1440);
  const lateral = page.getByTestId('lateral-da-agenda');
  await expect(lateral.getByRole('heading', { name: /de 2026$/ })).toHaveCount(1);
  await expect(lateral.getByRole('button', { name: 'quinta-feira, 22 de outubro de 2026, com itens' })).toBeVisible();
  await expect(lateral.getByRole('button', { name: 'sábado, 24 de outubro de 2026', exact: true })).toBeVisible();
  const atrasadas = lateral.getByRole('link', { name: '13 atrasadas. Ver atrasadas' });
  const c = await caixa(atrasadas);
  expect(c.height).toBeGreaterThanOrEqual(44);
  expect(Math.abs(c.width - (await caixa(lateral.getByRole('button', { name: 'Criar' }))).width)).toBeLessThanOrEqual(1);
  await atrasadas.click();
  await expect(page).toHaveURL(/atualizacoes.*ATRASADAS|ATRASADAS/);
});

test('vazio: o Dia sem item de dia inteiro fica só com a grade, na largura toda, e o dia vazio do Ano diz que não há nada', async ({ page }) => {
  await abrir(page, '/treinador/agenda?visao=dia&data=2026-10-24', 1366, 768);
  await expect(page.getByText('Nenhum compromisso neste dia. Clique num horário para criar.')).toBeVisible();
  await expect(page.getByTestId('dia-inteiro')).toHaveCount(0);
  const area = await caixa(page.getByTestId('conteudo-da-agenda'));
  expect((await caixa(page.getByTestId('pista-dos-blocos').locator('..'))).width).toBeGreaterThan(area.width * 0.85);
  await foto(page, '1366-dia-vazio');
  await page.getByRole('radio', { name: 'Ano', exact: true }).click();
  await page.getByTestId('conteudo-da-agenda').getByRole('button', { name: /^domingo, 25 de outubro de 2026, nada marcado/ }).click();
  await expect(page.getByTestId('itens-do-dia').getByText('Nada marcado neste dia.')).toBeVisible();
});

test('erro da API: no Ano, a falha dos itens do dia aparece na lista dele, com nova tentativa', async ({ page }) => {
  let falha = true;
  await abrir(page, '/treinador/agenda?visao=ano', 1366, 768, {
    'GET /agenda/compromissos': (p, route) => (falha ? json(route, erroApi(500, 'Falha fictícia'), 500) : json(route, COMPROMISSOS.filter((c) => entre(p, c.data)))),
  });
  await page.getByTestId('conteudo-da-agenda').getByRole('button', { name: /^segunda-feira, 19 de outubro de 2026, hoje/ }).click();
  const doDia = page.getByTestId('itens-do-dia');
  await expect(doDia.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  // O que chegou das outras fontes continua na lista.
  await expect(doDia.getByRole('button', { name: /^Abrir atualização/ })).toHaveCount(11);
  await foto(page, '1366-ano-erro');
  falha = false;
  await doDia.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(doDia.getByRole('button', { name: /^Abrir compromisso/ })).toHaveCount(4);
});

test('celular: hoje no círculo, a lista do dia do Ano numa folha e alvos de 44 px', async ({ page }) => {
  await abrir(page, '/treinador/agenda?visao=ano', 390, 844);
  const conteudo = page.getByTestId('conteudo-da-agenda');
  const hoje = conteudo.getByRole('button', { name: /^segunda-feira, 19 de outubro de 2026, hoje/ });
  await hoje.scrollIntoViewIfNeeded();
  const alvo = await caixa(hoje);
  expect(Math.min(alvo.width, alvo.height)).toBeGreaterThanOrEqual(44);
  await foto(page, '390-ano');
  await hoje.click();
  const folha = page.getByRole('dialog', { name: 'Segunda-feira, 19 de outubro de 2026' });
  await expect(folha.getByRole('button', { name: /^Abrir compromisso/ })).toHaveCount(4);
  for (const item of await folha.getByRole('button').or(folha.getByRole('link')).all()) expect((await caixa(item)).height).toBeGreaterThanOrEqual(44);
  await semRolagemLateral(page);
  await foto(page, '390-ano-dia');
  await folha.getByRole('button', { name: /^Abrir compromisso/ }).first().click();
  await expect(page.getByRole('dialog', { name: 'Resumo do compromisso' })).toBeVisible();
  await page.getByRole('dialog', { name: 'Resumo do compromisso' }).getByRole('button', { name: 'Fechar' }).click();

  await page.getByRole('radio', { name: 'Mês', exact: true }).click();
  await hojeNoCirculo(conteudo);
  await foto(page, '390-mes');
  await page.getByRole('radio', { name: 'Dia', exact: true }).click();
  await foto(page, '390-dia');
  await page.getByRole('button', { name: 'Agendas' }).click();
  expect((await caixa(page.getByRole('link', { name: '13 atrasadas. Ver atrasadas' }))).height).toBeGreaterThanOrEqual(44);
  await foto(page, '390-agendas');
});

test('capturas no tema escuro', async ({ page }) => {
  test.skip(!PASTA, 'só com CAPTURAS_PASTA');
  await page.addInitScript((quem) => localStorage.setItem(`treinos:${quem}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), TREINADOR.id);
  for (const visao of ['dia', 'semana', 'mes', 'ano']) {
    await abrir(page, `/treinador/agenda?visao=${visao}`, 1366, 768);
    await foto(page, `1366-${visao}-escuro`);
  }
});
