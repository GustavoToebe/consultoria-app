import type { AgendaPessoal, Compromisso, CorDaAgenda, DiaDoResumo, OcorrenciaDeEvento } from '../api/agendaTipos';
import type { RetornoPendente } from '../api/inscricoesTipos';
import type { AtualizacaoDaLista, EventoDoGoogle } from '../api/tipos';
import { agendaExtraDoTipo, chaveDoMembro, type ExtraDaAgenda } from './agendaExtras';
import { COR_DA_AGENDA_PADRAO } from './agendaEvento';
import { ehHex } from './corDaTag';
import { faixaDaRegra } from './datasValidas';
import { dataEmBrasilia, horaEmBrasilia, instanteDeBrasilia, situacaoDoCompromisso, nomesCompletos, nomesDosParticipantes } from './agendaPresencial';
import { diaDaSemanaIso, domingoDaSemana, segundaDaSemana, somarDias } from './formatos';
import { LARGURA_MENU_LATERAL } from '../tema/tokens';
import { AGENDAS_OCULTAS_MAXIMO } from './preferencias';
import { semAcento } from './telas';

export { domingoDaSemana, segundaDaSemana };

/**
 * Regra pura do calendário da Agenda (visões Dia, Semana, Mês, Ano e Lista, mini calendário, grade de horários e mescla das três
 * fontes: compromissos com aluno, eventos pessoais e atualizações). Sem React e sem `new Date()` com o fuso do aparelho:
 * tudo é data civil de Brasília em texto `AAAA-MM-DD` e instante ISO; o "hoje" e o "agora" chegam por parâmetro. A semana é
 * de segunda a domingo (P1/P2). Quem expande a repetição dos eventos é a API; o app nunca expande.
 */

// ---- Datas ----

/** A API aceita datas de evento entre estes anos (`RecorrenciaDeEvento`). */
export const ANO_MINIMO = 2000;
export const ANO_MAXIMO = 2100;

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'] as const;
export const MESES_CURTOS = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'] as const;
/** Segunda a domingo, como o cabeçalho do Mês e do mini calendário. */
export const DIAS_DA_SEMANA_CURTOS = ['seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.', 'dom.'] as const;
export const DIAS_DA_SEMANA_POR_EXTENSO = ['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo'] as const;

const doisDigitos = (n: number) => String(n).padStart(2, '0');
const isoDe = (ano: number, mes: number, dia: number) => `${String(ano).padStart(4, '0')}-${doisDigitos(mes)}-${doisDigitos(dia)}`;
const partes = (iso: string) => iso.split('-').map(Number) as [number, number, number];
const diasNoMes = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();

/** `AAAA-MM-DD` que existe de verdade (31/02 não) e que a API aceita (anos 2000 a 2100). */
export function ehDataDoCalendario(valor: unknown): valor is string {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const [a, m, d] = partes(valor);
  return a >= ANO_MINIMO && a <= ANO_MAXIMO && m >= 1 && m <= 12 && d >= 1 && d <= diasNoMes(a, m);
}

export const primeiroDiaDoMes = (iso: string): string => `${iso.slice(0, 7)}-01`;

/** Soma meses e leva o dia junto, limitado ao último do mês de chegada (31/03 → 28/02). */
export function somarMeses(iso: string, meses: number): string {
  const [a, m, d] = partes(iso);
  const indice = a * 12 + (m - 1) + meses;
  const ano = Math.floor(indice / 12);
  const mes = (indice % 12) + 1;
  return isoDe(ano, mes, Math.min(d, diasNoMes(ano, mes)));
}

/** Soma anos (29/02 vira 28/02 em ano que não é bissexto). */
export const somarAnos = (iso: string, anos: number): string => somarMeses(iso, anos * 12);

/** Os dias de `de` a `ate`, inclusive. */
export function diasDoPeriodo(de: string, ate: string): string[] {
  const dias: string[] = [];
  for (let d = de; d <= ate; d = somarDias(d, 1)) dias.push(d);
  return dias;
}

// ---- Visões, endereço e navegação ----

/** `lista` = os próximos itens a partir da data, agrupados por dia, sem fim (uso rápido, 22/12). */
export type VisaoDoCalendario = 'dia' | 'semana' | 'mes' | 'ano' | 'lista';
export const VISOES_DO_CALENDARIO: readonly VisaoDoCalendario[] = ['dia', 'semana', 'mes', 'ano', 'lista'];
export const ROTULOS_DAS_VISOES: Record<VisaoDoCalendario, string> = { dia: 'Dia', semana: 'Semana', mes: 'Mês', ano: 'Ano', lista: 'Lista' };
const VISAO_DA_TECLA: Record<string, VisaoDoCalendario> = { d: 'dia', s: 'semana', m: 'mes', a: 'ano', l: 'lista' };

/** Os atalhos de teclado da web, na ordem da janela que o "?" abre. */
export const ATALHOS_DA_AGENDA: readonly { teclas: readonly string[]; acao: string }[] = [
  ...Object.entries(VISAO_DA_TECLA).map(([tecla, visao]) => ({ teclas: [tecla.toUpperCase()], acao: `Ver ${ROTULOS_DAS_VISOES[visao].toLowerCase()}` })),
  { teclas: ['T'], acao: 'Ir para hoje' },
  { teclas: ['←', '→'], acao: 'Período anterior e próximo' },
  { teclas: ['C'], acao: 'Criar' },
  { teclas: ['?'], acao: 'Mostrar os atalhos' },
];

export type AcaoDoAtalho = { tipo: 'visao'; visao: VisaoDoCalendario } | { tipo: 'andar'; sentido: 1 | -1 } | { tipo: 'hoje' | 'criar' | 'ajuda' };

export interface ContextoDoAtalho {
  ctrl?: boolean;
  alt?: boolean;
  meta?: boolean;
  /** O foco está num campo de digitar (input, textarea, select ou conteúdo editável). */
  emCampo?: boolean;
  /** Há uma `Folha` ou um menu aberto por cima da agenda. */
  sobreposto?: boolean;
  /** O foco está em algo que já usa as setas (segmento, abas, menu): ← e → são dele. */
  setasOcupadas?: boolean;
}

/**
 * O que uma tecla faz na Agenda ({@link ATALHOS_DA_AGENDA}), ou `null` quando ela não é atalho ou não vale agora: com Ctrl, Alt
 * ou Meta (o atalho do navegador vence), com o foco num campo ou com algo aberto por cima. Maiúscula vale igual (Caps Lock).
 */
export function acaoDoAtalho(tecla: string, contexto: ContextoDoAtalho = {}): AcaoDoAtalho | null {
  if (contexto.ctrl || contexto.alt || contexto.meta || contexto.emCampo || contexto.sobreposto) return null;
  if (tecla === 'ArrowLeft' || tecla === 'ArrowRight') return contexto.setasOcupadas ? null : { tipo: 'andar', sentido: tecla === 'ArrowLeft' ? -1 : 1 };
  const t = tecla.toLowerCase();
  if (Object.hasOwn(VISAO_DA_TECLA, t)) return { tipo: 'visao', visao: VISAO_DA_TECLA[t] };
  return t === 't' ? { tipo: 'hoje' } : t === 'c' ? { tipo: 'criar' } : t === '?' ? { tipo: 'ajuda' } : null;
}

/** Janelas da API: a listagem de compromissos e de eventos aceita até 62 dias; o resumo e as atualizações, até 366. */
export const JANELA_DA_LISTAGEM = 62;
export const JANELA_DO_RESUMO = 366;
/** O Mês mostra sempre 6 semanas (42 dias), que cabem na janela da listagem. */
export const DIAS_DO_MES_NA_GRADE = 42;

const primeiro = (v: string | readonly string[] | null | undefined) => (Array.isArray(v) ? v[0] : v) as string | null | undefined;

/** `visao` do endereço; ausente ou desconhecida = o padrão (D16). */
export function lerVisaoDoCalendario(valor: string | readonly string[] | null | undefined, padrao: VisaoDoCalendario = 'semana'): VisaoDoCalendario {
  const v = primeiro(valor);
  return VISOES_DO_CALENDARIO.find((x) => x === v) ?? padrao;
}

/** `data` do endereço; ausente, impossível (31/02) ou fora de 2000 a 2100 = hoje. */
export function lerDataDoCalendario(valor: string | readonly string[] | null | undefined, hoje: string): string {
  const v = primeiro(valor);
  return ehDataDoCalendario(v) ? v : hoje;
}

/** Visão e data do endereço, já validadas, com padrão seguro para qualquer valor inválido. */
export function lerEnderecoDoCalendario(params: { visao?: string | readonly string[] | null; data?: string | readonly string[] | null }, hoje: string,
  larguraDaJanela: number): { visao: VisaoDoCalendario; data: string } {
  return { visao: lerVisaoDoCalendario(params.visao, visaoPadrao(larguraDaJanela)), data: lerDataDoCalendario(params.data, hoje) };
}

/** Visão de quem abre a tela sem `visao` no endereço: a Lista no celular ({@link agendaNoCelular}), a Semana no PC. */
export function visaoPadrao(larguraDaJanela: number): VisaoDoCalendario {
  return agendaNoCelular(larguraDaJanela) ? 'lista' : 'semana';
}

/**
 * A Agenda está no "celular": a **janela** é mais estreita que `LARGURA_MENU_LATERAL` (768), onde o app usa a barra de baixo,
 * como no resto do app. Até 30/10 o corte era 760 px de **conteúdo**: com o menu lateral aberto (janela de 1024 a 1031 px) o
 * conteúdo ficava com 752 a 759 px e o PC caía na lista do celular, enquanto em 1023 (menu só de ícones) via a grade.
 */
export function agendaNoCelular(larguraDaJanela: number): boolean {
  return larguraDaJanela < LARGURA_MENU_LATERAL;
}

export type ModoDaVisao = 'grade' | 'lista' | 'mes' | 'mesCompacto' | 'ano' | 'proximos';

/** Como a visão se desenha na janela dada: Dia e Semana em grade de horários no PC e em lista por dia no celular. */
export function modoDaVisao(visao: VisaoDoCalendario, larguraDaJanela: number): ModoDaVisao {
  const celular = agendaNoCelular(larguraDaJanela);
  if (visao === 'ano') return 'ano';
  if (visao === 'lista') return 'proximos';
  if (visao === 'mes') return celular ? 'mesCompacto' : 'mes';
  return celular ? 'lista' : 'grade';
}

/**
 * O período a buscar de cada visão. Dia: o dia. Semana: segunda a domingo. Mês: 6 semanas (42 dias) a partir da segunda da
 * semana do dia 1, que é exatamente a grade desenhada ({@link celulasDoMes}). Ano: 1/jan a 31/dez, só para o resumo.
 * Lista: da data ao fim da mesma grade do Mês; o que vem depois são as páginas ({@link proximaPaginaDaLista}).
 */
export function periodoDoCalendario(visao: VisaoDoCalendario, data: string): { de: string; ate: string } {
  if (visao === 'dia') return { de: data, ate: data };
  if (visao === 'semana') return { de: segundaDaSemana(data), ate: domingoDaSemana(data) };
  if (visao === 'mes') {
    const de = segundaDaSemana(primeiroDiaDoMes(data));
    return { de, ate: somarDias(de, DIAS_DO_MES_NA_GRADE - 1) };
  }
  if (visao === 'lista') return { de: data, ate: periodoDoCalendario('mes', data).ate };
  const ano = data.slice(0, 4);
  return { de: `${ano}-01-01`, ate: `${ano}-12-31` };
}

export type PeriodoDoCalendario = ReturnType<typeof periodoDoCalendario>;

/**
 * O que se busca na API para a visão (agenda sem piscar, 21/12): Dia, Semana, Mês e Lista usam a mesma janela, a grade de 42 dias do
 * mês da data (a semana e o dia dela sempre cabem), e o Ano, o ano. Trocar entre elas não busca nada.
 */
export const janelaDaBusca = (visao: VisaoDoCalendario, data: string): PeriodoDoCalendario => periodoDoCalendario(visao === 'ano' ? 'ano' : 'mes', data);

/**
 * O pedaço da janela que as fontes com data validada (atualizações e retornos) aceitam: a API recusa com 400 o período que
 * sai de 2000 a hoje + 5 anos, e a grade de janeiro de 2000 e a de dezembro do último ano saem. `null` = nada a pedir.
 */
export function janelaNaFaixa({ de, ate }: PeriodoDoCalendario, hoje?: string): PeriodoDoCalendario | null {
  const { minimo, maximo } = faixaDaRegra('PLANEJAMENTO', hoje);
  const janela = { de: de > minimo ? de : minimo, ate: ate < maximo ? ate : maximo };
  return janela.de <= janela.ate ? janela : null;
}

/** A página da Lista depois de `ate`: até o fim da grade do mês seguinte (a janela que já fica carregada). `null` no fim do calendário. */
export function proximaPaginaDaLista(ate: string): PeriodoDoCalendario | null {
  const de = somarDias(ate, 1);
  return ehDataDoCalendario(de) ? { de, ate: periodoDoCalendario('mes', de).ate } : null;
}

/** A janela anterior e a próxima, que ficam carregadas para as setas; no limite do calendário (2000 a 2100) a de fora não vem. */
export function janelasVizinhas(visao: VisaoDoCalendario, data: string): PeriodoDoCalendario[] {
  const passo = visao === 'ano' ? 'ano' : 'mes';
  return ([-1, 1] as const).map((s) => deslocarCalendario(passo, data, s)).filter((d) => d !== data).map((d) => janelaDaBusca(visao, d));
}

/**
 * Anterior (-1) ou próximo (1) da visão: um dia, uma semana (também na Lista), um mês (o dia limitado ao fim do mês) ou um ano. Quem passaria
 * de 2000 a 2100 fica onde está.
 */
export function deslocarCalendario(visao: VisaoDoCalendario, data: string, sentido: 1 | -1): string {
  const destino = visao === 'dia' ? somarDias(data, sentido) : visao === 'semana' || visao === 'lista' ? somarDias(data, 7 * sentido)
    : visao === 'mes' ? somarMeses(data, sentido) : somarAnos(data, sentido);
  return ehDataDoCalendario(destino) ? destino : data;
}

/** "29 de outubro de 2026", sem o dia da semana. */
export function dataPorExtenso(iso: string): string {
  const [a, m, d] = partes(iso);
  return `${d} de ${MESES[m - 1]} de ${a}`;
}

/** "quinta-feira, 29 de outubro de 2026" (para o leitor de tela e o título do dia). */
export const dataComDiaDaSemana = (iso: string): string => `${DIAS_DA_SEMANA_POR_EXTENSO[diaDaSemanaIso(iso) - 1]}, ${dataPorExtenso(iso)}`;

export const nomeDoMes = (mes: number): string => MESES[mes - 1] ?? '';

/**
 * Título do período em pt-BR, sem `Intl` (a saída muda entre o Jest e o Hermes): Dia "29 de outubro de 2026"; Semana curta,
 * para caber numa linha da barra (agenda: retoques, 23/11): "19–25 out. 2026", entre meses "26 out.–1 nov. 2026", entre anos
 * "28 dez. 2026–3 jan. 2027"; Mês "outubro de 2026"; Ano "2026"; Lista "a partir de 22 dez. 2026".
 */
export function tituloDoCalendario(visao: VisaoDoCalendario, data: string): string {
  if (visao === 'dia') return dataPorExtenso(data);
  if (visao === 'mes') return `${MESES[partes(data)[1] - 1]} de ${partes(data)[0]}`;
  if (visao === 'ano') return String(partes(data)[0]);
  if (visao === 'lista') return `a partir de ${partes(data)[2]} ${MESES_CURTOS[partes(data)[1] - 1]} ${partes(data)[0]}`;
  const { de, ate } = periodoDoCalendario('semana', data);
  const [a1, m1, d1] = partes(de);
  const [a2, m2, d2] = partes(ate);
  if (a1 !== a2) return `${d1} ${MESES_CURTOS[m1 - 1]} ${a1}–${d2} ${MESES_CURTOS[m2 - 1]} ${a2}`;
  if (m1 !== m2) return `${d1} ${MESES_CURTOS[m1 - 1]}–${d2} ${MESES_CURTOS[m2 - 1]} ${a2}`;
  return `${d1}–${d2} ${MESES_CURTOS[m2 - 1]} ${a2}`;
}

// ---- Células do Mês, os 12 meses do Ano e o mini calendário ----

export interface CelulaDoDia {
  data: string;
  /** Número do dia no mês (1 a 31). */
  dia: number;
  /** `false` nos dias da semana de fora do mês (esmaecidos). */
  doMes: boolean;
  hoje: boolean;
  /** É a data aberta no calendário. */
  selecionado: boolean;
  /** Cai no período da visão aberta (a semana, ou o mês na visão Mês) — só no mini calendário. */
  destaque: boolean;
  fimDeSemana: boolean;
}

interface Selecao {
  data?: string;
  destaque?: { de: string; ate: string } | null;
}

/** As 42 células (6 semanas de segunda a domingo) do mês da data, marcando os dias de fora do mês. */
export function celulasDoMes(dataNoMes: string, hoje: string, selecao: Selecao = {}): CelulaDoDia[] {
  const mes = dataNoMes.slice(0, 7);
  const inicio = segundaDaSemana(primeiroDiaDoMes(dataNoMes));
  return diasDoPeriodo(inicio, somarDias(inicio, DIAS_DO_MES_NA_GRADE - 1)).map((data) => ({
    data,
    dia: partes(data)[2],
    doMes: data.slice(0, 7) === mes,
    hoje: data === hoje,
    selecionado: data === selecao.data,
    destaque: !!selecao.destaque && data >= selecao.destaque.de && data <= selecao.destaque.ate,
    fimDeSemana: diaDaSemanaIso(data) >= 6,
  }));
}

/** As mesmas células em 6 linhas de 7 dias. */
export function semanasDoMes(dataNoMes: string, hoje: string, selecao: Selecao = {}): CelulaDoDia[][] {
  const celulas = celulasDoMes(dataNoMes, hoje, selecao);
  return Array.from({ length: 6 }, (_, i) => celulas.slice(i * 7, i * 7 + 7));
}

export interface MesDoAno {
  /** 1 a 12. */
  mes: number;
  nome: string;
  /** `AAAA-MM-01`: para onde o toque no título do mês leva. */
  primeiroDia: string;
  semanas: CelulaDoDia[][];
}

/**
 * Quantos mini meses o Ano põe por linha, dos `cabem` na largura: o maior divisor de 12 (12, 6, 4, 3, 2, 1), para as
 * linhas saírem cheias (6 + 6, 4 + 4 + 4), nunca 8 + 4 nem 5 + 5 + 2 (tela larga: revisão, 24/11).
 */
export function mesesPorLinhaDoAno(cabem: number): number {
  return [12, 6, 4, 3, 2].find((n) => n <= cabem) ?? 1;
}

/**
 * Largura de cada mês do Ano (sem faixa vazia, 08/12): a linha inteira dividida entre os `porLinha` meses, sem sobra à
 * direita (antes cada mês tinha 322 px fixos e o resto da linha ficava vazio). O `- 1` é o da `ui/Grade`: o `onLayout` da
 * web arredonda a largura e o último mês cairia para a linha de baixo.
 */
export const larguraDoMesNoAno = (largura: number, porLinha: number, vao: number): number =>
  Math.floor((largura - 1 - vao * (porLinha - 1)) / Math.max(1, porLinha));

/** Os 12 mini meses do Ano (cada um com as 6 semanas de {@link semanasDoMes}). */
export function mesesDoAno(ano: number, hoje: string, selecao: Selecao = {}): MesDoAno[] {
  return Array.from({ length: 12 }, (_, i) => {
    const primeiroDia = isoDe(ano, i + 1, 1);
    return { mes: i + 1, nome: MESES[i], primeiroDia, semanas: semanasDoMes(primeiroDia, hoje, selecao) };
  });
}

export interface MiniCalendario {
  /** "outubro de 2026". */
  titulo: string;
  cabecalho: readonly string[];
  semanas: CelulaDoDia[][];
  anterior: string;
  proximo: string;
}

/**
 * O mini calendário do painel: o mês de `mesVisivel` (qualquer data dele; as setas do mini mudam só isso) com a data aberta
 * marcada e o período da visão (Dia, Semana ou o mês inteiro) em destaque. No Ano e na Lista, só o dia marcado.
 */
export function miniCalendario(mesVisivel: string, visao: VisaoDoCalendario, data: string, hoje: string): MiniCalendario {
  const destaque = visao === 'dia' || visao === 'semana' ? periodoDoCalendario(visao, data)
    : visao === 'mes' ? { de: primeiroDiaDoMes(data), ate: somarDias(somarMeses(primeiroDiaDoMes(data), 1), -1) } : null;
  const trocar = (sentido: 1 | -1) => {
    const destino = somarMeses(primeiroDiaDoMes(mesVisivel), sentido);
    return ehDataDoCalendario(destino) ? destino : primeiroDiaDoMes(mesVisivel);
  };
  return {
    titulo: tituloDoCalendario('mes', mesVisivel),
    cabecalho: DIAS_DA_SEMANA_CURTOS,
    semanas: semanasDoMes(mesVisivel, hoje, { data, destaque }),
    anterior: trocar(-1),
    proximo: trocar(1),
  };
}

// ---- Agendas: as fixas e as pessoais ----

export const AGENDA_COMPROMISSOS = 'compromissos';
export const AGENDA_ATUALIZACOES = 'atualizacoes';
/** Os retornos marcados com interessados (CRM); não confundir com o compromisso do tipo "Retorno". */
export const AGENDA_RETORNOS = 'retornos';

/** Cor de cada agenda fixa (a pessoal usa a que a pessoa escolheu). */
export const COR_DOS_COMPROMISSOS: CorDaAgenda = 'INDIGO';
export const COR_DAS_ATUALIZACOES: CorDaAgenda = 'ARDOSIA';
export const COR_DOS_RETORNOS: CorDaAgenda = 'VIOLETA';

export interface AgendaDoPainel {
  /** `compromissos`, `atualizacoes`, `retornos` ou o id da agenda pessoal: é o que fica em `agendasOcultas`. */
  chave: string;
  nome: string;
  cor: CorDaAgenda;
  fixa: boolean;
  visivel: boolean;
  /** Só nas pessoais: a `versao` para renomear, recolorir e apagar. */
  versao?: number;
}

/**
 * As agendas do painel lateral, na ordem: as fixas que a permissão deixa ver (compromissos com `AGENDA_LER`; atualizações
 * com `ATUALIZACAO_LER` e `ALUNO_SENSIVEL_LER`; retornos de interessados com `INSCRICAO_LER`) e depois as pessoais, como a API as manda (por nome).
 */
export function agendasDoPainel(pessoais: readonly AgendaPessoal[], ocultas: readonly string[],
  fixas: { compromissos: boolean; atualizacoes: boolean; retornos?: boolean }): AgendaDoPainel[] {
  const escondida = new Set(ocultas);
  const lista: AgendaDoPainel[] = [];
  if (fixas.compromissos) {
    lista.push({ chave: AGENDA_COMPROMISSOS, nome: 'Compromissos com alunos', cor: COR_DOS_COMPROMISSOS, fixa: true, visivel: !escondida.has(AGENDA_COMPROMISSOS) });
  }
  if (fixas.atualizacoes) {
    lista.push({ chave: AGENDA_ATUALIZACOES, nome: 'Atualizações', cor: COR_DAS_ATUALIZACOES, fixa: true, visivel: !escondida.has(AGENDA_ATUALIZACOES) });
  }
  if (fixas.retornos) {
    lista.push({ chave: AGENDA_RETORNOS, nome: 'Retornos de interessados', cor: COR_DOS_RETORNOS, fixa: true, visivel: !escondida.has(AGENDA_RETORNOS) });
  }
  for (const a of pessoais) lista.push({ chave: a.id, nome: a.nome, cor: a.cor, fixa: false, visivel: !escondida.has(a.id), versao: a.versao });
  return lista;
}

/** A chave dos aniversários do Início (o mesmo valor de `AGENDA_ANIVERSARIOS` de `treinador/agenda/itemDaAgenda`). */
const CHAVE_DOS_ANIVERSARIOS = 'aniversarios';

/**
 * A preferência sem os ids de agendas pessoais que não existem mais (apagadas em outro aparelho). Só chamar com a lista de
 * agendas lida com sucesso e **sem gravar** o resultado de volta quando a leitura falhou. As fixas (compromissos,
 * atualizações, retornos e os aniversários do Início) sempre valem.
 */
export function agendasOcultasValidas(ocultas: readonly string[], idsDasPessoais: readonly string[]): string[] {
  const existentes = new Set([AGENDA_COMPROMISSOS, AGENDA_ATUALIZACOES, AGENDA_RETORNOS, CHAVE_DOS_ANIVERSARIOS, ...idsDasPessoais]);
  return ocultas.filter((o) => existentes.has(o) || o.startsWith(chaveDoMembro('')));
}

/** Esconde ou mostra uma agenda (devolve a lista nova; no teto de itens, esconder mais uma não faz nada). */
export function alternarAgendaOculta(ocultas: readonly string[], chave: string, teto = AGENDAS_OCULTAS_MAXIMO): string[] {
  if (ocultas.includes(chave)) return ocultas.filter((o) => o !== chave);
  return ocultas.length >= teto ? [...ocultas] : [...ocultas, chave];
}

export interface EscolhaDeAgendasParaBuscar {
  /** O filtro `agendas` de `GET /agenda/eventos` e do resumo: vazio = todas as minhas. */
  ids: string[];
  /** Nada de evento a mostrar (sem agendas pessoais ou todas escondidas): não buscar eventos e zerar os do resumo. */
  semEventos: boolean;
}

/**
 * Quais agendas pessoais pedir à API. Nenhuma escondida: sem filtro (vazio = todas, inclusive a criada em outra aba). Algumas
 * escondidas: só os ids das visíveis. Todas escondidas ou nenhuma agenda: `semEventos` (a API leria "todas" com a lista vazia,
 * então o app não pede). Chamar só com a lista de agendas lida com sucesso.
 */
export function agendasParaBuscar(pessoais: readonly AgendaPessoal[], ocultas: readonly string[]): EscolhaDeAgendasParaBuscar {
  if (pessoais.length === 0) return { ids: [], semEventos: true };
  const escondida = new Set(ocultas);
  const visiveis = pessoais.filter((a) => !escondida.has(a.id));
  if (visiveis.length === 0) return { ids: [], semEventos: true };
  return { ids: visiveis.length === pessoais.length ? [] : visiveis.map((a) => a.id), semEventos: false };
}

// ---- Itens do calendário (a mescla das fontes) ----

/** `GOOGLE`: das outras agendas do Google da pessoa, só leitura (o evento que nasceu na agenda "Overtraining" é `EVENTO`). */
export type OrigemDoItem = 'COMPROMISSO' | 'EVENTO' | 'ATUALIZACAO' | 'RETORNO_INTERESSADO' | 'EXTRA' | 'GOOGLE';

/** O dado original do item, para a tela abrir a folha ou a rota da fonte sem buscar de novo. */
export type FonteDoItem =
  | { origem: 'COMPROMISSO'; compromisso: Compromisso }
  | { origem: 'EVENTO'; ocorrencia: OcorrenciaDeEvento }
  | { origem: 'ATUALIZACAO'; atualizacao: AtualizacaoDaLista }
  | { origem: 'RETORNO_INTERESSADO'; retorno: RetornoPendente }
  | { origem: 'EXTRA'; extra: ExtraDaAgenda }
  | { origem: 'GOOGLE'; evento: EventoDoGoogle };

/**
 * Um item na agenda, qualquer que seja a fonte. `inicio`/`fim` são instantes ISO (o dia inteiro e a atualização ocupam o
 * dia de Brasília, do começo ao começo do seguinte); `data`/`dataFim` são o primeiro e o último dia que ele toca.
 */
export interface ItemDoCalendario {
  /** Estável e único: `compromisso:<id>`, `evento:<eventoId>:<dataOriginal>`, `atualizacao:<id>` (sem linha: a pasta ou o aluno), `retorno:<id>`. */
  chave: string;
  origem: OrigemDoItem;
  /** Id do compromisso ou do evento (a regra); o da atualização, nulo quando a pasta vencida ainda não tem linha. */
  refId: string | null;
  /** O compromisso, a ocorrência ou a atualização como vieram da API (a folha de compromisso precisa de participantes e `versao`). */
  fonte: FonteDoItem;
  /** `dataOriginal` da ocorrência do evento (a chave de `?ocorrencia=`); nulo nas outras fontes. */
  ocorrencia: string | null;
  /** `compromissos`, `atualizacoes`, `retornos` ou o id da agenda pessoal. */
  agendaId: string;
  cor: CorDaAgenda;
  /** Nomes dos alunos (compromisso), título (evento) ou nome do aluno (atualização). */
  titulo: string;
  local: string | null;
  inicio: string;
  fim: string;
  diaInteiro: boolean;
  data: string;
  dataFim: string;
  recorrente: boolean;
  /** Compromisso cancelado: aparece esmaecido e nunca conta no conflito. */
  cancelado: boolean;
  /** Com "cor por pessoa": de quem é o compromisso (vai no nome acessível, para não depender só da cor). */
  doResponsavel?: string | null;
  /** Está na agenda "Overtraining" do Google (`marcarDoGoogle`). `SO_LA`: evento criado lá que só se edita no Google. */
  google?: 'SINCRONIZADO' | 'SO_LA';
}

const diaDoFim = (fim: string) => dataEmBrasilia(new Date(Date.parse(fim) - 1));

/** O nome inteiro para o rótulo ao passar o mouse ou focar: o compromisso lista todos os alunos (o título abrevia). */
export const tituloCompleto = (item: ItemDoCalendario): string => (item.fonte.origem === 'COMPROMISSO' ? nomesCompletos(item.fonte.compromisso) : item.titulo);

export function itemDeCompromisso(c: Compromisso): ItemDoCalendario {
  return {
    chave: `compromisso:${c.id}`, origem: 'COMPROMISSO', refId: c.id, fonte: { origem: 'COMPROMISSO', compromisso: c }, ocorrencia: null, agendaId: AGENDA_COMPROMISSOS,
    cor: COR_DOS_COMPROMISSOS, titulo: nomesDosParticipantes(c), local: c.local, inicio: c.inicio, fim: c.fim, diaInteiro: false,
    data: dataEmBrasilia(c.inicio), dataFim: diaDoFim(c.fim), recorrente: !!c.serieId, cancelado: situacaoDoCompromisso(c) === 'CANCELADO',
  };
}

/**
 * `agendas` dá a cor; evento de agenda desconhecida (a lista não carregou ou a agenda acabou de ser apagada) usa a cor da
 * agenda pessoal padrão, não o cinza das atualizações.
 */
export function itemDeEvento(o: OcorrenciaDeEvento, agendas: readonly Pick<AgendaPessoal, 'id' | 'cor'>[] = []): ItemDoCalendario {
  return {
    chave: `evento:${o.eventoId}:${o.dataOriginal}`, origem: 'EVENTO', refId: o.eventoId, fonte: { origem: 'EVENTO', ocorrencia: o }, ocorrencia: o.dataOriginal, agendaId: o.agendaId,
    cor: agendas.find((a) => a.id === o.agendaId)?.cor ?? COR_DA_AGENDA_PADRAO, titulo: o.titulo, local: o.local, inicio: o.inicio, fim: o.fim,
    diaInteiro: o.diaInteiro, data: dataEmBrasilia(o.inicio), dataFim: diaDoFim(o.fim), recorrente: o.recorrente, cancelado: false,
  };
}

/** A data civil da atualização (a API pode mandar com hora); `null` sem data válida. */
export function dataDaAtualizacao(a: Pick<AtualizacaoDaLista, 'dataAtualizacao'>): string | null {
  const data = a.dataAtualizacao?.slice(0, 10);
  return ehDataDoCalendario(data) ? data : null;
}

/** A atualização vira um item de dia inteiro no dia do prazo; sem data, `null` (a tela a mostra em "Sem data"). */
export function itemDeAtualizacao(a: AtualizacaoDaLista): ItemDoCalendario | null {
  const data = dataDaAtualizacao(a);
  if (!data) return null;
  // Pasta vencida sem linha ainda não tem `id`: o `refId` fica nulo e a chave cai na pasta (ou no aluno).
  return {
    chave: `atualizacao:${a.id ?? a.pastaId ?? a.alunoId}`, origem: 'ATUALIZACAO', refId: a.id, fonte: { origem: 'ATUALIZACAO', atualizacao: a }, ocorrencia: null, agendaId: AGENDA_ATUALIZACOES, cor: COR_DAS_ATUALIZACOES,
    titulo: a.nomeAluno ?? 'Aluno', local: null, inicio: instanteDeBrasilia(data, '00:00'), fim: instanteDeBrasilia(somarDias(data, 1), '00:00'),
    diaInteiro: true, data, dataFim: data, recorrente: false, cancelado: false,
  };
}

/** As atualizações sem data válida, para o grupo "Sem data". */
export const atualizacoesSemData = (lista: readonly AtualizacaoDaLista[]): AtualizacaoDaLista[] => lista.filter((a) => !dataDaAtualizacao(a));

/** O retorno marcado com um interessado: item de dia inteiro no dia dele (atrasado, continua no dia em que venceu). */
export function itemDeRetorno(r: RetornoPendente): ItemDoCalendario {
  return {
    chave: `retorno:${r.id}`, origem: 'RETORNO_INTERESSADO', refId: r.id, fonte: { origem: 'RETORNO_INTERESSADO', retorno: r }, ocorrencia: null, agendaId: AGENDA_RETORNOS,
    cor: COR_DOS_RETORNOS, titulo: `Retorno: ${r.inscricaoNome}`, local: null, inicio: instanteDeBrasilia(r.data, '00:00'), fim: instanteDeBrasilia(somarDias(r.data, 1), '00:00'),
    diaInteiro: true, data: r.data, dataFim: r.data, recorrente: false, cancelado: false,
  };
}

/** O título na coluna estreita da grade e do Mês: no retorno só o nome (com "Retorno: " na frente, o nome era cortado; o ícone e a cor dizem o tipo). */
export const tituloCurto = (i: ItemDoCalendario): string => (i.fonte.origem === 'RETORNO_INTERESSADO' ? i.fonte.retorno.inscricaoNome : i.titulo);

const PREFIXO_DO_EXTRA: Partial<Record<ExtraDaAgenda['tipo'], string>> = { COBRANCA: 'Cobrança: ', CONTRATO: 'Fim de contrato: ' };

/** Um dia de agenda extra como item de dia inteiro, só de leitura; `n` separa dois iguais no mesmo dia. */
export function itemExtra(e: ExtraDaAgenda, n = 0): ItemDoCalendario {
  const agenda = agendaExtraDoTipo(e.tipo);
  return {
    chave: `extra:${e.tipo}:${e.alunoId ?? e.nome}:${e.data}:${n}`, origem: 'EXTRA', refId: null, fonte: { origem: 'EXTRA', extra: e }, ocorrencia: null, agendaId: agenda.chave,
    cor: agenda.cor, titulo: `${PREFIXO_DO_EXTRA[e.tipo] ?? ''}${e.nome}`, local: null, inicio: instanteDeBrasilia(e.data, '00:00'), fim: instanteDeBrasilia(somarDias(e.data, 1), '00:00'),
    diaInteiro: true, data: e.data, dataFim: e.data, recorrente: false, cancelado: false,
  };
}

/** O `agendaId` de tudo o que vem das outras agendas do Google (escolhidas na tela do Google, não no painel). */
const AGENDA_DO_GOOGLE = 'google';

/**
 * Os compromissos das outras agendas do Google. A API não manda id: a chave sai do horário, com um número para os que caem no
 * mesmo, e nunca leva o título nem o nome da agenda (ela vai para o DOM). O mesmo evento em duas janelas tem a mesma chave.
 */
export function itensDoGoogle(eventos: readonly EventoDoGoogle[]): ItemDoCalendario[] {
  const noHorario = new Map<string, number>();
  return eventos.map((e) => {
    const horario = `${e.inicio}:${e.fim}`;
    const n = noHorario.get(horario) ?? 0;
    noHorario.set(horario, n + 1);
    const inicio = e.diaInteiro ? instanteDeBrasilia(e.inicio, '00:00') : e.inicio;
    const fim = e.diaInteiro ? instanteDeBrasilia(e.fim, '00:00') : e.fim;
    const [data, ultimo] = [dataEmBrasilia(inicio), diaDoFim(fim)];
    return {
      chave: `google:${horario}:${n}`, origem: 'GOOGLE', refId: null, fonte: { origem: 'GOOGLE', evento: e }, ocorrencia: null, agendaId: AGENDA_DO_GOOGLE,
      cor: e.cor && ehHex(e.cor) ? e.cor : 'ARDOSIA', titulo: e.titulo?.trim() || 'Sem título', local: null, inicio, fim,
      // Evento sem duração (à 0h, o fim menos um instante seria a véspera): fica no dia dele.
      diaInteiro: e.diaInteiro, data, dataFim: ultimo < data ? data : ultimo, recorrente: false, cancelado: false,
    };
  });
}

/** Por dia, dia inteiro primeiro, depois por horário (quem começou antes vem antes), fim, título e chave. */
export function compararItensDoCalendario(a: ItemDoCalendario, b: ItemDoCalendario): number {
  return a.data.localeCompare(b.data) || Number(b.diaInteiro) - Number(a.diaInteiro) || Date.parse(a.inicio) - Date.parse(b.inicio)
    || Date.parse(a.fim) - Date.parse(b.fim) || a.titulo.localeCompare(b.titulo, 'pt-BR') || a.chave.localeCompare(b.chave);
}

/** Tira os itens das agendas escondidas. */
export const filtrarAgendasOcultas = (itens: readonly ItemDoCalendario[], ocultas: readonly string[]): ItemDoCalendario[] =>
  ocultas.length ? itens.filter((i) => !ocultas.includes(i.agendaId)) : [...itens];

interface Fontes {
  compromissos?: readonly Compromisso[];
  eventos?: readonly OcorrenciaDeEvento[];
  atualizacoes?: readonly AtualizacaoDaLista[];
  retornos?: readonly RetornoPendente[];
  agendas?: readonly AgendaPessoal[];
  ocultas?: readonly string[];
  /** Só das agendas extras ligadas (quem chama escolhe). */
  extras?: readonly ExtraDaAgenda[];
  /** Das outras agendas do Google, com a opção ligada. */
  doGoogle?: readonly EventoDoGoogle[];
  /** Visão da equipe: a cor de cada responsável; quem está em `ocultas` como `membro:<id>` sai. */
  coresDosResponsaveis?: ReadonlyMap<string, CorDaAgenda> | null;
}

/** Junta as fontes num só tipo, tira as agendas escondidas e ordena ({@link compararItensDoCalendario}). */
export function mesclarItens(f: Fontes): ItemDoCalendario[] {
  const cores = f.coresDosResponsaveis;
  const compromissos = !cores ? (f.compromissos ?? []).map(itemDeCompromisso) : (f.compromissos ?? [])
    .filter((c) => !f.ocultas?.includes(chaveDoMembro(c.responsavelId ?? '')))
    .map((c) => ({ ...itemDeCompromisso(c), cor: cores.get(c.responsavelId ?? '') ?? COR_DOS_COMPROMISSOS, doResponsavel: c.responsavelNome }));
  const itens: ItemDoCalendario[] = [
    ...compromissos,
    ...(f.extras ?? []).map(itemExtra),
    ...(f.eventos ?? []).map((o) => itemDeEvento(o, f.agendas)),
    ...(f.atualizacoes ?? []).flatMap((a) => itemDeAtualizacao(a) ?? []),
    ...(f.retornos ?? []).map(itemDeRetorno),
    ...itensDoGoogle(f.doGoogle ?? []),
  ];
  return filtrarAgendasOcultas(itens, f.ocultas ?? []).sort(compararItensDoCalendario);
}

/** Os dias que o item toca (um compromisso de 23:30 de 60 min toca dois). */
export const diasDoItem = (i: Pick<ItemDoCalendario, 'data' | 'dataFim'>): string[] => diasDoPeriodo(i.data, i.dataFim);

/** Só os itens que tocam algum dia de `de` a `ate`. */
export const itensDoPeriodo = (itens: readonly ItemDoCalendario[], de: string, ate: string): ItemDoCalendario[] =>
  itens.filter((i) => i.data <= ate && i.dataFim >= de);

/** Quanto a busca alcança para cada lado de hoje: seis meses (a API aceita até 366 dias com `busca`). */
const DIAS_DA_BUSCA = 182;
/** Com menos letras que isto a busca não sai (uma letra acha quase tudo). */
export const LETRAS_DA_BUSCA = 2;
export const periodoDaPesquisa = (hoje: string): PeriodoDoCalendario => ({ de: somarDias(hoje, -DIAS_DA_BUSCA), ate: somarDias(hoje, DIAS_DA_BUSCA) });

/** A atualização não tem busca na API: o nome do aluno é conferido aqui, sem acento. */
export const atualizacoesDaBusca = (lista: readonly AtualizacaoDaLista[], busca: string): AtualizacaoDaLista[] =>
  lista.filter((a) => semAcento(a.nomeAluno ?? '').includes(semAcento(busca)));

/** O retorno também: o nome do interessado ou o que ficou combinado. */
export const retornosDaBusca = (lista: readonly RetornoPendente[], busca: string): RetornoPendente[] =>
  lista.filter((r) => semAcento(`${r.inscricaoNome} ${r.descricao}`).includes(semAcento(busca)));

/** O achado da busca por dia: o que vem (o mais perto primeiro) e o que passou (o mais recente primeiro). Cada item uma vez, no dia em que começa. */
export function resultadoDaBusca(itens: readonly ItemDoCalendario[], hoje: string): { proximos: ItemDoCalendario[]; anteriores: ItemDoCalendario[] } {
  const emOrdem = [...itens].sort((a, b) => a.data.localeCompare(b.data) || compararItensDoCalendario(a, b));
  return { proximos: emOrdem.filter((i) => i.dataFim >= hoje), anteriores: emOrdem.filter((i) => i.dataFim < hoje).reverse() };
}

/** Agrupa pelo dia do começo, na ordem em que os itens vêm. */
export function agruparPeloComeco(itens: readonly ItemDoCalendario[]): DiaDoCalendario[] {
  const dias = new Map<string, ItemDoCalendario[]>();
  for (const i of itens) dias.set(i.data, [...(dias.get(i.data) ?? []), i]);
  return [...dias].map(([data, doDia]) => ({ data, itens: [...doDia].sort(compararItensDoCalendario) }));
}

/** Os horários em que a pessoa já está ocupada: os compromissos dela de pé e os eventos com hora. */
export const horariosOcupados = (itens: readonly ItemDoCalendario[], usuarioId: string | null): { inicio: string; fim: string }[] =>
  itens.filter((i) => !i.diaInteiro && !i.cancelado && (i.fonte.origem === 'EVENTO' || (i.fonte.origem === 'COMPROMISSO' && i.fonte.compromisso.responsavelId === usuarioId)));

export interface DiaDoCalendario {
  data: string;
  /** Os itens que tocam o dia: dia inteiro primeiro, depois por horário. */
  itens: ItemDoCalendario[];
}

/** Todos os dias de `de` a `ate` (o vazio também), cada um com os itens que o tocam. */
export function agruparPorDia(itens: readonly ItemDoCalendario[], de: string, ate: string): DiaDoCalendario[] {
  const dias = new Map<string, ItemDoCalendario[]>(diasDoPeriodo(de, ate).map((d) => [d, []]));
  for (const item of [...itens].sort(compararItensDoCalendario)) {
    for (const d of diasDoItem(item)) dias.get(d)?.push(item);
  }
  return [...dias].map(([data, lista]) => ({ data, itens: lista }));
}

/**
 * Os itens que cabem na célula do Mês e quantos ficam para o "+N". Quando sobra exatamente um, ele aparece no lugar do
 * "+1" (o "+1" ocuparia a mesma linha).
 */
export function itensDaCelula<T>(itens: readonly T[], limite: number): { visiveis: T[]; mais: number } {
  if (itens.length <= limite) return { visiveis: [...itens], mais: 0 };
  const cabem = Math.max(0, limite - 1);
  return { visiveis: itens.slice(0, cabem), mais: itens.length - cabem };
}

/**
 * A hora (HH:MM) de um ponto da grade, arredondada para baixo ao passo (30 min): o clique num horário vazio abre o
 * compromisso novo já com ela (F13; o evento novo sai do "Criar"). Fora da grade fica no primeiro ou no último passo do dia.
 */
export function horaDoPontoDaGrade(y: number, alturaPorHora: number, passo = 30): string {
  const minuto = Math.floor(((y / alturaPorHora) * 60) / passo) * passo;
  const limitado = Math.min(Math.max(0, minuto), MINUTOS_DO_DIA - passo);
  return `${doisDigitos(Math.floor(limitado / 60))}:${doisDigitos(limitado % 60)}`;
}

/** Retângulo na janela, em px (o de `measureInWindow`/`getBoundingClientRect`). */
export interface RetanguloNaJanela { x: number; y: number; w: number; h: number }

/**
 * Lugar do resumo do compromisso no PC (F13), em px da janela: ao lado do item, à direita se couber, senão à esquerda; sem
 * espaço dos dois lados (item largo, como a lista do Início), embaixo do item e, se não couber, em cima, para nunca cobrir o
 * item tocado; só quando nada cabe encosta na borda. Na vertical, ao lado, alinhado ao topo do item e puxado para dentro.
 * Resumo mais alto que a janela fica no topo (quem desenha limita a altura e rola).
 */
export function posicaoDoResumo(item: RetanguloNaJanela, resumo: { largura: number; altura: number },
  janela: { largura: number; altura: number }, folga = 16, vao = 8): { esquerda: number; topo: number } {
  const aDireita = item.x + item.w + vao;
  const aEsquerda = item.x - vao - resumo.largura;
  const topoAoLado = Math.max(folga, Math.min(item.y, janela.altura - folga - resumo.altura));
  if (aDireita + resumo.largura <= janela.largura - folga) return { esquerda: aDireita, topo: topoAoLado };
  if (aEsquerda >= folga) return { esquerda: aEsquerda, topo: topoAoLado };
  const embaixo = item.y + item.h + vao;
  const emCima = item.y - vao - resumo.altura;
  const esquerda = Math.max(folga, Math.min(item.x, janela.largura - folga - resumo.largura));
  if (embaixo + resumo.altura <= janela.altura - folga) return { esquerda, topo: embaixo };
  if (emCima >= folga) return { esquerda, topo: emCima };
  return { esquerda: Math.max(folga, janela.largura - folga - resumo.largura), topo: topoAoLado };
}

/** Quantos itens tocam cada dia (dia sem item não aparece). */
export function contagemPorDia(itens: readonly ItemDoCalendario[]): Map<string, number> {
  const contagem = new Map<string, number>();
  for (const item of itens) for (const d of diasDoItem(item)) contagem.set(d, (contagem.get(d) ?? 0) + 1);
  return contagem;
}

// ---- Contagem do Ano ----

export interface ContagemDoDia {
  compromissos: number;
  eventos: number;
  atualizacoes: number;
  /** Retornos de interessados. */
  retornos: number;
  /** Agendas extras ligadas. */
  extras: number;
  total: number;
}

/**
 * A contagem por dia do Ano: o resumo da API (compromissos e eventos) mais as atualizações e os retornos (só os à vista) da lista de 366 dias, sem o que
 * está escondido. A API não tem chave para esconder compromissos nem para "nenhum evento": o app zera aqui. Dia sem nada fica de fora.
 */
export function contagemDoAno(resumo: readonly DiaDoResumo[], atualizacoes: readonly AtualizacaoDaLista[],
  opcoes: { ocultas: readonly string[]; semEventos: boolean }, extras: readonly { data: string }[] = [], retornos: readonly { data: string }[] = []): Map<string, ContagemDoDia> {
  const semCompromissos = opcoes.ocultas.includes(AGENDA_COMPROMISSOS);
  const semAtualizacoes = opcoes.ocultas.includes(AGENDA_ATUALIZACOES);
  const mapa = new Map<string, ContagemDoDia>();
  const dia = (data: string) => {
    let c = mapa.get(data);
    if (!c) { c = { compromissos: 0, eventos: 0, atualizacoes: 0, retornos: 0, extras: 0, total: 0 }; mapa.set(data, c); }
    return c;
  };
  for (const r of resumo) {
    const c = dia(r.data);
    c.compromissos = semCompromissos ? 0 : r.compromissos;
    c.eventos = opcoes.semEventos ? 0 : r.eventos;
  }
  if (!semAtualizacoes) {
    for (const a of atualizacoes) {
      const data = dataDaAtualizacao(a);
      if (data) dia(data).atualizacoes += 1;
    }
  }
  for (const e of extras) dia(e.data).extras += 1;
  for (const r of retornos) dia(r.data).retornos += 1;
  for (const [data, c] of mapa) {
    c.total = c.compromissos + c.eventos + c.atualizacoes + c.retornos + c.extras;
    if (c.total === 0) mapa.delete(data);
  }
  return mapa;
}

// ---- Grade de horários (Dia e Semana no PC) ----

const MINUTOS_DO_DIA = 1440;
const MS_DO_MINUTO = 60_000;
/** Altura mínima de um evento na grade, em px (padrão; a tela pode passar `ALVO_TOQUE`). */
export const ALTURA_MINIMA_DA_GRADE = 24;

export interface OpcoesDaGrade {
  /** Altura de uma hora, em px. */
  alturaPorHora: number;
  /** Altura mínima de cada item (toque); o intervalo mostrado já conta com ela na hora de achar sobrepostos. */
  alturaMinima?: number;
  /** As horas desenhadas (o horário de trabalho, 22/12): `topo` conta a partir de `de`. Sem isto, as 24 horas. */
  horas?: { de: number; ate: number };
}

export interface SegmentoNaGrade {
  /** `<item.chave>@<data>`: único mesmo quando o item é cortado em dois dias. */
  chave: string;
  item: ItemDoCalendario;
  data: string;
  /** Minutos desde 00:00 de Brasília, já cortados no dia (0 a 1440). */
  minutoInicio: number;
  minutoFim: number;
  topo: number;
  altura: number;
  /** Coluna dentro do grupo de sobrepostos (0 a `colunas` - 1). */
  coluna: number;
  colunas: number;
  /** Fração da largura do dia: `esquerda = coluna / colunas`, `largura = 1 / colunas`. */
  esquerda: number;
  largura: number;
  continuaDeOntem: boolean;
  continuaAmanha: boolean;
}

export interface ColunaDoDia {
  data: string;
  /** A faixa de "dia inteiro" do topo (inclui as atualizações), separada da grade. */
  diaInteiro: ItemDoCalendario[];
  segmentos: SegmentoNaGrade[];
}

/** Altura total da grade: as 24 horas, ou só as `horas` desenhadas. */
export const alturaDaGrade = (alturaPorHora: number, horas = 24): number => horas * alturaPorHora;

/** Os rótulos das horas da lateral: "00:00" a "23:00". */
export const ROTULOS_DAS_HORAS: readonly string[] = Array.from({ length: 24 }, (_, h) => `${doisDigitos(h)}:00`);

/** Minutos desde 00:00 de Brasília de um instante (a linha do "agora"). */
export function minutoDoDiaEmBrasilia(instante: string | Date): number {
  const [h, m] = horaEmBrasilia(instante).split(':').map(Number);
  return h * 60 + m;
}

/** Posição de um minuto do dia na grade, em px. */
export const posicaoDoMinuto = (minuto: number, alturaPorHora: number): number => (minuto / 60) * alturaPorHora;

/**
 * Onde cada item do dia fica na grade. Dia inteiro vai para a faixa do topo. Item com horário é cortado no dia (o que
 * atravessa a meia-noite tem um pedaço em cada dia). Sobrepostos formam grupos conectados que dividem a largura, como no
 * Google Agenda: dentro do grupo cada item ocupa a primeira coluna livre. O grupo é achado nos intervalos **mostrados**
 * (com a altura mínima), para um item curto nunca se pintar por cima do vizinho.
 */
export function colunaDoDia(itens: readonly ItemDoCalendario[], data: string, opcoes: OpcoesDaGrade): ColunaDoDia {
  const minima = opcoes.alturaMinima ?? ALTURA_MINIMA_DA_GRADE;
  const { de, ate } = opcoes.horas ?? { de: 0, ate: 24 };
  const totalPx = alturaDaGrade(opcoes.alturaPorHora, ate - de);
  const inicioDoDia = Date.parse(instanteDeBrasilia(data, '00:00'));
  const fimDoDia = inicioDoDia + MINUTOS_DO_DIA * MS_DO_MINUTO;
  const diaInteiro: ItemDoCalendario[] = [];
  const brutos: Omit<SegmentoNaGrade, 'coluna' | 'colunas' | 'esquerda' | 'largura'>[] = [];
  for (const item of [...itens].sort(compararItensDoCalendario)) {
    if (item.diaInteiro) {
      if (item.data <= data && data <= item.dataFim) diaInteiro.push(item);
      continue;
    }
    const ini = Date.parse(item.inicio);
    const fim = Date.parse(item.fim);
    if (ini >= fimDoDia || fim <= inicioDoDia) continue;
    const minutoInicio = Math.max(0, (ini - inicioDoDia) / MS_DO_MINUTO);
    const minutoFim = Math.min(MINUTOS_DO_DIA, (fim - inicioDoDia) / MS_DO_MINUTO);
    // Todo nas horas recolhidas: não desenha (a faixa delas avisa). Em parte: só o pedaço à vista.
    if ((minutoInicio < de * 60 && minutoFim <= de * 60) || minutoInicio >= ate * 60) continue;
    const visivelDe = Math.max(minutoInicio, de * 60);
    const altura = Math.max(posicaoDoMinuto(Math.min(minutoFim, ate * 60) - visivelDe, opcoes.alturaPorHora), minima);
    brutos.push({
      chave: `${item.chave}@${data}`, item, data, minutoInicio, minutoFim, altura,
      topo: Math.min(posicaoDoMinuto(visivelDe - de * 60, opcoes.alturaPorHora), Math.max(0, totalPx - altura)),
      continuaDeOntem: ini < inicioDoDia, continuaAmanha: fim > fimDoDia,
    });
  }
  brutos.sort((a, b) => a.topo - b.topo || b.altura - a.altura || a.chave.localeCompare(b.chave));
  const segmentos: SegmentoNaGrade[] = [];
  let grupo: SegmentoNaGrade[] = [];
  let colunasOcupadasAte: number[] = [];
  let fimDoGrupo = -Infinity;
  const fecharGrupo = () => {
    for (const s of grupo) {
      s.colunas = colunasOcupadasAte.length;
      s.esquerda = s.coluna / s.colunas;
      s.largura = 1 / s.colunas;
    }
    grupo = [];
    colunasOcupadasAte = [];
    fimDoGrupo = -Infinity;
  };
  for (const bruto of brutos) {
    if (grupo.length > 0 && bruto.topo >= fimDoGrupo) fecharGrupo();
    let coluna = colunasOcupadasAte.findIndex((ate) => ate <= bruto.topo);
    if (coluna < 0) {
      coluna = colunasOcupadasAte.length;
      colunasOcupadasAte.push(0);
    }
    colunasOcupadasAte[coluna] = bruto.topo + bruto.altura;
    fimDoGrupo = Math.max(fimDoGrupo, bruto.topo + bruto.altura);
    const segmento: SegmentoNaGrade = { ...bruto, coluna, colunas: 1, esquerda: 0, largura: 1 };
    grupo.push(segmento);
    segmentos.push(segmento);
  }
  fecharGrupo();
  return { data, diaInteiro, segmentos };
}

/** Uma {@link ColunaDoDia} por dia (a Semana tem 7; o Dia, uma). */
export const colunasDaGrade = (itens: readonly ItemDoCalendario[], dias: readonly string[], opcoes: OpcoesDaGrade): ColunaDoDia[] =>
  dias.map((d) => colunaDoDia(itens, d, opcoes));

/** O primeiro e o último minuto ocupados por item com horário nos dias (cortados em cada dia); sem nenhum, `null`. */
export function minutosOcupados(itens: readonly ItemDoCalendario[], dias: readonly string[]): { de: number; ate: number } | null {
  let de = Infinity;
  let ate = -Infinity;
  for (const d of dias) {
    const inicioDoDia = Date.parse(instanteDeBrasilia(d, '00:00'));
    for (const i of itens) {
      if (i.diaInteiro || i.data > d || i.dataFim < d) continue;
      de = Math.min(de, Math.max(0, (Date.parse(i.inicio) - inicioDoDia) / MS_DO_MINUTO));
      ate = Math.max(ate, Math.min(MINUTOS_DO_DIA, (Date.parse(i.fim) - inicioDoDia) / MS_DO_MINUTO));
    }
  }
  return Number.isFinite(de) ? { de, ate } : null;
}

/**
 * Minuto em que a grade abre rolada: `padrao` (o começo do horário de trabalho), ou uma hora antes do primeiro item com
 * horário se ele for mais cedo. A tela pode preferir a hora de agora quando o dia é hoje.
 */
export function minutoInicialDaGrade(itens: readonly ItemDoCalendario[], dias: readonly string[], padrao = 7 * 60): number {
  const ocupados = minutosOcupados(itens, dias);
  return ocupados ? Math.max(0, Math.min(padrao, ocupados.de - 60)) : padrao;
}

/**
 * Para onde o foco vai com a tecla dentro de menus (Criar, Visão): setas dão a volta, Home e End vão às pontas.
 */
export function proximoItemDoMenu(tecla: string, atual: number, total: number): number | null {
  if (total === 0) return null;
  if (tecla === 'ArrowDown') return atual < 0 ? 0 : (atual + 1) % total;
  if (tecla === 'ArrowUp') return atual < 0 ? total - 1 : (atual - 1 + total) % total;
  if (tecla === 'Home') return 0;
  if (tecla === 'End') return total - 1;
  return null;
}
