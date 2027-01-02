import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { AgendaPessoal, Compromisso, OcorrenciaDeEvento } from '../src/api/agendaTipos';
import type { AniversarianteDoAluno } from '../src/api/aniversariosTipos';
import type { EuResponse, PainelTreinador } from '../src/api/tipos';
import { layoutPadraoDaFabrica } from '../src/dominio/layoutsPadrao.exemplo';
import { fixarHoje } from './aluno';
import { erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { JANELA_CRIAR } from './criarNaAgenda';
import { PAINEL_COM_DADOS } from './financeiro-falso';

/**
 * Cartão "Agenda" do Início (pedido de 21/12): o calendário do mês com os pontos na cor de cada agenda, "Próximos 30 dias" (até 5
 * itens, por dia) e o resumo de prazos só com contagens. Calendário à esquerda no cartão largo, em cima no estreito e no celular.
 * "Marcar" na faixa (e "Marcar neste dia" ao tocar num dia) abre o editor, tocar no item abre o balão, o funil escolhe Todos/Só os
 * meus e as agendas, e uma fonte que falha não derruba as outras. Relógio em 19/10/2026 (segunda), meio-dia de Brasília. Só dados
 * fictícios.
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
  permissoes?: string[];
  eu?: Partial<EuResponse>;
  /** A grade na ordem de fábrica (sem ela, a Agenda vem primeiro). */
  ordemDeFabrica?: boolean;
  extra?: RespostasApi;
}

async function abrir(page: Page, c: Cenario = {}) {
  if (c.hoje) await page.clock.setFixedTime(new Date(`${c.hoje}T12:00:00-03:00`));
  else await fixarHoje(page);
  // A Agenda primeiro na grade (o resto segue a ordem de fábrica) e o tema escolhido.
  await page.addInitScript(([id, p]) => { if (!localStorage.getItem(`treinos:${id}:preferencias`)) localStorage.setItem(`treinos:${id}:preferencias`, p); },
    [TREINADOR.id, JSON.stringify({ tema: c.tema ?? 'CLARO', painelDoInicio: { ordem: c.ordemDeFabrica ? [] : ['agenda'], escondidos: [], meus: {} } })] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: c.permissoes ?? TODAS, perfil: { id: 'p1', nome: 'Treinador', acessoTotal: false }, ...c.eu })),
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
const cartao = (page: Page) => page.getByTestId('bloco-do-inicio-agenda');
/** A lista de um dia se chama pelo dia por extenso (o "Hoje" visível fica fora do leitor de tela). */
const dia = (page: Page, rotulo: string) => cartao(page).getByRole('list', { name: rotulo, exact: true });
/** O dia no calendário: "domingo, 25 de outubro, 1 item". */
const casa = (page: Page, data: string) => cartao(page).getByRole('button', { name: new RegExp(`^[^:]+, ${data}(,|$)`) });

/** O resumo cheio: 4 cobranças e 1 contrato. As 35 atualizações do painel não entram no resumo da Agenda. */
const COM_RESUMO: Pick<Cenario, 'permissoes' | 'eu' | 'extra'> = {
  permissoes: [...TODAS, 'ATUALIZACAO_LER', 'FINANCEIRO_LER', 'CONTRATO_LER', 'REGISTRO_LER', 'TREINO_LER'],
  eu: { pagamentosHabilitados: true, contratosHabilitados: true, retornoHabilitado: true },
  extra: {
    'GET /painel': { corpo: { ...PAINEL, atualizacoesProximas: 35 } },
    'GET /financeiro/painel': { corpo: { ...PAINEL_COM_DADOS, proximosRecebimentos: { ...PAINEL_COM_DADOS.proximosRecebimentos, em7Dias: { valorCentavos: 40_000, cobrancas: 4 } }, contratosTerminamNoMes: 1 } },
    'GET /financeiro/inadimplentes/por-aluno': { corpo: { itens: [], total: 0, cobrancas: 0, valorTotalCentavos: 0, pagina: 0 } },
    'GET /recordes/semana': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
    'GET /inscricoes/configuracao': { corpo: { aberta: false, codigo: null, link: null, responsavelId: null, texto: null, versao: null } },
  },
};
const SEM_OUTROS = { 'GET /agenda/eventos': { corpo: [] }, 'GET /alunos/aniversariantes': { corpo: [] } } satisfies RespostasApi;
const emDias = (quantos: number) => Array.from({ length: quantos }, (_, i) => compromisso(100 + i, `2026-10-${String(20 + i).padStart(2, '0')}`, '10:00', '11:00', [`Aluno Fictício ${i + 1}`]));

for (const [largura, altura] of [[390, 844], [1920, 1080]] as const) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    const t = tema.toLowerCase();
    test(`calendário com pontos, próximos 30 dias por dia e resumo (${largura}px, ${t})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: altura });
      const { naoTratadas, errosDaPagina, pedidos } = await abrir(page, { tema, ...COM_RESUMO });
      await expect(itemAna(page)).toBeVisible();
      await expect(cartao(page).getByText('Outubro 2026', { exact: true })).toBeVisible();
      for (const nome of ['segunda-feira, 19 de outubro, hoje', 'quarta-feira, 21 de outubro', 'sexta-feira, 23 de outubro', 'domingo, 25 de outubro', 'domingo, 1 de novembro']) {
        await expect(dia(page, nome)).toBeVisible();
      }
      for (const curto of ['Hoje', 'dom. 25/10', 'dom. 01/11']) await expect(cartao(page).getByText(curto, { exact: true })).toBeVisible();
      await expect(cartao(page).getByText('3 alunos', { exact: true })).toBeVisible();
      // O calendário: contagem no nome do dia, hoje marcado, o mês seguinte no fim da grade.
      await expect(casa(page, '19 de outubro')).toHaveAccessibleName('segunda-feira, 19 de outubro, 1 item, hoje');
      await expect(casa(page, '1 de novembro')).toHaveAccessibleName('domingo, 1 de novembro, 1 item');
      // O resumo: contagem e link, sem nomes.
      await expect(cartao(page).getByRole('heading', { name: 'Próximos 30 dias', level: 3 })).toBeVisible();
      await expect(cartao(page).getByRole('link', { name: '4 cobranças vencem nos próximos 7 dias' })).toBeVisible();
      await expect(cartao(page).getByRole('link', { name: /atualiza/ })).toHaveCount(0);
      await expect(cartao(page).getByRole('button', { name: /^Ver agenda completa/ })).toHaveCount(0);
      await expect(cartao(page).getByText('Nenhum compromisso marcado', { exact: true })).toHaveCount(0);
      await expect(cartao(page).getByRole('link', { name: '1 contrato termina este mês' })).toHaveAttribute('href', /\/treinador\/contratos$/);
      // Um botão de criar só; sem "Atualizar".
      await expect(cartao(page).getByRole('button', { name: /^Marcar/ })).toHaveCount(1);
      await expect(cartao(page).getByRole('button', { name: /^Atualizar/ })).toHaveCount(0);
      // Alvo de 44 px nos itens e nas linhas do resumo.
      expect((await itemAna(page).boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      expect((await cartao(page).getByRole('link', { name: /^4 cobranças/ }).boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      // Um pedido por fonte cobre o mês e os 30 dias (18/11); Meus leva o próprio id.
      const c = pedidos.filter((p) => p.caminho === '/agenda/compromissos');
      expect(c.map((p) => [p.busca.get('de'), p.busca.get('ate'), p.busca.get('responsavel')])).toEqual([['2026-10-01', '2026-11-18', TREINADOR.id]]);
      expect(pedidos.filter((p) => p.caminho === '/agenda/eventos').map((p) => [p.busca.get('de'), p.busca.get('ate')])).toEqual([['2026-10-01', '2026-11-18']]);
      expect(pedidos.some((p) => p.caminho === '/alunos/aniversariantes' && p.busca.get('dias') === '30')).toBe(true);
      await cartao(page).scrollIntoViewIfNeeded();
      await capturar(page, `inicio-agenda-${largura}-${t}`);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test(`tocar num dia mostra os itens dele; no vazio, "Marcar neste dia" abre o editor na data (${largura}px, ${t})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: altura });
      const { errosDaPagina } = await abrir(page, { tema });
      await expect(itemAna(page)).toBeVisible();
      await casa(page, '25 de outubro').click();
      await expect(casa(page, '25 de outubro')).toHaveAttribute('aria-pressed', 'true');
      await expect(cartao(page).getByRole('heading', { name: 'dom. 25/10', level: 3 })).toBeVisible();
      await expect(itemAna(page)).toHaveCount(0);
      await expect(cartao(page).getByText('3 alunos', { exact: true })).toBeVisible();
      await capturar(page, `inicio-agenda-dia-${largura}-${t}`);
      await casa(page, '28 de outubro').click();
      await expect(cartao(page).getByText('Nada marcado neste dia', { exact: true })).toBeVisible();
      await cartao(page).getByRole('button', { name: 'Marcar neste dia: quarta-feira, 28 de outubro', exact: true }).click();
      const editor = page.getByRole('dialog', { name: JANELA_CRIAR });
      await expect(editor).toBeVisible();
      await expect(editor.getByRole('button', { name: /^Horário: (Quarta, 28 de outubro|Qua\., 28 de out\.) · / })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(editor).toHaveCount(0);
      // Dia que já passou não oferece marcar; "Ver próximos" volta.
      await casa(page, '6 de outubro').click();
      await expect(cartao(page).getByRole('button', { name: /^Marcar neste dia/ })).toHaveCount(0);
      await cartao(page).getByRole('button', { name: 'Ver próximos', exact: true }).click();
      await expect(itemAna(page)).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test(`tocar no item abre o balão; o aniversário também (${largura}px, ${t})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: altura });
      const { errosDaPagina } = await abrir(page, { tema });
      await itemAna(page).click();
      const balao = page.getByRole('dialog', { name: 'Resumo do compromisso', exact: true });
      await expect(balao.getByText('Ana Fictícia').first()).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(balao).toHaveCount(0);
      const item = page.getByRole('button', { name: /^Abrir aniversário de Bia Fictícia/ });
      await item.click();
      const aniversario = page.getByRole('dialog', { name: 'Aniversário', exact: true });
      await expect(aniversario.getByText('Bia Fictícia').first()).toBeVisible();
      // O tipo e a categoria uma vez só (o chip "Aniversário"), a ficha como botão e sem o link repetindo o nome.
      await expect(aniversario.getByText('Aniversários', { exact: true })).toHaveCount(0);
      await expect(aniversario.getByRole('link')).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(aniversario).toHaveCount(0);
      if (largura >= 1024) await expect(item).toBeFocused();
      await item.click();
      await aniversario.getByRole('button', { name: 'Abrir ficha', exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${idDe(500)}`));
      expect(errosDaPagina).toEqual([]);
    });

    test(`o "Marcar" da faixa abre o editor com Compromisso | Evento (${largura}px, ${t})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: altura });
      const { errosDaPagina } = await abrir(page, { tema });
      await page.getByRole('button', { name: 'Marcar na agenda', exact: true }).click();
      const editor = page.getByRole('dialog', { name: JANELA_CRIAR });
      await expect(editor).toBeVisible();
      await expect(editor.getByRole('radio', { name: 'Compromisso', exact: true })).toBeVisible();
      await expect(editor.getByRole('radio', { name: 'Evento pessoal', exact: true })).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test(`nada marcado: uma linha só, com o calendário (${largura}px, ${t})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: altura });
      const { naoTratadas, errosDaPagina } = await abrir(page, { vazio: true, tema, ...COM_RESUMO });
      await expect(cartao(page).getByText('Nada marcado nos próximos 30 dias', { exact: true })).toBeVisible();
      await expect(cartao(page).getByText(/^Nada/)).toHaveCount(1);
      await expect(cartao(page).getByText('Outubro 2026', { exact: true })).toBeVisible();
      await expect(cartao(page).getByRole('link', { name: /^4 cobranças/ })).toBeVisible();
      await expect(cartao(page).getByRole('button', { name: /^Marcar/ })).toHaveCount(1);
      await cartao(page).scrollIntoViewIfNeeded();
      await capturar(page, `inicio-agenda-vazia-${largura}-${t}`);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('12 itens: mostra 5, e o ícone "Abrir agenda" leva à tela', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await abrir(page, { compromissos: emDias(12), extra: SEM_OUTROS });
  await expect(cartao(page).getByRole('button', { name: /^Abrir compromisso de / })).toHaveCount(5);
  await expect(cartao(page).getByRole('button', { name: /^Ver agenda completa/ })).toHaveCount(0);
  await cartao(page).getByRole('button', { name: 'Abrir agenda', exact: true }).click();
  await expect(page).toHaveURL(/\/treinador\/agenda/);
});

for (const [largura, altura] of [[390, 844], [1366, 768]] as const) {
  test(`só aniversários nos 30 dias: "Nenhum compromisso marcado" vem antes deles (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    const { errosDaPagina } = await abrir(page, { extra: { 'GET /agenda/compromissos': { corpo: [] }, 'GET /agenda/eventos': { corpo: [] } } });
    const frase = cartao(page).getByText('Nenhum compromisso marcado', { exact: true });
    await expect(frase).toBeVisible();
    const aniversario = cartao(page).getByRole('button', { name: /^Abrir aniversário de Bia Fictícia/ });
    expect((await frase.boundingBox())!.y).toBeLessThan((await aniversario.boundingBox())!.y);
    await cartao(page).scrollIntoViewIfNeeded();
    await capturar(page, `inicio-agenda-so-aniversarios-${largura}`);
    expect(errosDaPagina).toEqual([]);
  });
}

test('em 21/12 o compromisso de janeiro aparece nos Próximos, e folhear busca só o mês novo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { pedidos, errosDaPagina } = await abrir(page, {
    hoje: '2026-12-21', extra: SEM_OUTROS,
    compromissos: [compromisso(201, '2027-01-08', '09:00', '10:00', ['Gil Fictício']), compromisso(202, '2027-01-21', '10:00', '11:00', ['Ivo Fictício'])],
  });
  await expect(cartao(page).getByText('sex. 08/01', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Abrir compromisso de Gil Fictício/ })).toBeVisible();
  // O 31º dia fica de fora.
  await expect(page.getByRole('button', { name: /^Abrir compromisso de Ivo Fictício/ })).toHaveCount(0);
  const janelas = () => pedidos.filter((p) => p.caminho === '/agenda/compromissos').map((p) => [p.busca.get('de'), p.busca.get('ate')]);
  expect(janelas()).toEqual([['2026-12-01', '2027-01-20']]);
  await cartao(page).getByRole('button', { name: 'Próximo mês', exact: true }).click();
  await expect(cartao(page).getByText('Janeiro 2027', { exact: true })).toBeVisible();
  await expect(casa(page, '21 de janeiro')).toHaveAccessibleName('quinta-feira, 21 de janeiro, 1 item');
  expect(janelas()).toEqual([['2026-12-01', '2027-01-20'], ['2027-01-01', '2027-01-31']]);
  // A lista não muda ao folhear.
  await expect(page.getByRole('button', { name: /^Abrir compromisso de Gil Fictício/ })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('teclado: a grade é uma parada só e as setas andam pelos dias', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await abrir(page);
  await expect(itemAna(page)).toBeVisible();
  await cartao(page).getByRole('button', { name: 'Próximo mês', exact: true }).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowRight');
  await expect(casa(page, '20 de outubro')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowDown');
  await expect(casa(page, '27 de outubro')).toHaveAttribute('aria-pressed', 'true');
  await expect(cartao(page).getByRole('heading', { name: 'ter. 27/10', level: 3 })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(cartao(page).getByRole('button', { name: 'Ver próximos', exact: true })).toBeFocused();
});

test('resumo: sem o Financeiro não há cobrança nem contrato (nem o pedido), e zero não aparece', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { pedidos } = await abrir(page, { ...COM_RESUMO, permissoes: [...TODAS, 'ATUALIZACAO_LER', 'CONTRATO_LER'] });
  await expect(itemAna(page)).toBeVisible();
  await expect(cartao(page).getByRole('link')).toHaveCount(0);
  expect(pedidos.some((p) => p.caminho.startsWith('/financeiro'))).toBe(false);
});

test('resumo zerado some, sem deixar linha', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await abrir(page, {
    ...COM_RESUMO,
    extra: { ...COM_RESUMO.extra, 'GET /painel': { corpo: PAINEL }, 'GET /financeiro/painel': { corpo: { ...PAINEL_COM_DADOS, proximosRecebimentos: { ...PAINEL_COM_DADOS.proximosRecebimentos, em7Dias: { valorCentavos: 0, cobrancas: 0 } }, contratosTerminamNoMes: 0 } } },
  });
  await expect(itemAna(page)).toBeVisible();
  await expect(cartao(page).getByRole('link')).toHaveCount(0);
});

// Guarda: na ordem de fábrica, o cartão não tem área vazia (> 120 px) embaixo do conteúdo com 0, 1 e 12 itens, nem rolagem lateral.
const VAZIO_MAXIMO = 120;
for (const [largura, altura] of [[390, 844], [1280, 720], [1366, 768], [1920, 1080], [2560, 1080], [3440, 1440]] as const) {
  test(`sem área vazia no cartão com 0, 1 e 12 itens (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    for (const quantos of [0, 1, 12]) {
      await abrir(page, { ...COM_RESUMO, ordemDeFabrica: true, compromissos: emDias(quantos), extra: { ...COM_RESUMO.extra, ...SEM_OUTROS } });
      await expect(quantos ? cartao(page).getByRole('button', { name: /^Abrir compromisso de / }).first() : cartao(page).getByText('Nada marcado nos próximos 30 dias')).toBeVisible();
      await expect(cartao(page).getByRole('link', { name: /^4 cobranças/ })).toBeVisible();
      const medir = () => cartao(page).evaluate((el) => {
        const caixa = el.getBoundingClientRect();
        const alvos = [...el.querySelectorAll<HTMLElement>('a, button, [role="button"], [dir="auto"]')].map((n) => n.getBoundingClientRect()).filter((r) => r.height > 0);
        const vizinhos = [...document.querySelectorAll<HTMLElement>('[data-testid^="bloco-do-inicio-"]')]
          .filter((b) => Math.abs(b.getBoundingClientRect().top - caixa.top) < 4).map((b) => b.dataset.testid!.replace('bloco-do-inicio-', ''));
        return {
          largura: Math.round(caixa.width), altura: Math.round(caixa.height), vazio: Math.round(caixa.bottom - Math.max(...alvos.map((r) => r.bottom))),
          // As duas colunas têm a altura do conteúdo: a diferença é o vazio embaixo da menor. Empilhadas, não há coluna menor.
          colunas: ((c, l) => ({ ladoALado: Math.abs(c.top - l.top) < 2, diferenca: Math.round(Math.abs(c.bottom - l.bottom)) }))(
            el.querySelector('[data-testid="agenda-calendario"]')!.getBoundingClientRect(), el.querySelector('[data-testid="agenda-lista"]')!.getBoundingClientRect()),
          estoura: alvos.filter((r) => r.right > caixa.right + 1 || r.left < caixa.left - 1).length, vizinhos,
          lateral: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      let m = await medir();
      await expect.poll(async () => { const antes = JSON.stringify(m); await page.waitForTimeout(400); m = await medir(); return JSON.stringify(m) === antes; }).toBe(true);
      if (process.env.E2E_CAPTURAS) console.log(`[agenda] ${largura}px ${quantos} itens ${JSON.stringify(m)}`);
      await cartao(page).scrollIntoViewIfNeeded();
      await capturar(page, `inicio-agenda-guarda-${largura}-${quantos}`);
      expect(m.vazio, `${quantos} itens`).toBeLessThanOrEqual(VAZIO_MAXIMO);
      expect(m.colunas.ladoALado, `${quantos} itens`).toBe(largura > 390);
      if (m.colunas.ladoALado) expect(m.colunas.diferenca, `${quantos} itens`).toBeLessThanOrEqual(VAZIO_MAXIMO);
      expect(m.estoura, `${quantos} itens`).toBe(0);
      expect(m.lateral, `${quantos} itens`).toBeLessThanOrEqual(0);
    }
  });
}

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
