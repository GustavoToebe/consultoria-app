import { expect, test, type Locator, type Page } from '@playwright/test';

import type {
  AgendaPessoal, AgendaPessoalRequest, Compromisso, CorDaAgenda, CruzamentoDeEvento, CruzamentoRequest, EventoDetalhe, EventoRequest,
  OcorrenciaDeEvento, RepeticaoDeEvento,
} from '../src/api/agendaTipos';
import type { AlunoResumo, AtualizacaoDaLista } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso, type RespostasApi } from './api-falsa';
import { fixarHoje } from './aluno';
import { caixaParada } from './layoutEstavel';

/**
 * Agenda em calendário (passo 14 de `docs/planos/agenda-calendario.md`): as visões no endereço
 * (`?visao=&data=`), setas, "Hoje", atalhos D/S/M/A e o voltar do navegador; a grade de horários, o mini calendário e o
 * painel "Minhas agendas" no PC; a lista por dia, o Mês compacto e o Ano no celular; esconder uma agenda (preferência do
 * aparelho, sobrevive ao recarregar); o evento pessoal (a "Pessoal" nasce no primeiro evento, repetição, privacidade,
 * escopo da série, 409); o filtro de responsável; as permissões; e o Ano, que só lê o resumo e as atualizações.
 * O relógio fica em segunda-feira, 19/10/2026, 12:00 de Brasília (semana de 19 a 25/10). Só dados fictícios.
 */

const HOJE = '2026-10-19';

const ANA: AlunoResumo = {
  id: 'a0000000-0000-4000-8000-000000000001', nome: 'Ana Fictícia', ativo: true, temAcesso: true, planoAtivo: null, ultimoRegistro: null, atualizacao: null,
};
const OUTRO_MEMBRO = { id: 'u0000000-0000-4000-8000-000000000003', nome: 'Bruno Equipe' };

const ATUALIZACAO: AtualizacaoDaLista = {
  id: null as unknown as string, pastaId: 'c0000000-0000-4000-8000-000000000001', alunoId: 'a0000000-0000-4000-8000-000000000002',
  nomeAluno: 'Bruno Exemplo', dataAtualizacao: HOJE, fase: 'ABERTA', diasParaData: 0, diasDeAtraso: 0, atrasoAte: null,
};

const PAINEL = { atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 1, alunosAtivos: 1, alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [] };

/** Cores da paleta clara (a marca de teste nasce no tema claro): o marcador da grade é a borda esquerda do bloco. */
const RGB_AZUL = 'rgb(27, 111, 214)';
const RGB_INDIGO = 'rgb(75, 63, 191)';

// agenda: criar unificado (23/11): o aviso encurtou.
const PRIVACIDADE = 'Só você vê. Evite nome de aluno e dado de saúde: isto não faz parte do cadastro do aluno.';

/** Brasília = UTC−3 (sem horário de verão em 2026). */
const instante = (data: string, hora: string) => new Date(`${data}T${hora}:00-03:00`);
const horaDe = (d: Date) => new Date(d.getTime() - 3 * 3600_000).toISOString().slice(11, 16);
const somarDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** 1 = segunda ... 7 = domingo. */
const diaDaSemana = (iso: string) => ((new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;

function compromisso(id: string, alunos: AlunoResumo[], data: string, hora: string): Compromisso {
  const inicio = instante(data, hora);
  const fim = new Date(inicio.getTime() + 60 * 60_000);
  return {
    id, responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome,
    participantes: alunos.map((a) => ({ id: a.id, nome: a.nome, situacao: 'AGENDADO' })), cancelado: false,
    serieId: null, tipo: 'OUTRO', ocorrenciaDaSerie: null, totalDaSerie: null,
    inicio: inicio.toISOString(), fim: fim.toISOString(), data, hora, horaFim: horaDe(fim), duracaoMinutos: 60, local: 'Sala 2',
    observacao: null, versao: 0, lembretesMinutos: [30],
  };
}

const agenda = (id: string, nome: string, cor: CorDaAgenda): AgendaPessoal => ({ id, nome, cor, versao: 0 });

const SEM_CRUZAMENTO: CruzamentoDeEvento = { quantidade: 0, datas: [], incompleto: false };

/** Um evento da API falsa: a regra e as datas já expandidas (quem expande de verdade é a API). */
interface EventoFalso {
  id: string;
  agendaId: string;
  titulo: string;
  hora: string;
  datas: string[];
  repeticao: RepeticaoDeEvento | null;
  versao: number;
}

function ocorrenciaDe(e: EventoFalso, data: string): OcorrenciaDeEvento {
  const inicio = instante(data, e.hora);
  const fim = new Date(inicio.getTime() + 60 * 60_000);
  return {
    eventoId: e.id, agendaId: e.agendaId, dataOriginal: data, data, hora: e.hora, horaFim: horaDe(fim), inicio: inicio.toISOString(),
    fim: fim.toISOString(), diaInteiro: false, titulo: e.titulo, local: null, descricao: null, recorrente: !!e.repeticao, lembretesMinutos: [],
  };
}

function detalheDe(e: EventoFalso, ocorrencia?: string | null): EventoDetalhe {
  const data = ocorrencia && e.datas.includes(ocorrencia) ? ocorrencia : e.datas[0];
  return {
    id: e.id, agendaId: e.agendaId, titulo: e.titulo, local: null, descricao: null, data: e.datas[0], diaInteiro: false, hora: e.hora,
    duracaoMinutos: 60, repeticao: e.repeticao, versao: e.versao, ocorrencia: data ? ocorrenciaDe(e, data) : null, lembretesMinutos: [],
  };
}

/** As datas de uma regra simples a partir de `data`, em 5 semanas (o bastante para os períodos testados). */
function expandir(data: string, r: RepeticaoDeEvento | null): string[] {
  if (!r || r.tipo === 'NENHUMA') return [data];
  return Array.from({ length: 35 }, (_, i) => somarDias(data, i)).filter((d) => {
    if (r.tipo === 'DIAS_UTEIS') return diaDaSemana(d) <= 5;
    if (r.tipo === 'DIARIA') return true;
    return d === data;
  });
}

interface Estado {
  agendas: AgendaPessoal[];
  eventos: EventoFalso[];
  compromissos: Compromisso[];
}

/**
 * Treinador na Agenda com a API falsa de agendas, eventos, compromissos, resumo do Ano e atualizações. O `estado` muda
 * com os POST/PUT/DELETE, como no servidor. `extra` troca qualquer rota.
 */
async function abrirAgenda(page: Page, estado: Estado, opcoes: { permissoes?: string[]; extra?: RespostasApi } = {}) {
  await fixarHoje(page);
  const eventosNoPeriodo = (p: PedidoFalso) => {
    const de = p.busca.get('de') ?? '';
    const ate = p.busca.get('ate') ?? '';
    const filtro = p.busca.getAll('agendas');
    return estado.eventos.filter((e) => !filtro.length || filtro.includes(e.agendaId))
      .flatMap((e) => e.datas.filter((d) => d >= de && d <= ate).map((d) => ocorrenciaDe(e, d)));
  };
  const achar = (p: PedidoFalso) => estado.eventos.find((e) => e.id === p.caminho.split('/')[3]);
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: [...PERMISSOES_TREINADOR, ...(opcoes.permissoes ?? ['AGENDA_LER', 'AGENDA_ALTERAR', 'ATUALIZACAO_LER'])],
    })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: PAINEL },
    'GET /alunos': { corpo: { itens: [ANA], total: 1 } },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }, OUTRO_MEMBRO] },
    'GET /atualizacoes': { corpo: [ATUALIZACAO] },
    'GET /agenda/compromissos': (p, route) => json(route, estado.compromissos.filter((c) => c.data >= (p.busca.get('de') ?? '') && c.data <= (p.busca.get('ate') ?? ''))),
    'GET /agenda/compromissos/alunos-ocupados': { corpo: [] },
    'GET /agenda/agendas': (_p, route) => json(route, estado.agendas),
    'POST /agenda/agendas': (p, route) => {
      const corpo = p.corpo as AgendaPessoalRequest;
      const nova = agenda(`g-${estado.agendas.length + 1}`, corpo.nome, corpo.cor);
      estado.agendas.push(nova);
      return json(route, nova);
    },
    'PUT /agenda/agendas/{id}': (p, route) => {
      const atual = estado.agendas.find((a) => a.id === p.caminho.split('/')[3])!;
      const { nome, cor } = p.corpo as AgendaPessoalRequest;
      Object.assign(atual, { nome, cor, versao: atual.versao + 1 });
      return json(route, atual);
    },
    'GET /agenda/eventos': (p, route) => json(route, eventosNoPeriodo(p)),
    'GET /agenda/eventos/{id}': (p, route) => {
      const e = achar(p);
      return e ? json(route, detalheDe(e, p.busca.get('ocorrencia'))) : json(route, erroApi(404, 'Não encontrado.', 'NAO_ENCONTRADO').corpo, 404);
    },
    'POST /agenda/eventos': (p, route) => {
      const corpo = p.corpo as EventoRequest;
      const novo: EventoFalso = {
        id: `ev-${estado.eventos.length + 1}`, agendaId: corpo.agendaId, titulo: corpo.titulo, hora: corpo.hora ?? '00:00',
        datas: expandir(corpo.data, corpo.repeticao), repeticao: corpo.repeticao, versao: 0,
      };
      estado.eventos.push(novo);
      return json(route, detalheDe(novo));
    },
    'PUT /agenda/eventos/{id}': (p, route) => {
      const e = achar(p);
      if (!e) return json(route, erroApi(404, 'Não encontrado.', 'NAO_ENCONTRADO').corpo, 404);
      e.titulo = (p.corpo as EventoRequest).titulo;
      e.versao += 1;
      return json(route, detalheDe(e, p.busca.get('ocorrencia')));
    },
    'DELETE /agenda/eventos/{id}': (p, route) => {
      const e = achar(p);
      const escopo = p.busca.get('escopo') ?? 'ESTA';
      const ocorrencia = p.busca.get('ocorrencia');
      if (e && escopo === 'TODAS') estado.eventos.splice(estado.eventos.indexOf(e), 1);
      else if (e && escopo === 'SEGUINTES') e.datas = e.datas.filter((d) => !ocorrencia || d < ocorrencia);
      else if (e && e.repeticao) e.datas = e.datas.filter((d) => d !== ocorrencia);
      else if (e) estado.eventos.splice(estado.eventos.indexOf(e), 1);
      return route.fulfill({ status: 204 });
    },
    // Resumo do Ano: só contagens por dia, dos compromissos e dos eventos das agendas pedidas.
    'GET /agenda/resumo': (p, route) => {
      const de = p.busca.get('de') ?? '';
      const ate = p.busca.get('ate') ?? '';
      const dias = new Map<string, { data: string; compromissos: number; eventos: number }>();
      const dia = (d: string) => dias.get(d) ?? dias.set(d, { data: d, compromissos: 0, eventos: 0 }).get(d)!;
      for (const c of estado.compromissos) if (c.data >= de && c.data <= ate) dia(c.data).compromissos += 1;
      for (const o of eventosNoPeriodo(p)) dia(o.data).eventos += 1;
      return json(route, { dias: [...dias.values()].sort((a, b) => a.data.localeCompare(b.data)) });
    },
    // Aviso de cruzamento do formulário do evento: sem cruzamento, a não ser que o teste troque.
    'POST /agenda/eventos/cruzamentos': { corpo: SEM_CRUZAMENTO },
    ...opcoes.extra,
  });
}

/** O rótulo do "dias úteis" na lista da repetição (como no Google). */
const DIAS_UTEIS = 'Dias úteis';

/** Uma opção de `Escolha` (grupo com o rótulo dado). */
const opcao = (onde: Locator | Page, grupo: string, rotulo: string) =>
  onde.getByRole('radiogroup', { name: grupo }).getByRole('radio', { name: rotulo, exact: true });
// agenda: criar unificado (23/11): a visão é um segmento (Dia | Semana | Mês | Ano) na barra única, não mais o menu "Semana ▾".
/** A visão marcada no segmento da barra (só acha a opção se ela é a escolhida). */
const botaoDaVisao = (page: Page, rotulo: string) =>
  page.getByRole('radiogroup', { name: 'Visão do calendário' }).getByRole('radio', { name: rotulo, exact: true, checked: true });
/** Troca a visão pelo segmento da barra. */
async function escolherVisao(page: Page, rotulo: string) {
  await page.getByRole('radiogroup', { name: 'Visão do calendário' }).getByRole('radio', { name: rotulo, exact: true }).click();
  await expect(botaoDaVisao(page, rotulo)).toBeVisible();
}
/** Abre a janela de criação pelo "Criar" (menu com os dois tipos); devolve a folha "Criar". */
async function abrirCriar(page: Page, tipo: 'Compromisso com aluno' | 'Evento pessoal'): Promise<Locator> {
  await page.getByRole('button', { name: 'Criar', exact: true }).click();
  await page.getByRole('menu', { name: 'Criar' }).getByRole('menuitem', { name: new RegExp(`^${tipo}\\.`) }).click();
  const folha = page.getByRole('dialog', { name: 'Criar', exact: true });
  await expect(folha).toBeVisible();
  await expect(folha.getByRole('radio', { name: tipo, exact: true, checked: true })).toBeVisible();
  return folha;
}

/**
 * Escolhe numa lista suspensa (`EscolhaEmFolha`): o botão "Rótulo: valor. Escolher." abre uma folha com rádios, que fecha
 * ao escolher. O título da folha é o rótulo, a não ser que se diga outro.
 */
async function escolherNaLista(page: Page, onde: Locator, rotulo: string, opcaoEscolhida: string, titulo = rotulo) {
  await onde.getByRole('button', { name: new RegExp(`^${rotulo}: .*\. Escolher\.$`) }).click();
  const lista = page.getByRole('dialog', { name: titulo, exact: true });
  await lista.getByRole('radio', { name: opcaoEscolhida, exact: true }).click();
  await expect(lista).toBeHidden();
}
/** O início do editor unificado é digitável; a lista de 15 em 15 min é o apoio (o relógio ao lado do campo). */
async function escolherInicio(page: Page, folha: Locator, hora: string) {
  await folha.getByRole('button', { name: 'Escolher início na lista', exact: true }).click();
  const lista = page.getByRole('dialog', { name: 'Início (Brasília)', exact: true });
  await lista.getByRole('radio', { name: hora, exact: true }).click();
  await expect(lista).toBeHidden();
  await expect(folha.getByRole('textbox', { name: 'Início', exact: true })).toHaveValue(hora);
}
/** A repetição: "Não se repete", "Todo dia", "Toda semana", "Todo mês" na lista; dias úteis e anual em "Personalizar…". */
async function escolherRepeticao(page: Page, folha: Locator, rotulo: string) {
  if (rotulo !== DIAS_UTEIS) { await escolherNaLista(page, folha, 'Repetição', rotulo); return; }
  await escolherNaLista(page, folha, 'Repetição', 'Personalizar…');
  await folha.getByRole('radiogroup', { name: 'Repete' }).getByRole('radio', { name: DIAS_UTEIS, exact: true }).click();
}

const doCaminho = (pedidos: PedidoFalso[], metodo: string, caminho: string) => pedidos.filter((p) => p.metodo === metodo && p.caminho === caminho);
const ultimo = (pedidos: PedidoFalso[], caminho: string) => doCaminho(pedidos, 'GET', caminho).at(-1);
/** As janelas "de a ate" já pedidas numa lista da agenda. */
const janelas = (pedidos: PedidoFalso[], caminho = '/agenda/compromissos') => pedidos.filter((p) => p.metodo === 'GET' && p.caminho === caminho)
  .map((p) => `${p.busca.get('de')} a ${p.busca.get('ate')}`);
/** O endereço da agenda sem a origem: `/treinador/agenda?visao=mes&data=2026-10-26`. */
const endereco = (page: Page) => { const u = new URL(page.url()); return `${u.pathname}${u.search}`; };

const botaoDeFiltros = (page: Page) => page.getByRole('button', { name: /^Filtros, / });
/** Abre o painel "Filtros da agenda" pelo botão acima da grade. */
async function abrirFiltros(page: Page): Promise<Locator> {
  await botaoDeFiltros(page).click();
  const painel = page.getByRole('dialog', { name: 'Filtros da agenda', exact: true });
  await expect(painel).toBeVisible();
  return painel;
}
/** Marca opções na lista de várias (o diálogo dela, acima do painel); Esc fecha só a lista. */
/** Regra única dos filtros (28/11): as situações são chips de várias escolhas no próprio painel. */
async function marcarNaLista(_page: Page, painel: Locator, rotulo: string, _valorAtual: string, opcoes: string[]) {
  const grupo = painel.getByRole('group', { name: rotulo, exact: true });
  for (const o of opcoes) await grupo.getByRole('button', { name: o, exact: true }).click();
  await expect(painel).toBeVisible();
}

const semRolagemHorizontal = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

for (const [largura, altura] of [[390, 844], [1280, 900]] as const) {
  test.describe(`${largura} px`, () => {
    test.use({ viewport: { width: largura, height: altura } });
    const celular = largura < 768;

    /** Onde fica o painel de agendas: a coluna da esquerda no PC, a folha "Agendas" no celular (os filtros moram no painel lateral). */
    async function painel(page: Page): Promise<Locator> {
      if (!celular) return page.locator('body');
      const folha = page.getByRole('dialog', { name: 'Agendas', exact: true });
      if (!(await folha.isVisible())) await page.getByRole('button', { name: 'Agendas', exact: true }).click();
      await expect(folha).toBeVisible();
      return folha;
    }
    async function fecharPainel(page: Page) {
      if (!celular) return;
      const folha = page.getByRole('dialog', { name: 'Agendas', exact: true });
      if (await folha.isVisible()) await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(folha).toBeHidden();
      // Fechar a folha volta o histórico (`history.go(-1)`); um `goto` antes de a volta chegar é abortado.
      await expect.poll(() => page.evaluate(() => (history.state as { folhaNivel?: number } | null)?.folhaNivel ?? 0)).toBe(0);
    }

    /** A Semana: o padrão do PC (fora do endereço); no celular o padrão é a Lista (22/12). */
    const naSemana = (resto = '') => {
      const busca = [celular ? 'visao=semana' : '', resto].filter(Boolean).join('&');
      return `/treinador/agenda${busca ? `?${busca}` : ''}`;
    };

    test('visões pela barra, setas e Hoje no endereço; o voltar desfaz a troca de visão', async ({ page }) => {
      const estado: Estado = { agendas: [], eventos: [], compromissos: [compromisso('k1', [ANA], HOJE, '09:00')] };
      const { naoTratadas, errosDaPagina, pedidos } = await abrirAgenda(page, estado);
      await page.goto(naSemana());

      // Um h1 só; a Semana de hoje (o padrão). O "Hoje" fica sempre habilitado (a barra não muda de altura com um motivo).
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agenda');
      // agenda: retoques (23/11): o título da semana é curto ("19–25 out. 2026"), para caber numa linha.
      await expect(page.getByRole('heading', { name: '19–25 out. 2026', exact: true })).toBeVisible();
      await expect(botaoDaVisao(page, 'Semana')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Hoje', exact: true })).toBeEnabled();
      await expect(page.getByText('Hoje já está na tela.')).toHaveCount(0);
      // "Hoje" já no período de hoje não mexe no endereço.
      await page.getByRole('button', { name: 'Hoje', exact: true }).click();
      await expect.poll(() => endereco(page)).toBe(naSemana());
      await expect(page.getByRole('button', { name: 'Abrir compromisso de Ana Fictícia, das 9h às 10h', exact: true })).toBeVisible();
      // Um período serve às quatro visões (21/12): a Semana já pede as semanas do mês inteiro.
      expect(janelas(pedidos)).toContain('2026-09-28 a 2026-11-08');

      // Seta: troca a data sem empilhar.
      await page.getByRole('button', { name: 'Próxima semana', exact: true }).click();
      await expect.poll(() => endereco(page)).toBe(naSemana('data=2026-10-26'));
      await expect(page.getByRole('heading', { name: '26 out.–1 nov. 2026', exact: true })).toBeVisible();

      // Mês pela barra (empilha) e o voltar do navegador volta à Semana na mesma data.
      await escolherVisao(page, 'Mês');
      await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=mes&data=2026-10-26');
      // O Mês usa o que a Semana já trouxe: nenhuma janela pedida duas vezes.
      expect(new Set(janelas(pedidos)).size).toBe(janelas(pedidos).length);
      await page.goBack();
      await expect.poll(() => endereco(page)).toBe(naSemana('data=2026-10-26'));
      await expect(botaoDaVisao(page, 'Semana')).toBeVisible();

      // "Hoje" tira a data do endereço.
      await page.getByRole('button', { name: 'Hoje', exact: true }).click();
      await expect.poll(() => endereco(page)).toBe(naSemana());
      await expect(page.getByRole('heading', { name: '19–25 out. 2026', exact: true })).toBeVisible();

      // Ano: as setas andam um ano; voltar ao ano de hoje tira a data.
      await escolherVisao(page, 'Ano');
      await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=ano');
      await page.getByRole('button', { name: 'Próximo ano', exact: true }).click();
      await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=ano&data=2027-10-19');
      await expect(page.getByRole('heading', { name: '2027', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Ano anterior', exact: true }).click();
      await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=ano');

      // Dia: a seta anda um dia; o voltar desfaz a troca de visão (volta ao Ano).
      await escolherVisao(page, 'Dia');
      await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=dia');
      await page.getByRole('button', { name: 'Dia anterior', exact: true }).click();
      await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=dia&data=2026-10-18');
      await expect(page.getByRole('heading', { name: '18 de outubro de 2026', exact: true })).toBeVisible();
      await page.goBack();
      await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=ano');
      await expect(botaoDaVisao(page, 'Ano')).toBeVisible();

      if (!celular) {
        // O segmento da visão: cinco opções, a atual marcada (aria-checked); escolher empilha como antes.
        const segmento = page.getByRole('radiogroup', { name: 'Visão do calendário' });
        await expect(segmento.getByRole('radio')).toHaveCount(5);
        await expect(segmento.getByRole('radio', { name: 'Dia', exact: true })).toHaveAttribute('aria-checked', 'false');
        await escolherVisao(page, 'Mês');
        await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=mes');
        await page.goBack();
        await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=ano');

        // Atalhos de teclado (web): D, S, M e A trocam a visão e empilham como a barra.
        await page.keyboard.press('d');
        await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=dia');
        await page.keyboard.press('s');
        await expect.poll(() => endereco(page)).toBe(naSemana());
        await page.keyboard.press('m');
        await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=mes');
        await page.keyboard.press('A');
        await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=ano');
        // Com Ctrl o atalho é do navegador, não da agenda.
        await page.keyboard.press('Control+d').catch(() => undefined);
        await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=ano');
        await page.goBack();
        await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=mes');
        await expect(botaoDaVisao(page, 'Mês')).toBeVisible();
      }
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test(celular ? 'celular: lista por dia, Mês compacto com pontos e Ano rolável, sem rolagem horizontal'
      : 'PC: grade de horários com a cor da agenda, mini calendário e Minhas agendas', async ({ page }) => {
      const estado: Estado = {
        agendas: [agenda('g1', 'Pessoal', 'AZUL')],
        eventos: [{ id: 'ev1', agendaId: 'g1', titulo: 'Consulta pessoal', hora: '10:00', datas: [HOJE], repeticao: null, versao: 0 }],
        compromissos: [compromisso('k1', [ANA], HOJE, '09:00')],
      };
      const { naoTratadas, errosDaPagina, pedidos } = await abrirAgenda(page, estado);
      await page.goto(naSemana());
      const doCompromisso = page.getByRole('button', { name: 'Abrir compromisso de Ana Fictícia, das 9h às 10h', exact: true });
      const doEvento = page.getByRole('button', { name: 'Abrir evento Consulta pessoal, 10:00', exact: true });
      await expect(doCompromisso).toBeVisible();
      await expect(doEvento).toBeVisible();
      await expect(page.getByRole('button', { name: /^Abrir atualização de Bruno Exemplo/ })).toBeVisible();

      if (!celular) {
        // Grade: um cabeçalho por dia (abre o Dia) e o bloco com a borda na cor da agenda.
        await expect(page.getByRole('button', { name: /^Abrir o dia / })).toHaveCount(7);
        await expect(page.getByRole('button', { name: 'Abrir o dia segunda-feira, 19 de outubro de 2026, hoje', exact: true })).toBeVisible();
        await expect(doCompromisso).toHaveCSS('border-left-color', RGB_INDIGO);
        await expect(doEvento).toHaveCSS('border-left-color', RGB_AZUL);
        // Sem a lista do celular (os metadados por extenso ficam só nela).
        await expect(page.getByText('Hoje, 19/10')).toHaveCount(0);

        // Painel: as três agendas fixas e a pessoal, cada uma com a caixa marcada.
        await expect(page.getByRole('heading', { name: 'Minhas agendas', exact: true })).toBeVisible();
        // Cada agenda é uma caixa de marcar (não um chip de filtro): o "Editar a agenda Pessoal" é botão e não conta.
        const agendas = page.getByRole('group', { name: 'Agendas visíveis' }).getByRole('checkbox');
        // Etapa 4: às 4 somam-se as extras que o perfil pode ver (aniversários e feriados), desligadas.
        await expect(agendas).toHaveCount(6);
        await expect(page.getByRole('checkbox', { name: 'Retornos de interessados, cor Violeta. Mostrar na agenda', exact: true })).toBeChecked();
        for (const nome of [/^Aniversários/, /^Feriados nacionais/]) await expect(page.getByRole('checkbox', { name: nome })).not.toBeChecked();
        await expect(page.getByRole('checkbox', { name: 'Compromissos com alunos, cor Índigo. Mostrar na agenda', exact: true })).toBeChecked();
        await expect(page.getByRole('checkbox', { name: 'Atualizações, cor Ardósia. Mostrar na agenda', exact: true })).toBeChecked();
        await expect(page.getByRole('checkbox', { name: 'Pessoal, cor Azul. Mostrar na agenda', exact: true })).toBeChecked();
        await expect(page.getByRole('button', { name: 'Editar a agenda Pessoal', exact: true })).toBeVisible();

        // Mini calendário: as setas trocam só o mês dele; o dia tocado leva a Semana para lá (sem trocar de visão).
        await expect(page.getByRole('heading', { name: 'Outubro de 2026', exact: true })).toBeVisible();
        // 22/12: o dia com item tem o pontinho, e o nome diz.
        await expect(page.getByRole('button', { name: 'segunda-feira, 19 de outubro de 2026, hoje, com itens', exact: true })).toBeVisible();
        await page.getByRole('button', { name: 'Próximo mês no mini calendário', exact: true }).click();
        await expect(page.getByRole('heading', { name: 'Novembro de 2026', exact: true })).toBeVisible();
        await expect.poll(() => endereco(page)).toBe(naSemana());
        await page.getByRole('button', { name: 'quinta-feira, 5 de novembro de 2026', exact: true }).click();
        await expect.poll(() => endereco(page)).toBe(naSemana('data=2026-11-05'));
        await expect(page.getByRole('heading', { name: '2–8 nov. 2026', exact: true })).toBeVisible();
        await expect.poll(() => janelas(pedidos)).toContain('2026-10-26 a 2026-12-06');

        // Mês no PC: célula com os itens do dia; o toque abre o Dia.
        await page.getByRole('button', { name: 'Hoje', exact: true }).click();
        await escolherVisao(page, 'Mês');
        const celula = page.getByRole('button', { name: 'segunda-feira, 19 de outubro de 2026, hoje, 3 itens. Abrir o dia', exact: true });
        await expect(celula).toBeVisible();
        await expect(celula.getByText('09:00 Ana Fictícia')).toBeVisible();
        await celula.click();
        await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=dia');
        await expect(page.getByRole('button', { name: /^Abrir o dia / })).toHaveCount(0);
        await expect(doEvento).toBeVisible();
        await semRolagemHorizontal(page);
      } else {
        // Lista por dia: um cartão por dia com compromisso, com o resumo; dia vazio numa linha compacta, sem esconder a data.
        await expect(page.getByText('Hoje, 19/10', { exact: true })).toBeVisible();
        await expect(page.getByText('1 compromisso · 1 evento · 1 atualização', { exact: true })).toBeVisible();
        await expect(page.getByText('Amanhã, 20/10', { exact: true })).toBeVisible();
        await expect(page.getByText('Nada marcado', { exact: true })).toHaveCount(6);
        // O horário abre o título; o que é e a agenda ficam embaixo.
        await expect(page.getByText('10:00 – 11:00 · Consulta pessoal', { exact: true })).toBeVisible();
        await expect(page.getByText('Evento · Pessoal', { exact: true })).toBeVisible();
        // Sem grade nem mini calendário no celular; o painel abre numa folha.
        await expect(page.getByRole('button', { name: /^Abrir o dia / })).toHaveCount(0);
        await expect(page.getByRole('heading', { name: 'Minhas agendas', exact: true })).toHaveCount(0);
        await semRolagemHorizontal(page);

        // Mês compacto: pontos (decorativos) e o nome diz quantos itens; a lista embaixo é a do dia escolhido.
        await escolherVisao(page, 'Mês');
        await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=mes');
        const dia19 = page.getByRole('button', { name: 'segunda-feira, 19 de outubro de 2026, hoje, 3 itens', exact: true });
        await expect(dia19).toHaveAttribute('aria-selected', 'true');
        await expect(page.getByText('Hoje, 19/10', { exact: true })).toBeVisible();
        await expect(doEvento).toBeVisible();
        await semRolagemHorizontal(page);
        await page.getByRole('button', { name: 'quarta-feira, 21 de outubro de 2026, nada marcado', exact: true }).click();
        await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=mes&data=2026-10-21');
        await expect(page.getByRole('button', { name: 'quarta-feira, 21 de outubro de 2026, nada marcado', exact: true })).toHaveAttribute('aria-selected', 'true');
        await expect(doEvento).toHaveCount(0);
        await expect(page.getByText('Nada marcado', { exact: true })).toBeVisible();

        // Ano: um mês por linha, rolando com a tela.
        await escolherVisao(page, 'Ano');
        await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=ano&data=2026-10-21');
        const dezembro = page.getByRole('button', { name: 'Abrir dezembro de 2026', exact: true });
        await expect(page.getByRole('button', { name: 'Abrir janeiro de 2026', exact: true })).toBeVisible();
        await expect(dezembro).not.toBeInViewport();
        await dezembro.scrollIntoViewIfNeeded();
        await expect(dezembro).toBeInViewport();
        await semRolagemHorizontal(page);
      }
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('Hoje e as setas ficam alinhados e o nome inteiro do compromisso aparece ao passar o mouse ou focar', async ({ page }) => {
      const outros: AlunoResumo[] = ['Bia Fictícia', 'Caio Fictício', 'Dani Fictícia'].map((nome, i) => ({ ...ANA, id: `a000000${i + 5}-0000-4000-8000-000000000001`, nome }));
      const estado: Estado = { agendas: [], eventos: [], compromissos: [compromisso('k4', [ANA, ...outros], HOJE, '09:00')] };
      const { naoTratadas, errosDaPagina } = await abrirAgenda(page, estado);
      await page.goto(naSemana());
      const hoje = page.getByRole('button', { name: 'Hoje', exact: true });
      await expect(hoje).toBeVisible();

      // O centro vertical do "Hoje" e o das setas coincidem (a barra não desalinha em 390 px).
      const centro = async (l: Locator) => { const b = (await caixaParada(l))!; return b.y + b.height / 2; };
      const setas = [page.getByRole('button', { name: 'Semana anterior', exact: true }), page.getByRole('button', { name: 'Próxima semana', exact: true })];
      for (const seta of setas) expect(Math.abs((await centro(seta)) - (await centro(hoje)))).toBeLessThanOrEqual(1);
      await expect(page.getByText('Hoje já está na tela.')).toHaveCount(0);

      // Na grade (PC), o título é abreviado no bloco e o nome inteiro aparece ao passar o mouse ou ao focar.
      if (celular) return;
      const bloco = page.getByRole('button', { name: /^Abrir compromisso de Ana Fictícia, Bia Fictícia e mais 2/ });
      const inteiro = page.getByText('Ana Fictícia, Bia Fictícia, Caio Fictício, Dani Fictícia');
      await expect(bloco).toBeVisible();
      await expect(inteiro).toHaveCount(0);
      await bloco.hover();
      await expect(inteiro).toBeVisible();
      await page.mouse.move(0, 0);
      await expect(inteiro).toHaveCount(0);
      await bloco.focus();
      await expect(inteiro).toBeVisible();
      await bloco.blur();
      await expect(inteiro).toHaveCount(0);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('esconder e mostrar uma agenda some e volta com os itens; a escolha fica no aparelho ao recarregar', async ({ page }) => {
      const estado: Estado = {
        agendas: [agenda('g1', 'Pessoal', 'AZUL'), agenda('g2', 'Estudos', 'VIOLETA')],
        eventos: [
          { id: 'ev1', agendaId: 'g1', titulo: 'Consulta pessoal', hora: '10:00', datas: ['2026-10-20'], repeticao: null, versao: 0 },
          { id: 'ev2', agendaId: 'g2', titulo: 'Leitura de teste', hora: '16:00', datas: ['2026-10-22'], repeticao: null, versao: 0 },
        ],
        compromissos: [compromisso('k1', [ANA], HOJE, '09:00')],
      };
      const { naoTratadas, errosDaPagina, pedidos } = await abrirAgenda(page, estado);
      await page.goto(naSemana());
      const leitura = page.getByRole('button', { name: 'Abrir evento Leitura de teste, 16:00', exact: true });
      const consulta = page.getByRole('button', { name: 'Abrir evento Consulta pessoal, 10:00', exact: true });
      const doCompromisso = page.getByRole('button', { name: 'Abrir compromisso de Ana Fictícia, das 9h às 10h', exact: true });
      await expect(leitura).toBeVisible();
      await expect(consulta).toBeVisible();
      await expect(doCompromisso).toBeVisible();
      // Nada escondido: os eventos vêm sem filtro de agenda (vazio = todas as minhas).
      expect(ultimo(pedidos, '/agenda/eventos')?.busca.getAll('agendas')).toEqual([]);

      // Esconde "Estudos" e os compromissos.
      let onde = await painel(page);
      const estudos = onde.getByRole('checkbox', { name: 'Estudos, cor Violeta. Mostrar na agenda', exact: true });
      const compromissos = onde.getByRole('checkbox', { name: 'Compromissos com alunos, cor Índigo. Mostrar na agenda', exact: true });
      await estudos.click();
      await expect(estudos).not.toBeChecked();
      await compromissos.click();
      await expect(compromissos).not.toBeChecked();
      await fecharPainel(page);
      await expect(leitura).toHaveCount(0);
      await expect(doCompromisso).toHaveCount(0);
      await expect(consulta).toBeVisible();
      await expect.poll(() => ultimo(pedidos, '/agenda/eventos')?.busca.getAll('agendas')).toEqual(['g1']);

      // A preferência é do aparelho (sem dado pessoal): grava e sobrevive ao recarregar, sem pedir o que está escondido.
      await expect.poll(() => page.evaluate((id) => {
        const salvo = JSON.parse(localStorage.getItem(`treinos:${id}:preferencias`) ?? '{}') as { agendasOcultas?: string[] };
        return [...(salvo.agendasOcultas ?? [])].sort();
      }, TREINADOR.id)).toEqual(['compromissos', 'g2']);
      const antes = pedidos.length;
      await page.reload();
      await expect(consulta).toBeVisible();
      await expect(leitura).toHaveCount(0);
      await expect(doCompromisso).toHaveCount(0);
      const depois = pedidos.slice(antes);
      // O período e os vizinhos pré-carregados: todos só com a agenda à mostra.
      const dosEventos = depois.filter((p) => p.caminho === '/agenda/eventos').map((p) => p.busca.getAll('agendas').join());
      expect(dosEventos.length).toBeGreaterThan(0);
      expect([...new Set(dosEventos)]).toEqual(['g1']);

      // Mostrar de novo traz os itens de volta.
      onde = await painel(page);
      await expect(onde.getByRole('checkbox', { name: 'Estudos, cor Violeta. Mostrar na agenda', exact: true })).not.toBeChecked();
      await onde.getByRole('checkbox', { name: 'Estudos, cor Violeta. Mostrar na agenda', exact: true }).click();
      await onde.getByRole('checkbox', { name: 'Compromissos com alunos, cor Índigo. Mostrar na agenda', exact: true }).click();
      await fecharPainel(page);
      await expect(leitura).toBeVisible();
      await expect(doCompromisso).toBeVisible();
      await expect.poll(() => ultimo(pedidos, '/agenda/eventos')?.busca.getAll('agendas')).toEqual([]);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('criar evento pelo "Criar": sem agenda nasce a "Pessoal" (azul) antes do evento; dias úteis e privacidade', async ({ page }) => {
      const estado: Estado = { agendas: [], eventos: [], compromissos: [] };
      const { naoTratadas, errosDaPagina, pedidos } = await abrirAgenda(page, estado);
      await page.goto(naSemana());
      await expect(page.getByRole('button', { name: /^Abrir atualização de Bruno Exemplo/ })).toBeVisible();
      // Sem agenda pessoal, os eventos nem são pedidos.
      expect(pedidos.some((p) => p.caminho === '/agenda/eventos')).toBe(false);

      const folha = await abrirCriar(page, 'Evento pessoal');
      await expect(folha.getByText('Pessoal (criada ao salvar)', { exact: true })).toBeVisible();
      await expect(folha.getByText(PRIVACIDADE, { exact: true })).toBeVisible();
      await expect(folha.getByLabel('Data', { exact: true })).toHaveValue('19/10/2026');

      // Editor unificado (30/11): o formulário inteiro de uma vez (sem painel rápido nem "Mais opções"), a repetição na lista.
      await expect(folha.getByRole('button', { name: 'Mais opções', exact: true })).toHaveCount(0);
      await expect(folha.getByRole('button', { name: 'Repetição: Não se repete. Escolher.', exact: true })).toBeVisible();
      // O início já vem na próxima meia hora (12:00) e o fim, com a duração padrão (1 h, o atalho marcado).
      await expect(folha.getByRole('textbox', { name: 'Início', exact: true })).toHaveValue('12:00');
      await expect(folha.getByRole('textbox', { name: 'Fim', exact: true })).toHaveValue('13:00');
      await expect(folha.getByRole('radio', { name: '1 h', exact: true, checked: true })).toBeVisible();
      // Sem título (22/12): o "Salvar" fica desabilitado, diz o que falta, e nada vai à API.
      await expect(folha.getByRole('button', { name: 'Salvar', exact: true })).toBeDisabled();
      await expect(folha.getByText('Falta o título')).toBeVisible();
      expect(doCaminho(pedidos, 'POST', '/agenda/agendas')).toEqual([]);

      await folha.getByLabel('Título', { exact: true }).fill('Estudo de teste');
      await escolherInicio(page, folha, '09:00');
      await expect(folha.getByRole('textbox', { name: 'Fim', exact: true })).toHaveValue('10:00');
      await escolherRepeticao(page, folha, DIAS_UTEIS);
      await expect(folha.getByText('Feriados não são pulados: cancele só a ocorrência do feriado.', { exact: true })).toBeVisible();
      await expect(opcao(folha, 'Termina', 'Nunca')).toHaveAttribute('aria-checked', 'true');
      // A ajuda dos dias úteis some nos outros tipos.
      await escolherRepeticao(page, folha, 'Todo dia');
      await expect(folha.getByText('Feriados não são pulados: cancele só a ocorrência do feriado.')).toHaveCount(0);
      await escolherRepeticao(page, folha, DIAS_UTEIS);
      await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(folha).toBeHidden();

      // A "Pessoal" vai antes, e o evento leva o id que a API devolveu.
      const indice = (metodo: string, caminho: string) => pedidos.findIndex((p) => p.metodo === metodo && p.caminho === caminho);
      expect(indice('POST', '/agenda/agendas')).toBeGreaterThanOrEqual(0);
      expect(indice('POST', '/agenda/agendas')).toBeLessThan(indice('POST', '/agenda/eventos'));
      expect(doCaminho(pedidos, 'POST', '/agenda/agendas').map((p) => p.corpo)).toEqual([{ nome: 'Pessoal', cor: 'AZUL' }]);
      expect(doCaminho(pedidos, 'POST', '/agenda/eventos').map((p) => p.corpo)).toEqual([{
        agendaId: 'g-1', titulo: 'Estudo de teste', local: null, descricao: null, data: '2026-10-19', diaInteiro: false, hora: '09:00',
        duracaoMinutos: 60, repeticao: { tipo: 'DIAS_UTEIS' }, lembretesMinutos: [30],
      }]);

      // A tela relê as agendas e os eventos: um por dia útil da semana, na cor da "Pessoal".
      const novos = page.getByRole('button', { name: 'Abrir evento Estudo de teste, 09:00', exact: true });
      await expect(novos).toHaveCount(5);
      if (!celular) await expect(novos.first()).toHaveCSS('border-left-color', RGB_AZUL);
      const onde = await painel(page);
      await expect(onde.getByRole('checkbox', { name: 'Pessoal, cor Azul. Mostrar na agenda', exact: true })).toBeChecked();
      await fecharPainel(page);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    // A edição (escopo, 409 ao salvar, cruzamento) é do editor unificado (`agenda-editor-unificado.spec.ts`, G3); aqui, o
    // balão do evento (30/11): a repetição por extenso, excluir a série com o escopo e excluir o avulso sem a pergunta.
    test('evento: o balão mostra a repetição; excluir a série pergunta o escopo e o avulso não', async ({ page }) => {
      // Série semanal às quartas (uma só ocorrência na semana: 21/10) e um avulso na quinta.
      const serie: EventoFalso = {
        id: 'ev-serie', agendaId: 'g1', titulo: 'Estudo de teste', hora: '09:00',
        datas: ['2026-10-21', '2026-10-28', '2026-11-04', '2026-11-11', '2026-11-18', '2026-11-25'],
        repeticao: { tipo: 'SEMANAL', diasDaSemana: ['WEDNESDAY'], ate: '2026-11-25' }, versao: 2,
      };
      const avulso: EventoFalso = { id: 'ev-avulso', agendaId: 'g1', titulo: 'Reunião de teste', hora: '14:00', datas: ['2026-10-22'], repeticao: null, versao: 1 };
      const estado: Estado = { agendas: [agenda('g1', 'Pessoal', 'AZUL')], eventos: [serie, avulso], compromissos: [] };
      const { naoTratadas, errosDaPagina, pedidos } = await abrirAgenda(page, estado);
      await page.goto(naSemana());

      await page.getByRole('button', { name: /^Abrir evento Estudo/ }).click();
      const balao = page.getByRole('dialog', { name: 'Resumo do evento', exact: true });
      await expect(balao.getByText('Repete toda quarta, até 25/11', { exact: true })).toBeVisible();
      await expect(balao.getByText('Pessoal', { exact: true })).toBeVisible();
      expect(ultimo(pedidos, '/agenda/eventos/ev-serie')?.busca.get('ocorrencia')).toBe('2026-10-21');
      await balao.getByRole('button', { name: 'Excluir evento', exact: true }).click();
      const excluir = page.getByRole('alertdialog', { name: 'Excluir quais eventos da série?' });
      await expect(excluir.getByText('Excluir só este evento? Os outros da série continuam.', { exact: true })).toBeVisible();
      await opcao(excluir, 'Aplicar a', 'Todos').click();
      await expect(excluir.getByText('Excluir a série inteira? Não dá para desfazer.', { exact: true })).toBeVisible();
      await excluir.getByRole('button', { name: 'Excluir', exact: true }).click();
      await expect(balao).toBeHidden();
      await expect(page.getByRole('button', { name: /^Abrir evento Estudo/ })).toHaveCount(0);
      const apagou = () => doCaminho(pedidos, 'DELETE', '/agenda/eventos/ev-serie');
      await expect.poll(() => apagou().map((p) => [p.busca.get('escopo'), p.busca.get('ocorrencia'), p.busca.get('versao')])).toEqual([['TODAS', null, '2']]);

      // Avulso: "Não se repete" não aparece (campo sem valor some); excluir sem "Aplicar a", só com a versão.
      await page.getByRole('button', { name: 'Abrir evento Reunião de teste, 14:00', exact: true }).click();
      const doAvulso = page.getByRole('dialog', { name: 'Resumo do evento', exact: true });
      await expect(doAvulso.getByRole('heading', { name: 'Reunião de teste' })).toBeVisible();
      await expect(doAvulso.getByText(/^Repete/)).toHaveCount(0);
      await expect(doAvulso.getByText('Não se repete', { exact: true })).toHaveCount(0);
      await doAvulso.getByRole('button', { name: 'Excluir evento', exact: true }).click();
      const excluirAvulso = page.getByRole('alertdialog', { name: 'Excluir o evento?' });
      await expect(excluirAvulso.getByText('Excluir este evento? Não dá para desfazer.', { exact: true })).toBeVisible();
      await expect(excluirAvulso.getByRole('radiogroup', { name: 'Aplicar a' })).toHaveCount(0);
      await excluirAvulso.getByRole('button', { name: 'Excluir', exact: true }).click();
      await expect(doAvulso).toBeHidden();
      expect(doCaminho(pedidos, 'DELETE', '/agenda/eventos/ev-avulso').map((p) => p.busca.toString())).toEqual(['versao=1']);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('filtro de responsável manda meus ou responsavel (nunca os dois) nas atualizações, compromissos e resumo', async ({ page }) => {
      const estado: Estado = { agendas: [agenda('g1', 'Pessoal', 'AZUL')], eventos: [], compromissos: [compromisso('k1', [ANA], HOJE, '09:00')] };
      const { naoTratadas, errosDaPagina, pedidos } = await abrirAgenda(page, estado);
      // [meus, responsavel, de] do último pedido da rota para o período aberto: as semanas do mês ou o ano (21/12: os vizinhos e
      // o ano são carregados por trás, então o último pedido da rota pode ser de outro período).
      let periodo = '2026-09-28';
      const filtrosDe = (caminho: string) => () => {
        const p = doCaminho(pedidos, 'GET', caminho).filter((x) => x.busca.get('de') === periodo).at(-1);
        return p ? [p.busca.get('meus'), p.busca.get('responsavel'), p.busca.get('de')] : null;
      };
      const atualizacoes = filtrosDe('/atualizacoes');
      const compromissos = filtrosDe('/agenda/compromissos');
      const resumo = filtrosDe('/agenda/resumo');
      // O responsável aplicado aparece como etiqueta (toda a equipe não vira etiqueta) e conta no botão "Filtros".
      const botao = async (rotulo: string) => {
        if (rotulo === 'Toda a equipe') {
          await expect(page.getByRole('button', { name: 'Filtros, nenhum ligado', exact: true })).toBeVisible();
          return;
        }
        await expect(page.getByRole('button', { name: `Tirar filtro: Responsável: ${rotulo}`, exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Filtros, 1 ligado', exact: true })).toBeVisible();
      };
      // O filtro é lido do endereço (`?meus=true` / `?membro=`); aqui se entra por ele. Escolher pela folha está no fim do arquivo.
      await page.goto(naSemana());
      await expect(page.getByRole('button', { name: 'Abrir compromisso de Ana Fictícia, das 9h às 10h', exact: true })).toBeVisible();
      // Toda a equipe: atualizações com meus=false; compromissos sem responsável.
      await expect.poll(atualizacoes).toEqual(['false', null, '2026-09-28']);
      expect(compromissos()).toEqual([null, null, '2026-09-28']);
      await botao('Toda a equipe');

      await page.goto(naSemana('meus=true'));
      await expect.poll(atualizacoes).toEqual(['true', null, '2026-09-28']);
      await expect.poll(compromissos).toEqual([null, TREINADOR.id, '2026-09-28']);
      await botao('Só os meus');

      await page.goto(naSemana(`membro=${OUTRO_MEMBRO.id}`));
      await expect.poll(atualizacoes).toEqual([null, OUTRO_MEMBRO.id, '2026-09-28']);
      await expect.poll(compromissos).toEqual([null, OUTRO_MEMBRO.id, '2026-09-28']);
      await botao('Bruno Equipe');

      // No Ano o resumo segue o mesmo filtro: um membro ou eu = responsavel (nunca `meus`); sem filtro, nada.
      periodo = '2026-01-01';
      await page.goto(`/treinador/agenda?visao=ano&membro=${OUTRO_MEMBRO.id}`);
      await expect.poll(resumo).toEqual([null, OUTRO_MEMBRO.id, '2026-01-01']);
      await expect.poll(atualizacoes).toEqual([null, OUTRO_MEMBRO.id, '2026-01-01']);
      await page.goto('/treinador/agenda?visao=ano&meus=true');
      await expect.poll(resumo).toEqual([null, TREINADOR.id, '2026-01-01']);
      await expect.poll(atualizacoes).toEqual(['true', null, '2026-01-01']);
      await page.goto('/treinador/agenda?visao=ano');
      await expect.poll(resumo).toEqual([null, null, '2026-01-01']);
      await expect.poll(atualizacoes).toEqual(['false', null, '2026-01-01']);
      // Trocar de visão mantém o filtro no endereço.
      await page.goto(naSemana('meus=true'));
      await escolherVisao(page, 'Ano');
      await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=ano&meus=true');
      await expect.poll(resumo).toEqual([null, TREINADOR.id, '2026-01-01']);

      const filtrados = pedidos.filter((p) => ['/atualizacoes', '/agenda/resumo', '/agenda/compromissos'].includes(p.caminho));
      expect(filtrados.filter((p) => p.busca.has('meus') && p.busca.has('responsavel'))).toEqual([]);
      expect(filtrados.filter((p) => p.caminho === '/agenda/resumo' && p.busca.has('meus'))).toEqual([]);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('sem AGENDA_LER nada vai a /agenda nem aparece "Criar", também no Ano; o painel só tem as atualizações e os retornos', async ({ page }) => {
      const estado: Estado = {
        agendas: [agenda('g1', 'Pessoal', 'AZUL')],
        eventos: [{ id: 'ev1', agendaId: 'g1', titulo: 'Consulta pessoal', hora: '10:00', datas: ['2026-10-20'], repeticao: null, versao: 0 }],
        compromissos: [compromisso('k1', [ANA], HOJE, '09:00')],
      };
      // Sem AGENDA_LER: só as atualizações, também no Ano; o painel só tem a agenda delas e a dos retornos (`INSCRICAO_LER`).
      const sem = await abrirAgenda(page, estado, { permissoes: ['ATUALIZACAO_LER'] });
      await page.goto(naSemana());
      await expect(page.getByRole('button', { name: /^Abrir atualização de Bruno Exemplo/ })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Criar', exact: true })).toHaveCount(0);
      const onde = await painel(page);
      await expect(onde.getByRole('group', { name: 'Agendas visíveis' }).getByRole('checkbox')).toHaveCount(2);
      await expect(onde.getByRole('checkbox', { name: 'Atualizações, cor Ardósia. Mostrar na agenda', exact: true })).toBeChecked();
      await expect(onde.getByRole('checkbox', { name: 'Retornos de interessados, cor Violeta. Mostrar na agenda', exact: true })).toBeChecked();
      await expect(onde.getByRole('button', { name: 'Nova agenda', exact: true })).toHaveCount(0);
      await fecharPainel(page);
      await page.goto('/treinador/agenda?visao=ano');
      await expect(page.getByRole('button', { name: 'segunda-feira, 19 de outubro de 2026, hoje, 1 atualização. Ver o dia', exact: true })).toBeVisible();
      expect(sem.pedidos.filter((p) => p.caminho.startsWith('/agenda'))).toEqual([]);
      expect(sem.naoTratadas).toEqual([]);
      expect(sem.errosDaPagina).toEqual([]);
    });

    test('só AGENDA_LER (sem AGENDA_ALTERAR): vê compromissos e eventos, sem "Criar", "Nova agenda", editar nem excluir', async ({ page }) => {
      const estado: Estado = {
        agendas: [agenda('g1', 'Pessoal', 'AZUL')],
        eventos: [{ id: 'ev1', agendaId: 'g1', titulo: 'Consulta pessoal', hora: '10:00', datas: ['2026-10-20'], repeticao: null, versao: 0 }],
        compromissos: [compromisso('k1', [ANA], HOJE, '09:00')],
      };
      const { naoTratadas, errosDaPagina, pedidos } = await abrirAgenda(page, estado, { permissoes: ['AGENDA_LER', 'ATUALIZACAO_LER'] });
      await page.goto(naSemana());
      await expect(page.getByRole('button', { name: 'Abrir compromisso de Ana Fictícia, das 9h às 10h', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Criar', exact: true })).toHaveCount(0);
      const onde = await painel(page);
      await expect(onde.getByRole('checkbox', { name: 'Pessoal, cor Azul. Mostrar na agenda', exact: true })).toBeChecked();
      await expect(onde.getByRole('button', { name: 'Nova agenda', exact: true })).toHaveCount(0);
      await expect(onde.getByRole('button', { name: 'Editar a agenda Pessoal', exact: true })).toHaveCount(0);
      await fecharPainel(page);

      await page.getByRole('button', { name: 'Abrir evento Consulta pessoal, 10:00', exact: true }).click();
      const detalhe = page.getByRole('dialog', { name: 'Resumo do evento', exact: true });
      await expect(detalhe.getByText('Consulta pessoal', { exact: true })).toBeVisible();
      await expect(detalhe.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
      await expect(detalhe.getByRole('button', { name: 'Excluir evento', exact: true })).toHaveCount(0);
      await detalhe.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(detalhe).toBeHidden();
      expect(pedidos.filter((p) => p.metodo !== 'GET' && p.caminho.startsWith('/agenda'))).toEqual([]);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('Ano lê só o resumo e as atualizações do ano (sem baixar compromissos nem eventos); o mês abre o Mês', async ({ page }) => {
      const estado: Estado = {
        agendas: [agenda('g1', 'Pessoal', 'AZUL')],
        eventos: [{ id: 'ev1', agendaId: 'g1', titulo: 'Consulta pessoal', hora: '10:00', datas: [HOJE, '2026-10-21'], repeticao: null, versao: 0 }],
        compromissos: [compromisso('k1', [ANA], HOJE, '09:00')],
      };
      const { naoTratadas, errosDaPagina, pedidos } = await abrirAgenda(page, estado);
      await page.goto('/treinador/agenda?visao=ano');
      await expect(page.getByRole('heading', { name: '2026', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'segunda-feira, 19 de outubro de 2026, hoje, 1 compromisso, 1 evento, 1 atualização. Ver o dia', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'quarta-feira, 21 de outubro de 2026, 1 evento. Ver o dia', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'terça-feira, 20 de outubro de 2026, nada marcado. Ver o dia', exact: true })).toBeVisible();

      // O ano aberto primeiro; os vizinhos (as setas) vêm depois, por trás.
      expect(janelas(pedidos, '/agenda/resumo')[0]).toBe('2026-01-01 a 2026-12-31');
      expect(janelas(pedidos, '/atualizacoes')[0]).toBe('2026-01-01 a 2026-12-31');
      expect(pedidos.filter((p) => p.caminho === '/agenda/compromissos' || p.caminho === '/agenda/eventos')).toEqual([]);
      await semRolagemHorizontal(page);

      // O nome do mês abre o Mês (empilha), e só então as listas do período são pedidas.
      await page.getByRole('button', { name: 'Abrir outubro de 2026', exact: true }).click();
      await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=mes');
      await expect.poll(() => janelas(pedidos)).toContain('2026-09-28 a 2026-11-08');
      await expect.poll(() => janelas(pedidos, '/agenda/eventos')).toContain('2026-09-28 a 2026-11-08');
      await page.goBack();
      await expect.poll(() => endereco(page)).toBe('/treinador/agenda?visao=ano');
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

/**
 * Filtro escolhido no painel e preferência lida do aparelho: o filtro vale no Aplicar (a URL muda depois de o painel fechar,
 * sem passo novo no histórico) e, ao recarregar, a agenda escondida nem é pedida (`preferenciasLidas`).
 */
test.describe('filtros em Folha e preferências (1280 px)', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('?novo=evento (atalho da busca) abre o evento novo e sai do endereço', async ({ page }) => {
    const estado: Estado = { agendas: [agenda('g1', 'Pessoal', 'AZUL')], eventos: [], compromissos: [] };
    await abrirAgenda(page, estado);
    await page.goto('/treinador/agenda?novo=evento');
    await expect(page.getByRole('dialog', { name: 'Criar', exact: true })).toBeVisible();
    await expect.poll(() => endereco(page), { timeout: 3000 }).toBe('/treinador/agenda');
  });

  test('escolher "Só os meus" no painel e Aplicar grava ?meus=true e filtra; o Voltar não desfaz o filtro', async ({ page }) => {
    const estado: Estado = { agendas: [agenda('g1', 'Pessoal', 'AZUL')], eventos: [], compromissos: [] };
    const { pedidos } = await abrirAgenda(page, estado);
    await page.goto('/treinador/agenda');
    const painel = await abrirFiltros(page);
    await painel.getByRole('radio', { name: 'Só os meus', exact: true }).click();
    // Escolher só mexe no rascunho: o endereço e a consulta esperam o Aplicar.
    expect(endereco(page)).toBe('/treinador/agenda');
    await painel.getByRole('button', { name: /^(Aplicar filtros|Mostrar )/ }).click();
    await expect(painel).toBeHidden();
    await expect.poll(() => endereco(page)).toBe('/treinador/agenda?meus=true');
    await expect.poll(() => ultimo(pedidos, '/atualizacoes')?.busca.get('meus')).toBe('true');
    await expect(page.getByRole('button', { name: 'Tirar filtro: Responsável: Só os meus', exact: true })).toBeVisible();
    // D9: aplicar não empilha passo; o Voltar sai da agenda em vez de voltar à agenda sem filtro.
    await page.goBack();
    await expect.poll(() => endereco(page)).not.toBe('/treinador/agenda');
  });

  // TemaProvider.tsx:69-73 entrega PREFERENCIAS_PADRAO até a leitura do AsyncStorage terminar (não há marca de "lidas"), e
  // useCalendario.ts:71-77 pede os compromissos com `agendasOcultas` ainda vazio: ao recarregar, a agenda escondida é
  // baixada uma vez (não aparece, mas o pedido sai).
  test('com "Compromissos com alunos" escondido, recarregar não pede /agenda/compromissos', async ({ page }) => {
    const estado: Estado = { agendas: [agenda('g1', 'Pessoal', 'AZUL')], eventos: [], compromissos: [compromisso('k1', [ANA], HOJE, '09:00')] };
    const { pedidos } = await abrirAgenda(page, estado);
    await page.goto('/treinador/agenda');
    const caixa = page.getByRole('checkbox', { name: 'Compromissos com alunos, cor Índigo. Mostrar na agenda', exact: true });
    await caixa.click();
    await expect(caixa).not.toBeChecked();
    await expect.poll(() => page.evaluate((id) => localStorage.getItem(`treinos:${id}:preferencias`) ?? '', TREINADOR.id)).toContain('compromissos');
    const antes = pedidos.length;
    await page.reload();
    await expect(page.getByRole('button', { name: /^Abrir atualização de Bruno Exemplo/ })).toBeVisible();
    expect(pedidos.slice(antes).filter((p) => p.caminho === '/agenda/compromissos')).toEqual([]);
  });
});

for (const [largura, altura] of [[390, 844], [1280, 900]] as const) {
  test.describe(`evento: repetição personalizada (${largura} px)`, () => {
    test.use({ viewport: { width: largura, height: altura } });

    test('"Personalizar…" na repetição mostra os tipos, com o semanal no dia da data, e o que estava escrito fica', async ({ page }) => {
      const estado: Estado = { agendas: [agenda('g1', 'Pessoal', 'AZUL')], eventos: [], compromissos: [] };
      const { pedidos, naoTratadas, errosDaPagina } = await abrirAgenda(page, estado);
      await page.goto('/treinador/agenda');
      const folha = await abrirCriar(page, 'Evento pessoal');
      // O formulário inteiro de uma vez (30/11): os tipos do "Personalizar…" e os dias da semana só aparecem quando pedidos.
      await expect(folha.getByRole('radiogroup', { name: 'Repete' })).toHaveCount(0);
      await expect(folha.getByRole('checkbox', { name: 'Segunda-feira' })).toHaveCount(0);

      await folha.getByLabel('Título', { exact: true }).fill('Estudo de teste');
      await escolherInicio(page, folha, '09:00');
      await escolherRepeticao(page, folha, 'Personalizar…');
      // Os tipos, com "Dias da semana" marcado e a segunda-feira (o dia da data) já escolhida.
      const repete = folha.getByRole('radiogroup', { name: 'Repete' });
      await expect(repete.getByRole('radio', { name: 'Dias da semana', exact: true, checked: true })).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Repetição: Personalizar…. Escolher.', exact: true })).toBeVisible();
      await expect(folha.getByRole('checkbox', { name: 'Segunda-feira' })).toHaveAttribute('aria-checked', 'true');
      // O que já estava escrito continua.
      await expect(folha.getByLabel('Título', { exact: true })).toHaveValue('Estudo de teste');
      await expect(folha.getByRole('textbox', { name: 'Início', exact: true })).toHaveValue('09:00');

      await folha.getByRole('checkbox', { name: 'Quarta-feira' }).click();
      await expect(folha.getByText('Repete toda segunda e toda quarta, sem fim', { exact: true })).toBeVisible();
      await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(folha).toBeHidden();
      expect(doCaminho(pedidos, 'POST', '/agenda/eventos').map((p) => (p.corpo as EventoRequest).repeticao)).toEqual([
        { tipo: 'SEMANAL', diasDaSemana: ['MONDAY', 'WEDNESDAY'] },
      ]);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

/**
 * Filtros da agenda no painel lateral (`docs/planos/filtros-laterais.md`): o botão "Filtros" com contador acima da grade,
 * nas duas larguras; o painel "Filtros da agenda" tem Responsável (Identificação) e Compromissos (Situação). Escolher só
 * mexe no rascunho, o Aplicar grava no endereço (`setParams`, sem passo novo) e a etiqueta tirada vale na hora. O mini
 * calendário e "Minhas agendas" continuam na lateral (PC) ou na folha "Agendas" (celular).
 */
test.describe('filtros da agenda no painel (1280 px)', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('Responsável: foco no painel, Esc descarta e devolve o foco; o Aplicar vale nas três fontes e a etiqueta sai na hora', async ({ page }) => {
    const estado: Estado = { agendas: [agenda('g1', 'Pessoal', 'AZUL')], eventos: [], compromissos: [] };
    const { pedidos, naoTratadas, errosDaPagina } = await abrirAgenda(page, estado);
    await page.goto('/treinador/agenda');
    const painel = await abrirFiltros(page);
    const responsavel = painel.getByRole('radiogroup', { name: 'Responsável' });
    await expect(responsavel.getByRole('radio')).toHaveText(['Toda a equipe', 'Só os meus', 'Bruno Equipe']);
    await expect(responsavel.getByRole('radio', { name: 'Toda a equipe', exact: true })).toBeChecked();
    // Com o painel aberto os atalhos D/S/M/A não trocam a visão.
    await page.keyboard.press('m');
    expect(endereco(page)).toBe('/treinador/agenda');
    await responsavel.getByRole('radio', { name: 'Bruno Equipe', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(painel).toBeHidden();
    await expect(botaoDeFiltros(page)).toBeFocused();
    expect(endereco(page)).toBe('/treinador/agenda');
    // Reabrir mostra o aplicado (o rascunho descartado não fica).
    const deNovo = await abrirFiltros(page);
    await expect(deNovo.getByRole('radio', { name: 'Toda a equipe', exact: true })).toBeChecked();
    await deNovo.getByRole('radio', { name: 'Bruno Equipe', exact: true }).click();
    await deNovo.getByRole('button', { name: /^(Aplicar filtros|Mostrar )/ }).click();
    await expect(deNovo).toBeHidden();
    await expect(botaoDeFiltros(page)).toBeFocused();
    await expect(page.getByRole('button', { name: 'Filtros, 1 ligado', exact: true })).toBeVisible();
    await expect.poll(() => endereco(page)).toBe(`/treinador/agenda?membro=${OUTRO_MEMBRO.id}`);
    await expect.poll(() => ultimo(pedidos, '/atualizacoes')?.busca.get('responsavel')).toBe(OUTRO_MEMBRO.id);
    await expect.poll(() => ultimo(pedidos, '/agenda/compromissos')?.busca.get('responsavel')).toBe(OUTRO_MEMBRO.id);
    // Tirar a etiqueta aplica na hora.
    await page.getByRole('button', { name: 'Tirar filtro: Responsável: Bruno Equipe', exact: true }).click();
    await expect.poll(() => endereco(page)).toBe('/treinador/agenda');
    // Sem o filtro o período já estava em memória (21/12): nada é pedido de novo.
    const semFiltro = doCaminho(pedidos, 'GET', '/agenda/compromissos').filter((x) => !x.busca.has('responsavel'));
    expect(new Set(janelas(semFiltro)).size).toBe(semFiltro.length);
    expect(janelas(semFiltro)).toContain('2026-09-28 a 2026-11-08');
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test('Compromissos: várias no rascunho com a nota, Aplicar grava a lista; as quatro = sem filtro; etiqueta e Limpar', async ({ page }) => {
    const estado: Estado = { agendas: [agenda('g1', 'Pessoal', 'AZUL')], eventos: [], compromissos: [] };
    const { pedidos, naoTratadas, errosDaPagina } = await abrirAgenda(page, estado);
    await page.goto('/treinador/agenda');
    const painel = await abrirFiltros(page);
    await marcarNaLista(page, painel, 'Compromissos', 'Todos', ['Agendados', 'Realizados', 'Faltas']);
    await expect(painel.getByText('Com vários alunos, aparecem os compromissos em que algum aluno está em alguma dessas situações.')).toBeVisible();
    await painel.getByRole('button', { name: /^(Aplicar filtros|Mostrar )/ }).click();
    await expect.poll(() => decodeURIComponent(endereco(page))).toBe('/treinador/agenda?situacao=AGENDADO,REALIZADO,FALTOU');
    await expect.poll(() => ultimo(pedidos, '/agenda/compromissos')?.busca.getAll('situacao').join(',')).toBe('AGENDADO,REALIZADO,FALTOU');
    await expect(page.getByRole('button', { name: 'Tirar filtro: Compromissos: Agendados, Realizados, Faltas', exact: true })).toBeVisible();

    // Marcar a quarta é o mesmo que nenhuma: nada no endereço nem na consulta, e nenhuma etiqueta.
    const quatro = await abrirFiltros(page);
    await marcarNaLista(page, quatro, 'Compromissos', 'Agendados, Realizados e mais 1', ['Cancelados']);
    await quatro.getByRole('button', { name: /^(Aplicar filtros|Mostrar )/ }).click();
    await expect.poll(() => endereco(page)).toBe('/treinador/agenda');
    // Sem o filtro o período já estava em memória (21/12): nada é pedido de novo.
    const semFiltro = doCaminho(pedidos, 'GET', '/agenda/compromissos').filter((x) => !x.busca.has('situacao'));
    expect(new Set(janelas(semFiltro)).size).toBe(semFiltro.length);
    expect(janelas(semFiltro)).toContain('2026-09-28 a 2026-11-08');
    await expect(page.getByRole('button', { name: 'Filtros, nenhum ligado', exact: true })).toBeVisible();

    // "Limpar filtros" do painel limpa só o rascunho; vale no Aplicar.
    const outra = await abrirFiltros(page);
    await outra.getByRole('radio', { name: 'Só os meus', exact: true }).click();
    await marcarNaLista(page, outra, 'Compromissos', 'Todos', ['Agendados']);
    await outra.getByRole('button', { name: 'Limpar filtros', exact: true }).click();
    await expect(outra.getByRole('radio', { name: 'Toda a equipe', exact: true })).toBeChecked();
    await outra.getByRole('button', { name: /^(Aplicar filtros|Mostrar )/ }).click();
    await expect(outra).toBeHidden();
    expect(endereco(page)).toBe('/treinador/agenda');
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test('lateral leve (seções sem cartão) e a grade ocupa o resto da largura; o botão Filtros fica acima da grade', async ({ page }) => {
    const estado: Estado = { agendas: [agenda('g1', 'Pessoal', 'AZUL')], eventos: [], compromissos: [] };
    await abrirAgenda(page, estado);
    await page.goto('/treinador/agenda');
    const dias = page.getByRole('button', { name: /^Abrir o dia / });
    await expect(dias).toHaveCount(7);
    // A seção da lateral, com título h2; os filtros saíram dela para o painel.
    await expect(page.getByRole('heading', { name: 'Minhas agendas', level: 2, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Filtros', level: 2, exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Nova agenda', exact: true })).toBeVisible();
    const lateral = (await caixaParada(page.getByTestId('lateral-da-agenda')))!;
    // A linha dos dias, não o último dia: ela tem à direita o lugar da barra de rolagem das horas (22/12), para as colunas baterem.
    const linhaDosDias = (await caixaParada(dias.last().locator('xpath=../..')))!;
    const visao = (await caixaParada(page.getByRole('radiogroup', { name: 'Visão do calendário' })))!;
    const hojeBotao = (await caixaParada(page.getByRole('button', { name: 'Hoje', exact: true })))!;
    const filtros = (await caixaParada(botaoDeFiltros(page)))!;
    // A grade vai até a borda direita da barra, e a área da agenda começa logo depois da lateral (24 px de vão).
    expect(Math.abs(linhaDosDias.x + linhaDosDias.width - (visao.x + visao.width))).toBeLessThanOrEqual(4);
    expect(hojeBotao.x - (lateral.x + lateral.width)).toBeLessThanOrEqual(32);
    // agenda: criar unificado (23/11): barra única; "Filtros" na mesma linha do "Hoje", à direita, antes da visão e acima da grade.
    const centro = (b: { y: number; height: number }) => b.y + b.height / 2;
    expect(Math.abs(centro(filtros) - centro(hojeBotao))).toBeLessThanOrEqual(4);
    expect(filtros.x).toBeGreaterThan(hojeBotao.x);
    expect(filtros.x + filtros.width).toBeLessThanOrEqual(visao.x);
    expect(filtros.y).toBeLessThan((await caixaParada(dias.first()))!.y);
    await semRolagemHorizontal(page);
  });
});

test.describe('filtros da agenda no painel (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('marcar "Agendados" em Compromissos (lista dentro do painel) e Aplicar grava ?situacao=AGENDADO e filtra', async ({ page }) => {
    const estado: Estado = { agendas: [agenda('g1', 'Pessoal', 'AZUL')], eventos: [], compromissos: [compromisso('k1', [ANA], HOJE, '09:00')] };
    const { pedidos } = await abrirAgenda(page, estado);
    await page.goto('/treinador/agenda');
    // A folha "Agendas" do celular não tem mais filtros.
    await page.getByRole('button', { name: 'Agendas', exact: true }).click();
    const agendas = page.getByRole('dialog', { name: 'Agendas', exact: true });
    await expect(agendas.getByRole('button', { name: /^Compromissos: / })).toHaveCount(0);
    await agendas.getByRole('button', { name: 'Fechar', exact: true }).click();
    await expect(agendas).toBeHidden();

    const painel = await abrirFiltros(page);
    // Regra única dos filtros (28/11): as situações são chips de várias escolhas no painel.
    const lista = painel.getByRole('group', { name: 'Compromissos', exact: true });
    for (const caixa of await lista.getByRole('button').all()) expect((await caixaParada(caixa))?.height ?? 0).toBeGreaterThanOrEqual(44);
    await lista.getByRole('button', { name: 'Agendados', exact: true }).click();
    await expect(lista.getByRole('button', { name: 'Agendados', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(painel).toBeVisible();
    await painel.getByRole('button', { name: /^(Aplicar filtros|Mostrar )/ }).click();
    await expect.poll(() => endereco(page)).toBe('/treinador/agenda?situacao=AGENDADO');
    await expect.poll(() => ultimo(pedidos, '/agenda/compromissos')?.busca.get('situacao')).toBe('AGENDADO');
    await semRolagemHorizontal(page);
  });

  test('Responsável no painel: opções de 44 px ou mais, escolher não fecha, Aplicar grava ?meus=true', async ({ page }) => {
    const estado: Estado = { agendas: [agenda('g1', 'Pessoal', 'AZUL')], eventos: [], compromissos: [] };
    const { pedidos } = await abrirAgenda(page, estado);
    await page.goto('/treinador/agenda');
    const painel = await abrirFiltros(page);
    const radios = painel.getByRole('radiogroup', { name: 'Responsável' }).getByRole('radio');
    for (const r of await radios.all()) expect((await caixaParada(r))?.height ?? 0).toBeGreaterThanOrEqual(44);
    await painel.getByRole('radio', { name: 'Só os meus', exact: true }).click();
    await expect(painel).toBeVisible();
    await semRolagemHorizontal(page);
    await painel.getByRole('button', { name: /^(Aplicar filtros|Mostrar )/ }).click();
    await expect.poll(() => endereco(page)).toBe('/treinador/agenda?meus=true');
    await expect.poll(() => ultimo(pedidos, '/atualizacoes')?.busca.get('meus')).toBe('true');
  });
});

/**
 * Menu "Criar" pelo teclado (pendência do lote 2, conferida no lote A da rodada visual): abre com o foco no primeiro item,
 * as setas andam entre os itens (dando a volta), Home e End vão às pontas, Enter escolhe e Esc fecha devolvendo o foco.
 */
test.describe('menu Criar pelo teclado (1280 px)', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('setas, Home e End andam entre os itens; Enter abre o escolhido; Esc fecha e o foco volta ao Criar', async ({ page }) => {
    const estado: Estado = { agendas: [agenda('g1', 'Pessoal', 'AZUL')], eventos: [], compromissos: [] };
    await abrirAgenda(page, estado);
    await page.goto('/treinador/agenda');
    const criar = page.getByRole('button', { name: 'Criar', exact: true });
    const compromissoItem = page.getByRole('menuitem', { name: /^Compromisso com aluno/ });
    const eventoItem = page.getByRole('menuitem', { name: /^Evento pessoal\./ });
    await criar.click();
    await expect(compromissoItem).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(eventoItem).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(compromissoItem).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(eventoItem).toBeFocused();
    await page.keyboard.press('Home');
    await expect(compromissoItem).toBeFocused();
    await page.keyboard.press('End');
    await expect(eventoItem).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(eventoItem).toBeHidden();
    await expect(criar).toBeFocused();
    // As setas não trocam a visão nem a data com o menu aberto (o endereço fica igual).
    await criar.press('Enter');
    await expect(compromissoItem).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page).toHaveURL(/\/treinador\/agenda$/);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Criar', exact: true })).toBeVisible();
  });
});

/**
 * Aviso de cruzamento do evento (30/10): vem de `POST /agenda/eventos/cruzamentos`, que considera a repetição por um ano
 * (a conferência local do período carregado saiu). É só aviso: nunca impede nem atrasa o salvar; falha ou sem rede, nada
 * aparece. A pergunta leva só horário e repetição (nunca o título) e, na edição, o id do evento.
 */
for (const [largura, altura] of [[390, 844], [1280, 900]] as const) {
  test.describe(`aviso de cruzamento (${largura} px)`, () => {
    test.use({ viewport: { width: largura, height: altura } });

    const URL_DO_CRUZAMENTO = /\/api\/agenda\/eventos\/cruzamentos$/;
    const AVISO = /^Cruza com /;

    /** Agenda com a "Pessoal" e o formulário de evento novo aberto (19/10). */
    async function abrirNovoEvento(page: Page, cruzamento: RespostasApi[string]) {
      const estado: Estado = { agendas: [agenda('g1', 'Pessoal', 'AZUL')], eventos: [], compromissos: [] };
      const api = await abrirAgenda(page, estado, { extra: { 'POST /agenda/eventos/cruzamentos': cruzamento } });
      await page.goto('/treinador/agenda');
      const folha = await abrirCriar(page, 'Evento pessoal');
      return { ...api, folha };
    }
    const cruzamentos = (pedidos: PedidoFalso[]) =>
      doCaminho(pedidos, 'POST', '/agenda/eventos/cruzamentos').map((p) => p.corpo as CruzamentoRequest);

    test('repetição que cruza mostra "Cruza com N horários" e as datas; com o aviso, salvar continua salvando', async ({ page }) => {
      // Só a repetição diária cruza (as três primeiras datas); o horário avulso de 19/10 não.
      const { folha, pedidos, naoTratadas, errosDaPagina } = await abrirNovoEvento(page, (p, route) =>
        json(route, (p.corpo as CruzamentoRequest).repeticao
          ? { quantidade: 3, datas: ['2026-10-20', '2026-10-21', '2026-10-22'], incompleto: false } : SEM_CRUZAMENTO));
      // agenda: criar unificado (23/11): o início já vem preenchido (12:00), então a pergunta pode sair antes de escolher.
      await folha.getByLabel('Título', { exact: true }).fill('Estudo de teste');
      await escolherRepeticao(page, folha, 'Todo dia');

      const resposta = page.waitForResponse(URL_DO_CRUZAMENTO);
      await escolherInicio(page, folha, '09:00');
      await resposta;
      const aviso = folha.getByText('Cruza com 3 horários: 20/10, 21/10 e 22/10. Dá para salvar mesmo assim.', { exact: true });
      await expect(aviso).toBeVisible();
      // A pergunta é a do salvar, sem título, local, descrição nem agenda.
      expect(cruzamentos(pedidos).at(-1)).toEqual({
        eventoId: null, data: HOJE, diaInteiro: false, hora: '09:00', duracaoMinutos: 60, repeticao: { tipo: 'DIARIA' },
      });

      // Sem repetição a API diz zero: o aviso some.
      await escolherRepeticao(page, folha, 'Não se repete');
      await expect(aviso).toHaveCount(0);
      await escolherRepeticao(page, folha, 'Todo dia');
      await expect(aviso).toBeVisible();
      // Dia inteiro não pergunta e não avisa.
      const antes = cruzamentos(pedidos).length;
      await folha.getByRole('switch', { name: 'Dia inteiro' }).click();
      await expect(aviso).toHaveCount(0);
      await folha.getByRole('switch', { name: 'Dia inteiro' }).click();
      await expect(aviso).toBeVisible();
      expect(cruzamentos(pedidos).slice(antes).every((c) => !c.diaInteiro)).toBe(true);

      // O aviso não trava: "Salvar" salva direto, sem pergunta nem espera.
      await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(folha).toBeHidden();
      expect(doCaminho(pedidos, 'POST', '/agenda/eventos').map((p) => (p.corpo as EventoRequest).repeticao)).toEqual([{ tipo: 'DIARIA' }]);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('"incompleto" diz que pode haver mais', async ({ page }) => {
      const { folha } = await abrirNovoEvento(page, {
        corpo: { quantidade: 400, datas: ['2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-26'], incompleto: true },
      });
      await escolherInicio(page, folha, '09:00');
      await escolherRepeticao(page, folha, DIAS_UTEIS);
      await expect(folha.getByText(
        'Cruza com 400 horários, pode haver mais: 20/10, 21/10, 22/10, 23/10, 26/10 e outros. Dá para salvar mesmo assim.', { exact: true },
      )).toBeVisible();
    });

    test('quantidade 0 não mostra aviso', async ({ page }) => {
      const { folha, pedidos } = await abrirNovoEvento(page, { corpo: SEM_CRUZAMENTO });
      const resposta = page.waitForResponse(URL_DO_CRUZAMENTO);
      await escolherInicio(page, folha, '09:00');
      await resposta;
      await expect.poll(() => cruzamentos(pedidos).at(-1)?.hora).toBe('09:00');
      await expect(folha.getByText(AVISO)).toHaveCount(0);
    });

    const falhas: [string, RespostasApi[string]][] = [
      ['falha da rota (503)', erroApi(503, 'Indisponível.', 'INDISPONIVEL')],
      ['sem rede no pedido', (_p, route) => route.abort('internetdisconnected')],
    ];
    for (const [caso, resposta] of falhas) {
      test(`${caso}: sem aviso nem erro, e salvar funciona`, async ({ page }) => {
        const { folha, pedidos, errosDaPagina } = await abrirNovoEvento(page, resposta);
        await folha.getByLabel('Título', { exact: true }).fill('Estudo de teste');
        await escolherRepeticao(page, folha, 'Todo dia');
        const terminou = Promise.race([
          page.waitForEvent('requestfinished', (r) => URL_DO_CRUZAMENTO.test(r.url())),
          page.waitForEvent('requestfailed', (r) => URL_DO_CRUZAMENTO.test(r.url())),
        ]);
        await escolherInicio(page, folha, '09:00');
        await terminou;
        expect(cruzamentos(pedidos).length).toBeGreaterThanOrEqual(1);
        await expect(folha.getByText(AVISO)).toHaveCount(0);
        await expect(folha.getByRole('alert')).toHaveCount(0);
        await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
        await expect(folha).toBeHidden();
        expect(doCaminho(pedidos, 'POST', '/agenda/eventos')).toHaveLength(1);
        await expect(page.getByRole('alert')).toHaveCount(0);
        expect(errosDaPagina).toEqual([]);
      });
    }

    test('na edição vai o id do evento (ele não cruza consigo); o aviso fica e salvar segue', async ({ page }) => {
      const serie: EventoFalso = {
        id: 'ev-serie', agendaId: 'g1', titulo: 'Estudo de teste', hora: '09:00',
        datas: ['2026-10-21', '2026-10-28'], repeticao: { tipo: 'SEMANAL', diasDaSemana: ['WEDNESDAY'], ate: '2026-10-28' }, versao: 0,
      };
      const estado: Estado = { agendas: [agenda('g1', 'Pessoal', 'AZUL')], eventos: [serie], compromissos: [] };
      const { pedidos, naoTratadas } = await abrirAgenda(page, estado, {
        extra: { 'POST /agenda/eventos/cruzamentos': { corpo: { quantidade: 1, datas: ['2026-10-28'], incompleto: false } } },
      });
      await page.goto('/treinador/agenda');
      await page.getByRole('button', { name: /^Abrir evento Estudo/ }).first().click();
      const detalhe = page.getByRole('dialog', { name: 'Resumo do evento', exact: true });
      await detalhe.getByRole('button', { name: 'Editar', exact: true }).click();
      // No detalhe não há pergunta; no formulário, sim, com o id do evento.
      const editar = page.getByRole('dialog', { name: 'Editar evento', exact: true });
      await expect(editar.getByText('Cruza com 1 horário: 28/10. Dá para salvar mesmo assim.', { exact: true })).toBeVisible();
      expect(cruzamentos(pedidos)).toEqual([{
        eventoId: 'ev-serie', data: '2026-10-21', diaInteiro: false, hora: '09:00', duracaoMinutos: 60,
        repeticao: { tipo: 'SEMANAL', diasDaSemana: ['WEDNESDAY'], ate: '2026-10-28' },
      }]);
      await editar.getByLabel('Título', { exact: true }).fill('Estudo só nesta');
      // O editor unificado pergunta o escopo antes dos campos ("Salvar em", padrão "Só este"): salvar vai direto.
      await editar.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(editar).toBeHidden();
      expect(doCaminho(pedidos, 'PUT', '/agenda/eventos/ev-serie')).toHaveLength(1);
      expect(naoTratadas).toEqual([]);
    });
  });
}

// ---------- Nova agenda e Editar agenda: o seletor de cor compartilhado (22/12) ----------

const PRONTAS = ['Azul', 'Índigo', 'Violeta', 'Magenta', 'Turquesa', 'Ardósia', 'Terra', 'Oliva'];
const folhaDaAgenda = (page: Page, titulo = 'Nova agenda') => page.getByRole('dialog', { name: titulo, exact: true });
const coresDaFolha = (page: Page) => page.getByRole('radiogroup', { name: 'Cor da agenda' });
const caixaDaCor = (page: Page) => page.getByRole('dialog', { name: 'Cor personalizada' });

/** Razão de contraste WCAG entre o texto e o fundo do elemento (o fundo do evento de exemplo é sólido). */
const contrasteDoTexto = (alvo: Locator) => alvo.evaluate((caixa) => {
  const canais = (c: string) => c.match(/[\d.]+/g)!.slice(0, 3).map(Number);
  const luz = (c: string) => {
    const [r, g, b] = canais(c).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const texto = [...caixa.querySelectorAll('[dir="auto"]')][0]!;
  const [x, y] = [luz(getComputedStyle(texto).color), luz(getComputedStyle(caixa).backgroundColor)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
});

async function abrirFolhaDeAgendas(page: Page, estado: Estado, largura: number) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 });
  const api = await abrirAgenda(page, estado);
  await page.goto('/treinador/agenda');
  if (largura < 768) await page.getByRole('button', { name: 'Agendas', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Nova agenda', exact: true })).toBeVisible();
  return api;
}

for (const largura of [360, 390, 430, 1280, 1366, 1920, 2560, 3440]) {
  test(`Nova agenda (${largura} px): cor livre de início, motivo do botão, prévia do evento e as oito cores`, async ({ page }) => {
    const estado: Estado = { agendas: [agenda('g1', 'Pessoal', 'AZUL')], eventos: [], compromissos: [] };
    const { pedidos, errosDaPagina, naoTratadas } = await abrirFolhaDeAgendas(page, estado, largura);
    await page.getByRole('button', { name: 'Nova agenda', exact: true }).click();
    const folha = folhaDaAgenda(page);
    const nome = folha.getByRole('textbox', { name: 'Nome da agenda' });
    const criar = folha.getByRole('button', { name: 'Criar agenda', exact: true });
    await expect(nome).toBeVisible();

    // Sem nome: desabilitado, com o motivo escrito na linha dos botões.
    await expect(criar).toBeDisabled();
    const motivo = folha.getByText('Dê um nome à agenda.', { exact: true });
    await expect(motivo).toBeVisible();
    if (largura >= 768) {
      const [m, c] = [(await caixaParada(motivo))!, (await caixaParada(criar))!];
      expect(Math.abs(m.y + m.height / 2 - (c.y + c.height / 2))).toBeLessThan(6);
      expect(m.x + m.width).toBeLessThan(c.x);
    }
    await expect(folha.getByText('Ex.: Pessoal, Estudos.', { exact: true })).toBeVisible();
    await expect(folha.getByText('Só você vê esta agenda e os eventos dela.', { exact: true })).toBeVisible();

    // As oito prontas, com nome; a inicial é a primeira que nenhuma agenda usa (Índigo é dos compromissos, Azul da Pessoal).
    const cores = coresDaFolha(page).getByRole('radio');
    expect(await cores.evaluateAll((rs) => rs.map((r) => r.getAttribute('aria-label')))).toEqual(PRONTAS.map((c) => `Cor: ${c}`));
    await expect(coresDaFolha(page).getByRole('radio', { checked: true })).toHaveCount(1);
    await expect(coresDaFolha(page).getByRole('radio', { name: /^Cor: (Índigo|Azul)$/, checked: true })).toHaveCount(0);
    const topos = await cores.evaluateAll((rs) => rs.map((r) => Math.round(r.getBoundingClientRect().top)));
    if (largura >= 768) expect(new Set(topos).size, 'uma linha só').toBe(1);
    expect(await folha.evaluate((f) => [...f.querySelectorAll('*')].every((e) => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).overflowX !== 'auto'))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // Um foco só: a borda do campo, sem o contorno do navegador por fora.
    await nome.focus();
    expect(await nome.evaluate((e) => { const c = getComputedStyle(e); return { borda: c.borderTopWidth, contorno: c.outlineWidth }; })).toEqual({ borda: '2px', contorno: '0px' });

    // O contador só perto do limite.
    await expect(folha.getByText(/\/40$/)).toHaveCount(0);
    await nome.fill('Agenda com o nome bem comprido 01');
    await expect(folha.getByText('33/40', { exact: true })).toBeVisible();
    await nome.fill('Estudos');
    await expect(motivo).toHaveCount(0);
    const exemplo = folha.getByTestId('evento-de-exemplo');
    await expect(exemplo).toHaveAccessibleName('Prévia do evento: Estudos, 14:00');
    await coresDaFolha(page).getByRole('radio', { name: 'Cor: Magenta', exact: true }).click();
    if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/agenda-nova-${largura}.png` });
    await criar.click();
    await expect(folha).toBeHidden();
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/agenda/agendas').map((p) => p.corpo)).toEqual([{ nome: 'Estudos', cor: 'MAGENTA' }]);
    // A próxima não abre com a cor de nenhuma das que já existem.
    if (largura < 768 && !(await page.getByRole('button', { name: 'Nova agenda', exact: true }).isVisible())) await page.getByRole('button', { name: 'Agendas', exact: true }).click();
    await page.getByRole('button', { name: 'Nova agenda', exact: true }).click();
    await expect(coresDaFolha(page).getByRole('radio', { checked: true })).toHaveCount(1);
    await expect(coresDaFolha(page).getByRole('radio', { name: /^Cor: (Índigo|Azul|Magenta)$/, checked: true })).toHaveCount(0);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`Cor personalizada da agenda (${largura} px): por cima da folha, Esc e voltar fecham só ela, HEX inválido e gravação`, async ({ page }) => {
    const estado: Estado = { agendas: [agenda('g1', 'Pessoal', 'AZUL')], eventos: [], compromissos: [] };
    const { pedidos, errosDaPagina } = await abrirFolhaDeAgendas(page, estado, largura);
    await page.getByRole('button', { name: 'Editar a agenda Pessoal', exact: true }).click();
    const folha = folhaDaAgenda(page, 'Editar agenda');
    await expect(coresDaFolha(page).getByRole('radio', { name: 'Cor: Azul', exact: true })).toBeChecked();
    // Nome igual ao de outra agenda só avisa; o próprio nome, não.
    await expect(folha.getByText('Você já tem uma agenda com esse nome.')).toHaveCount(0);
    const abrirSeletor = () => folha.getByRole('button', { name: /^Cor personalizada/ }).click();

    await abrirSeletor();
    await expect(caixaDaCor(page)).toBeVisible();
    await expect(caixaDaCor(page)).toBeInViewport({ ratio: 1 });
    await expect(caixaDaCor(page).getByText('Nome da tag')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(caixaDaCor(page)).toBeHidden();
    await expect(folha).toBeVisible();
    // Depois da volta que o próprio Esc fez no histórico, o "voltar" do aparelho fecha só a de cima.
    await page.waitForTimeout(300);
    await abrirSeletor();
    await expect(caixaDaCor(page)).toBeVisible();
    await page.waitForTimeout(300);
    await page.goBack();
    await expect(caixaDaCor(page)).toBeHidden();
    await expect(folha).toBeVisible();
    await page.waitForTimeout(300);

    await abrirSeletor();
    const hex = caixaDaCor(page).getByRole('textbox', { name: 'Código HEX' });
    const exemplo = caixaDaCor(page).getByTestId('evento-de-exemplo');
    await expect(exemplo).toHaveAccessibleName('Prévia do evento: Pessoal, 14:00');
    // Texto legível em qualquer cor.
    for (const cor of ['#FFF59D', '#FFFFFF', '#000000', '#1565C0']) {
      await hex.fill(cor);
      await expect(caixaDaCor(page).getByRole('button', { name: `Usar a cor ${cor}` })).toBeEnabled();
      expect(await contrasteDoTexto(exemplo), cor).toBeGreaterThanOrEqual(4.5);
      if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/agenda-cor-${largura}-${cor.slice(1)}.png` });
    }
    // HEX inválido não vira cor.
    await hex.fill('#12');
    await hex.blur();
    await expect(caixaDaCor(page).getByRole('button', { name: /#12$/ })).toHaveCount(0);
    await hex.fill('#FFF59D');
    await caixaDaCor(page).getByRole('button', { name: 'Usar a cor #FFF59D' }).click();
    await expect(caixaDaCor(page)).toBeHidden();
    await expect(folha.getByRole('button', { name: 'Cor personalizada: #FFF59D, escolhida' })).toBeVisible();
    await expect(coresDaFolha(page).getByRole('radio', { checked: true })).toHaveCount(0);
    if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/agenda-editar-personalizada-${largura}.png` });
    await folha.getByRole('button', { name: 'Salvar agenda', exact: true }).click();
    await expect(folha).toBeHidden();
    expect(pedidos.filter((p) => p.metodo === 'PUT').map((p) => p.corpo)).toEqual([{ nome: 'Pessoal', cor: '#FFF59D', versao: 0 }]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('nome igual ao de outra agenda: avisa sem travar o botão e salva assim mesmo (V211)', async ({ page }) => {
  const estado: Estado = { agendas: [agenda('g1', 'Pessoal', 'AZUL')], eventos: [], compromissos: [] };
  await page.setViewportSize({ width: 1280, height: 900 });
  await abrirAgenda(page, estado);
  await page.goto('/treinador/agenda');
  await page.getByRole('button', { name: 'Nova agenda', exact: true }).click();
  const folha = folhaDaAgenda(page);
  await folha.getByRole('textbox', { name: 'Nome da agenda' }).fill(' pessoal ');
  await expect(folha.getByText('Você já tem uma agenda com esse nome.', { exact: true })).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Criar agenda', exact: true })).toBeEnabled();
  await folha.getByRole('button', { name: 'Criar agenda', exact: true }).click();
  await expect(folha).toBeHidden();
  expect(estado.agendas.map((a) => a.nome)).toEqual(['Pessoal', 'pessoal']);
});
