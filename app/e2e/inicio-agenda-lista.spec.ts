import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { AgendaPessoal, Compromisso, OcorrenciaDeEvento } from '../src/api/agendaTipos';
import type { AniversarianteDoAluno } from '../src/api/aniversariosTipos';
import type { PainelTreinador } from '../src/api/tipos';
import { layoutPadraoDaFabrica } from '../src/dominio/layoutsPadrao.exemplo';
import { fixarHoje } from './aluno';
import { erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Cartão "Agenda" do Início no jeito do widget de agenda do celular (`docs/planos/agenda-lista-e-editor-unificado-30-11.md`, G1,
 * e `docs/planos/agenda-mes-03-12.md`): de hoje ao fim do mês com o mês no cabeçalho (nos 7 últimos dias, também o mês
 * seguinte), o dia à esquerda ("seg." e o número; hoje num círculo na cor de ação), hoje sempre ("Nada agendado"), os outros dias
 * só com algo, compromissos (com o selo "Agendado"), eventos pessoais e aniversários no bloco unificado; a lista rola dentro do
 * cartão; o "+" abre o editor, tocar no item abre o balão; o funil escolhe Todos/Só os meus e as agendas; uma fonte que falha não
 * derruba as outras. Relógio em 19/10/2026 (segunda), meio-dia de Brasília. Só dados fictícios.
 */

const PAINEL: PainelTreinador = {
  atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 24,
  alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [], pastasARenovar: 0, pastasParaRenovar: [], alunosSemPastaComPeriodo: 0,
  alunosSemRegistroTotal: 0, alunosSemAcesso: 0, alunosInativos: 0, sessoesConcluidas7Dias: 0,
};

const idDe = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const instante = (data: string, hora: string) => new Date(`${data}T${hora}:00-03:00`).toISOString();

function compromisso(n: number, data: string, hora: string, horaFim: string, nomes: string[]): Compromisso {
  return {
    id: `c0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, responsavelId: TREINADOR.id, responsavelNome: null,
    inicio: instante(data, hora), fim: instante(data, horaFim), data, hora, horaFim, duracaoMinutos: 60, local: null, observacao: null, cancelado: false,
    participantes: nomes.map((nome, i) => ({ id: idDe(n * 10 + i), nome, situacao: 'AGENDADO' as const })), versao: 0, serieId: null,
    tipo: 'OUTRO', ocorrenciaDaSerie: null, totalDaSerie: null, lembretesMinutos: [],
  };
}

const AGENDAS: AgendaPessoal[] = [{ id: 'b0000000-0000-4000-8000-000000000001', nome: 'Pessoal', cor: 'TURQUESA', versao: 0 }];
const COMPROMISSOS: Compromisso[] = [
  compromisso(1, '2026-10-19', '17:50', '18:50', ['Ana Fictícia']),
  compromisso(2, '2026-10-25', '09:00', '10:00', ['Caio Fictício', 'Dani Fictícia', 'Edu Fictício']),
  // 01/11 já é o mês seguinte: em 19/10 a janela vai até 31/10 e ele fica de fora (a API falsa não filtra; a regra filtra).
  compromisso(3, '2026-11-01', '10:00', '11:00', ['Fê Fictícia']),
];
const EVENTOS: OcorrenciaDeEvento[] = [{
  eventoId: 'e0000000-0000-4000-8000-000000000001', agendaId: AGENDAS[0].id, dataOriginal: '2026-10-21', data: '2026-10-21', hora: null, horaFim: null,
  inicio: instante('2026-10-21', '00:00'), fim: instante('2026-10-22', '00:00'), diaInteiro: true, titulo: 'Congresso fictício', local: null, descricao: null,
  recorrente: false, lembretesMinutos: [],
}];
const ANIVERSARIANTES: AniversarianteDoAluno[] = [{ alunoId: idDe(500), nome: 'Bia Fictícia', dia: 23, mes: 10, diasAte: 4, telefone: null }];

const TODAS = [...PERMISSOES_TREINADOR, 'AGENDA_LER', 'AGENDA_ALTERAR'];

interface Cenario {
  tema?: 'CLARO' | 'ESCURO';
  /** Outro "hoje" (meio-dia de Brasília); sem ele, 19/10/2026. */
  hoje?: string;
  vazio?: boolean;
  /** Troca os compromissos da janela (o caso de muitos itens). */
  compromissos?: Compromisso[];
  extra?: RespostasApi;
}

async function abrir(page: Page, c: Cenario = {}) {
  if (c.hoje) await page.clock.setFixedTime(new Date(`${c.hoje}T12:00:00-03:00`));
  else await fixarHoje(page);
  // A Agenda primeiro na grade (o resto segue a ordem de fábrica) e o tema escolhido.
  await page.addInitScript(([id, p]) => { if (!localStorage.getItem(`treinos:${id}:preferencias`)) localStorage.setItem(`treinos:${id}:preferencias`, p); },
    [TREINADOR.id, JSON.stringify({ tema: c.tema ?? 'CLARO', painelDoInicio: { ordem: ['agenda'], escondidos: [], meus: {} } })] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: TODAS, perfil: { id: 'p1', nome: 'Treinador', acessoTotal: false } })),
    'GET /painel': { corpo: PAINEL },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /inscricoes/contagens': { corpo: { porSituacao: { NOVA: 0, EM_CONTATO: 0, EM_NEGOCIACAO: 0 }, abertas: 0, todas: 0, retornosAtrasados: 0, retornosHoje: 0 } },
    'GET /agenda/agendas': { corpo: c.vazio ? [] : AGENDAS },
    'GET /agenda/compromissos': { corpo: c.vazio ? [] : c.compromissos ?? COMPROMISSOS },
    'GET /agenda/eventos': { corpo: c.vazio ? [] : EVENTOS },
    'GET /alunos/aniversariantes': { corpo: c.vazio ? [] : ANIVERSARIANTES },
    // O "Dar parabéns" do cartão de aniversários.
    'GET /layouts/ativos': { corpo: [layoutPadraoDaFabrica('ANIVERSARIO')] },
    ...c.extra,
  });
  await page.goto('/treinador');
  await expect(page.getByRole('heading', { name: 'Início', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Agenda', level: 2, exact: true })).toBeVisible();
  return api;
}

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  mkdirSync(pasta, { recursive: true });
  await page.screenshot({ path: path.join(pasta, `${nome}.png`) });
}

const itemAna = (page: Page) => page.getByRole('button', { name: /^Abrir compromisso de Ana Fictícia/ });
/** A lista de um dia se chama pelo dia por extenso (o "seg. 19" visível fica fora do leitor de tela). */
const dia = (page: Page, rotulo: string) => page.getByRole('list', { name: rotulo, exact: true });
const hoje = (page: Page) => dia(page, 'segunda-feira, 19 de outubro, hoje');
/** A lista que rola dentro do cartão. */
const regiao = (page: Page) => page.getByRole('region', { name: /^Agenda de hoje a / });

for (const [largura, altura] of [[390, 844], [1920, 1080]] as const) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`lista por mês e dia, hoje no círculo, dias vazios fora (${largura}px, ${tema.toLowerCase()})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: altura });
      const { naoTratadas, errosDaPagina, pedidos } = await abrir(page, { tema });
      await expect(itemAna(page)).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Outubro', level: 3 })).toBeVisible();
      // Fora dos 7 últimos dias: só o mês de hoje; o 01/11 fica para depois.
      await expect(page.getByRole('heading', { name: 'Novembro', level: 3 })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Abrir compromisso de Fê Fictícia/ })).toHaveCount(0);
      await expect(page.getByText(/Próximos 14 dias/)).toHaveCount(0);
      await expect(regiao(page)).toHaveAccessibleName('Agenda de hoje a 31 de outubro');
      // O selo da situação continua no bloco.
      await expect(itemAna(page).getByText('Agendado', { exact: true })).toBeVisible();
      await expect(page.getByText('3 alunos', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Abrir evento Congresso fictício/ })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Abrir aniversário de Bia Fictícia/ })).toBeVisible();
      await expect(dia(page, 'domingo, 25 de outubro')).toBeVisible();
      // Dia sem nada não aparece.
      await expect(dia(page, 'terça-feira, 20 de outubro')).toHaveCount(0);
      // Hoje: o número num círculo preenchido (a cor de ação), os outros dias sem fundo.
      const fundoDoNumero = (rotulo: string, numero: string) => dia(page, rotulo).evaluate((el, n) => {
        const caixa = [...(el.parentElement?.querySelectorAll('div') ?? [])].find((d) => d.textContent === n);
        return caixa ? getComputedStyle(caixa).backgroundColor : null;
      }, numero);
      await expect(hoje(page)).toBeVisible();
      expect(await fundoDoNumero('segunda-feira, 19 de outubro, hoje', '19')).not.toMatch(/^(rgba\(0, 0, 0, 0\)|transparent)$/);
      expect(await fundoDoNumero('domingo, 25 de outubro', '25')).toMatch(/^(rgba\(0, 0, 0, 0\)|transparent)$/);
      // Alvo de 44 px nos itens.
      expect((await itemAna(page).boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      // Meus (o padrão de quem não tem acesso total): os compromissos vão com o próprio id; janela de hoje ao fim do mês.
      const c = pedidos.find((p) => p.caminho === '/agenda/compromissos')!;
      expect([c.busca.get('de'), c.busca.get('ate'), c.busca.get('responsavel')]).toEqual(['2026-10-19', '2026-10-31', TREINADOR.id]);
      const e = pedidos.find((p) => p.caminho === '/agenda/eventos')!;
      expect([e.busca.get('de'), e.busca.get('ate')]).toEqual(['2026-10-19', '2026-10-31']);
      // Os aniversários vêm até o fim da janela (19 a 31/10 = 12 dias; a API aceita 0 a 38).
      expect(pedidos.find((p) => p.caminho === '/alunos/aniversariantes' && p.busca.get('dias') === '12')).toBeTruthy();
      await hoje(page).scrollIntoViewIfNeeded();
      await capturar(page, `inicio-agenda-${largura}-${tema.toLowerCase()}`);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }

  for (const tema of ['CLARO', 'ESCURO'] as const) {
  const t = tema.toLowerCase();
  test(`tocar no item abre o balão; o aniversário também (${largura}px, ${t})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    const { errosDaPagina } = await abrir(page, { tema });
    await itemAna(page).click();
    const balao = page.getByRole('dialog', { name: 'Resumo do compromisso', exact: true });
    await expect(balao.getByText('Ana Fictícia').first()).toBeVisible();
    await capturar(page, `inicio-agenda-balao-${largura}-${t}`);
    await page.keyboard.press('Escape');
    await expect(balao).toHaveCount(0);
    await page.getByRole('button', { name: /^Abrir aniversário de Bia Fictícia/ }).click();
    const aniversario = page.getByRole('dialog', { name: 'Aniversário', exact: true });
    await expect(aniversario.getByText('Bia Fictícia').first()).toBeVisible();
    // O tipo e a categoria uma vez só (o chip "Aniversário"), a ficha como botão e sem o link repetindo o nome.
    await expect(aniversario.getByText('Aniversários', { exact: true })).toHaveCount(0);
    await expect(aniversario.getByRole('button', { name: 'Abrir ficha', exact: true })).toBeVisible();
    await expect(aniversario.getByRole('link')).toHaveCount(0);
    await capturar(page, `inicio-agenda-aniversario-${largura}-${t}`);
    expect(errosDaPagina).toEqual([]);
  });

  test(`aniversário: "Abrir ficha" leva à ficha do aluno; Esc fecha e devolve o foco ao item (${largura}px, ${t})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    await abrir(page, { tema });
    const item = page.getByRole('button', { name: /^Abrir aniversário de Bia Fictícia/ });
    await item.click();
    const aniversario = page.getByRole('dialog', { name: 'Aniversário', exact: true });
    await page.keyboard.press('Escape');
    await expect(aniversario).toHaveCount(0);
    if (largura >= 1024) await expect(item).toBeFocused();
    await item.click();
    await aniversario.getByRole('button', { name: 'Abrir ficha', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${idDe(500)}`));
  });

  test(`o "+" da faixa abre o editor com Compromisso | Evento (${largura}px, ${t})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    const { errosDaPagina } = await abrir(page, { tema });
    await page.getByRole('button', { name: 'Marcar na agenda', exact: true }).click();
    const editor = page.getByRole('dialog', { name: 'Criar' });
    await expect(editor).toBeVisible();
    await expect(editor.getByText('Compromisso com aluno').first()).toBeVisible();
    await expect(editor.getByText('Evento pessoal').first()).toBeVisible();
    await capturar(page, `inicio-agenda-editor-${largura}-${t}`);
    expect(errosDaPagina).toEqual([]);
  });

  test(`nada até o fim do mês: hoje com "Nada agendado", a frase e o "+" (${largura}px, ${t})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    const { naoTratadas, errosDaPagina } = await abrir(page, { vazio: true, tema });
    await expect(page.getByRole('heading', { name: 'Outubro', level: 3 })).toBeVisible();
    await expect(page.getByText('Nada agendado', { exact: true })).toBeVisible();
    await expect(page.getByLabel('segunda-feira, 19 de outubro, hoje: Nada agendado', { exact: true })).toHaveCount(1);
    await expect(page.getByText('Nada mais até 31 de outubro', { exact: true })).toBeVisible();
    // O da faixa e o do vazio.
    await expect(page.getByRole('button', { name: 'Marcar na agenda', exact: true })).toHaveCount(2);
    await capturar(page, `inicio-agenda-vazia-${largura}-${t}`);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`muitos itens: todos na lista, que rola dentro do cartão (roda, teclado e Tab) (${largura}px, ${t})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    const muitos = Array.from({ length: 12 }, (_, i) => compromisso(100 + i, `2026-10-${String(20 + i).padStart(2, '0')}`, '10:00', '11:00', [`Aluno Fictício ${i + 1}`]));
    const { naoTratadas, errosDaPagina } = await abrir(page, { tema, compromissos: muitos, extra: { 'GET /agenda/eventos': { corpo: [] }, 'GET /alunos/aniversariantes': { corpo: [] } } });
    // Sem o corte em 8 nem o "+N": os 12 estão na lista.
    await expect(page.getByRole('button', { name: /^Abrir compromisso de / })).toHaveCount(12);
    const lista = regiao(page);
    await expect(lista).toBeVisible();
    const medidas = () => lista.evaluate((el) => ({ topo: el.scrollTop, altura: el.clientHeight, conteudo: el.scrollHeight }));
    const antes = await medidas();
    expect(antes.conteudo).toBeGreaterThan(antes.altura);
    expect(antes.altura).toBeLessThanOrEqual(440);
    // "Ver agenda completa" fica fora da rolagem e diz o total da janela.
    const verTudo = page.getByRole('button', { name: 'Ver agenda completa: 12 itens até 31 de outubro', exact: true });
    await expect(lista.getByRole('button', { name: /^Ver agenda completa/ })).toHaveCount(0);
    // Roda do mouse: a lista rola e a página não sai do lugar.
    await lista.scrollIntoViewIfNeeded();
    const paginaAntes = await page.evaluate(() => window.scrollY);
    const caixa = (await lista.boundingBox())!;
    await page.mouse.move(caixa.x + caixa.width / 2, caixa.y + Math.min(caixa.height / 2, 100));
    await page.mouse.wheel(0, 300);
    await expect.poll(async () => (await medidas()).topo).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(paginaAntes);
    // Teclado: a região entra no foco e rola com as setas e o Page Down.
    await lista.evaluate((el) => { el.scrollTop = 0; });
    await lista.focus();
    await expect(lista).toBeFocused();
    await page.keyboard.press('PageDown');
    await expect.poll(async () => (await medidas()).topo).toBeGreaterThan(0);
    // Tab até o último item: ele fica à vista dentro da lista.
    const ultimo = page.getByRole('button', { name: /^Abrir compromisso de Aluno Fictício 12,/ });
    for (let i = 0; i < 20 && !(await ultimo.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(ultimo).toBeFocused();
    const [c, l] = [(await ultimo.boundingBox())!, (await lista.boundingBox())!];
    expect(c.y).toBeGreaterThanOrEqual(l.y - 1);
    expect(c.y + c.height).toBeLessThanOrEqual(l.y + l.height + 1);
    await verTudo.scrollIntoViewIfNeeded();
    await expect(verTudo).toBeVisible();
    await capturar(page, `inicio-agenda-rolagem-${largura}-${t}`);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
  }
}

test('nos 7 últimos dias a lista segue no mês seguinte, com o cabeçalho dele', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // 26/10 (segunda) está nos 7 últimos dias de outubro (25 a 31): a janela vai até 30/11.
  const itens = [
    compromisso(201, '2026-10-28', '09:00', '10:00', ['Gil Fictício']),
    compromisso(202, '2026-11-01', '10:00', '11:00', ['Fê Fictícia']),
    compromisso(203, '2026-11-30', '10:00', '11:00', ['Hugo Fictício']),
    compromisso(204, '2026-12-01', '10:00', '11:00', ['Ivo Fictício']),
  ];
  const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, {
    hoje: '2026-10-26', compromissos: itens, extra: { 'GET /agenda/eventos': { corpo: [] }, 'GET /alunos/aniversariantes': { corpo: [] } },
  });
  await expect(page.getByRole('heading', { name: 'Outubro', level: 3 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Novembro', level: 3 })).toBeVisible();
  // Hoje sem nada continua no topo; o 01/12 passa da janela.
  await expect(page.getByLabel('segunda-feira, 26 de outubro, hoje: Nada agendado', { exact: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^Abrir compromisso de Fê Fictícia/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Abrir compromisso de Hugo Fictício/ })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^Abrir compromisso de Ivo Fictício/ })).toHaveCount(0);
  await expect(regiao(page)).toHaveAccessibleName('Agenda de hoje a 30 de novembro');
  const c = pedidos.find((p) => p.caminho === '/agenda/compromissos')!;
  expect([c.busca.get('de'), c.busca.get('ate')]).toEqual(['2026-10-26', '2026-11-30']);
  // O detalhe abre ao tocar também no mês seguinte.
  await page.getByRole('button', { name: /^Abrir compromisso de Fê Fictícia/ }).click();
  await expect(page.getByRole('dialog', { name: 'Resumo do compromisso', exact: true }).getByText('Fê Fictícia').first()).toBeVisible();
  await capturar(page, 'inicio-agenda-virada-390');
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('o funil escolhe as agendas (a mesma preferência da tela Agenda) e Todos/Só os meus', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { pedidos } = await abrir(page);
  await expect(itemAna(page)).toBeVisible();
  await page.getByRole('button', { name: /^Filtrar a agenda: só os meus compromissos/ }).click();
  const filtro = page.getByRole('dialog', { name: 'Filtrar a agenda' });
  await filtro.getByRole('checkbox', { name: /^Aniversários/ }).click();
  await expect(page.getByRole('button', { name: /^Abrir aniversário de Bia Fictícia/ })).toHaveCount(0);
  const gravada = await page.evaluate((id) => JSON.parse(localStorage.getItem(`treinos:${id}:preferencias`) ?? '{}'), TREINADOR.id);
  expect(gravada.agendasOcultas).toEqual(['aniversarios']);
  await filtro.getByRole('radio', { name: 'Toda a equipe' }).or(filtro.getByRole('button', { name: 'Toda a equipe' })).first().click();
  await expect.poll(() => pedidos.some((p) => p.caminho === '/agenda/compromissos' && !p.busca.has('responsavel'))).toBe(true);
  await filtro.getByRole('button', { name: 'Fechar' }).click();
  await expect(page.getByRole('button', { name: /^Filtrar a agenda: compromissos de todos, 1 agenda escondida/ })).toBeVisible();
});

test('uma fonte que falha não derruba as outras: aviso discreto e "Tentar de novo"', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  let falhar = true;
  await abrir(page, {
    extra: {
      'GET /agenda/eventos': (_p, route) => route.fulfill(falhar
        ? { status: 500, contentType: 'application/json', body: JSON.stringify(erroApi(500, 'Falha.').corpo) }
        : { contentType: 'application/json', body: JSON.stringify(EVENTOS) }),
    },
  });
  await expect(itemAna(page)).toBeVisible();
  await expect(page.getByText('Não carregaram os eventos pessoais.', { exact: true })).toBeVisible();
  await capturar(page, 'inicio-agenda-parcial-390');
  falhar = false;
  await page.getByRole('button', { name: 'Tentar de novo', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Abrir evento Congresso fictício/ })).toBeVisible();
  await expect(page.getByText('Não carregaram os eventos pessoais.', { exact: true })).toHaveCount(0);
});
