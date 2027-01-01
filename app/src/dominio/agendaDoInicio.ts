import type { AgendaPessoal, Compromisso, CorDaAgenda, OcorrenciaDeEvento } from '../api/agendaTipos';
import {
  AGENDA_COMPROMISSOS, type AgendaDoPainel, agendasDoPainel, agendasOcultasValidas, compararItensDoCalendario, DIAS_DA_SEMANA_CURTOS,
  DIAS_DA_SEMANA_POR_EXTENSO, domingoDaSemana, itemDeCompromisso, itemDeEvento, type ItemDoCalendario, nomeDoMes, semanasDoMes, somarMeses,
} from './agendaCalendario';
import { COR_DOS_ANIVERSARIOS } from './agendaItem';
import { horaEmBrasilia, nomesDosParticipantes } from './agendaPresencial';
import { type Aniversariante, aniversariantesDosProximosDias, type NascimentoSemAno } from './aniversariosDosAlunos';
import { diaDaSemanaIso, somarDias } from './formatos';
import { textoDoIntervalo } from './horarioDaAgenda';

/**
 * Cartão "Agenda" do Início do treinador (pedido de 21/12): o calendário do mês, com um ponto por agenda em cada dia, e os
 * próximos 30 dias em lista (até {@link LIMITE_DA_LISTA} itens). Junta compromissos, eventos pessoais e aniversariantes e tira
 * as agendas escondidas. Regra pura: o "hoje" (Brasília) chega por parâmetro. O resumo de prazos fica em `resumoDaAgendaDoInicio`.
 */

/** A lista "Próximos" vai de hoje a hoje + 30, sem parar na virada do mês. */
export const DIAS_DOS_PROXIMOS = 30;
/** Itens na lista "Próximos" e no dia tocado; o resto fica na tela Agenda. */
export const LIMITE_DA_LISTA = 5;
/** Pontos num dia do calendário (cores diferentes). */
export const LIMITE_DE_PONTOS = 3;
/** O maior `dias` que `GET /alunos/aniversariantes` aceita (0 a 38; `AniversariantesService.DIAS_MAXIMOS`). */
export const MAXIMO_DE_DIAS_DOS_ANIVERSARIOS = 38;
/** Chave da agenda fixa dos aniversários em `agendasOcultas` (a mesma preferência da tela Agenda). */
export const AGENDA_ANIVERSARIOS = 'aniversarios';
/** A cor da agenda dos aniversários é a do bloco unificado (`dominio/agendaItem`). */
export { COR_DOS_ANIVERSARIOS };
export const FRASE_NADA_MARCADO = `Nada marcado nos próximos ${DIAS_DOS_PROXIMOS} dias`;
export const TITULO_DOS_PROXIMOS = `Próximos ${DIAS_DOS_PROXIMOS} dias`;
/** Antes dos aniversários, quando só há eles. */
export const FRASE_SEM_COMPROMISSO = 'Nenhum compromisso marcado';
export const FRASE_DIA_VAZIO = 'Nada marcado neste dia';

/** O que a grade do mês ("AAAA-MM") mostra: do dia 1 ao domingo da última semana (os dias do mês seguinte, apagados). */
export function periodoDoMesNaGrade(mes: string): { de: string; ate: string } {
  const de = `${mes}-01`;
  return { de, ate: domingoDaSemana(somarDias(somarMeses(de, 1), -1)) };
}

/** Um pedido só serve ao calendário do mês de hoje e aos próximos 30 dias (no máximo 61 dias; a API aceita 62). */
export function periodoDaAgendaDoInicio(hoje: string): { de: string; ate: string } {
  const { de, ate } = periodoDoMesNaGrade(hoje.slice(0, 7));
  const fim = somarDias(hoje, DIAS_DOS_PROXIMOS);
  return { de, ate: ate > fim ? ate : fim };
}

/** Os `dias` que o cartão pede em `GET /alunos/aniversariantes`: de hoje até o fim de {@link periodoDaAgendaDoInicio}. */
export function diasDosAniversariosDaAgenda(hoje: string): number {
  const [a, m, d] = partes(hoje);
  const [fa, fm, fd] = partes(periodoDaAgendaDoInicio(hoje).ate);
  const ate = Math.round((Date.UTC(fa, fm - 1, fd) - Date.UTC(a, m - 1, d)) / 86_400_000);
  return Math.min(MAXIMO_DE_DIAS_DOS_ANIVERSARIOS, ate);
}

export interface AniversarianteDaAgenda extends NascimentoSemAno {
  alunoId: string;
}

interface BaseDoItem {
  /** Única na lista. */
  chave: string;
  /** Primeiro e último dia (AAAA-MM-DD). */
  data: string;
  dataFim: string;
  /** "Maria", "3 alunos", o título do evento ou o nome do aniversariante. */
  titulo: string;
  /** "17:50 – 18:50", "Dia inteiro"; nulo no aniversário. */
  horario: string | null;
  cor: CorDaAgenda;
}

export type ItemDaAgendaDoInicio =
  | (BaseDoItem & { tipo: 'calendario'; item: ItemDoCalendario })
  | (BaseDoItem & { tipo: 'aniversario'; aluno: Aniversariante<AniversarianteDaAgenda> });

export interface DiaDaAgendaDoInicio {
  data: string;
  /** "Hoje", "Amanhã" ou "sex. 25/12". */
  titulo: string;
  /** "sexta-feira, 25 de dezembro" (", hoje" no fim quando é hoje). */
  rotulo: string;
  itens: ItemDaAgendaDoInicio[];
}

/** Um dia da grade do mês. */
export interface DiaDoMesDaAgenda {
  data: string;
  dia: number;
  /** `false` nos dias do mês seguinte, no fim da grade (apagados). */
  doMes: boolean;
  hoje: boolean;
  /** As cores das agendas com algo no dia, sem repetir (até {@link LIMITE_DE_PONTOS}). */
  cores: CorDaAgenda[];
  /** "sexta-feira, 25 de dezembro, 2 itens, hoje". */
  rotulo: string;
}

const doisDigitos = (n: number) => String(n).padStart(2, '0');
const partes = (iso: string) => iso.split('-').map(Number) as [number, number, number];

/** Compromisso: o nome do aluno ou "N alunos" (não tem título nem dia inteiro, A2). */
export function tituloDoCompromisso(c: Pick<Compromisso, 'participantes'>): string {
  return c.participantes.length > 1 ? `${c.participantes.length} alunos` : nomesDosParticipantes(c);
}

/** Início e fim do item com hora (compromisso, evento com hora); `null` no dia inteiro e na atualização. */
export function horasDoItemDoCalendario(item: ItemDoCalendario): { hora: string; horaFim: string | null } | null {
  const f = item.fonte;
  if (f.origem === 'COMPROMISSO') return { hora: f.compromisso.hora, horaFim: f.compromisso.horaFim };
  if (item.diaInteiro) return null;
  if (f.origem === 'GOOGLE') {
    const [hora, horaFim] = [horaEmBrasilia(item.inicio), horaEmBrasilia(item.fim)];
    return { hora, horaFim: item.inicio === item.fim ? null : horaFim };
  }
  if (f.origem !== 'EVENTO' || !f.ocorrencia.hora) return null;
  return { hora: f.ocorrencia.hora, horaFim: f.ocorrencia.horaFim ?? null };
}

/** "17:50 – 18:50" ou "Dia inteiro" (só o evento tem dia inteiro). */
export function horarioDoItemDoCalendario(item: ItemDoCalendario): string {
  const h = horasDoItemDoCalendario(item);
  return h ? textoDoIntervalo(h.hora, h.horaFim) : 'Dia inteiro';
}

function doCalendario(item: ItemDoCalendario): ItemDaAgendaDoInicio {
  const f = item.fonte;
  return {
    tipo: 'calendario', item, chave: item.chave, data: item.data, dataFim: item.dataFim, cor: item.cor, horario: horarioDoItemDoCalendario(item),
    titulo: f.origem === 'COMPROMISSO' ? tituloDoCompromisso(f.compromisso) : item.titulo,
  };
}

/** Aniversário primeiro, depois dia inteiro, depois por horário (a regra da Agenda). */
const ordemNoDia = (i: ItemDaAgendaDoInicio) => (i.tipo === 'aniversario' ? 0 : i.item.diaInteiro ? 1 : 2);

function comparar(a: ItemDaAgendaDoInicio, b: ItemDaAgendaDoInicio): number {
  const porDia = a.data.localeCompare(b.data) || ordemNoDia(a) - ordemNoDia(b);
  if (porDia) return porDia;
  if (a.tipo === 'calendario' && b.tipo === 'calendario') return compararItensDoCalendario(a.item, b.item);
  return a.titulo.localeCompare(b.titulo, 'pt-BR', { sensitivity: 'base' }) || a.chave.localeCompare(b.chave);
}

/** "domingo, 6 de dezembro" (sem o ano). */
export function rotuloDoDiaDaAgenda(data: string): string {
  const [, m, d] = partes(data);
  return `${DIAS_DA_SEMANA_POR_EXTENSO[diaDaSemanaIso(data) - 1]}, ${d} de ${nomeDoMes(m)}`;
}

/** "Hoje", "Amanhã" ou "sex. 25/12". */
export function tituloDoDiaDaAgenda(data: string, hoje: string): string {
  if (data === hoje) return 'Hoje';
  if (data === somarDias(hoje, 1)) return 'Amanhã';
  const [, m, d] = partes(data);
  return `${DIAS_DA_SEMANA_CURTOS[diaDaSemanaIso(data) - 1]} ${doisDigitos(d)}/${doisDigitos(m)}`;
}

export interface FontesDaAgendaDoInicio {
  hoje: string;
  compromissos?: readonly Compromisso[] | null;
  eventos?: readonly OcorrenciaDeEvento[] | null;
  /** A lista de `GET /alunos/aniversariantes?dias=` ({@link diasDosAniversariosDaAgenda}): a janela é refeita aqui. */
  aniversariantes?: readonly AniversarianteDaAgenda[] | null;
  /** As pessoais (dão a cor do evento). */
  agendas?: readonly Pick<AgendaPessoal, 'id' | 'cor'>[] | null;
  /** `agendasOcultas` já validada ({@link ocultasDoInicio}). */
  ocultas?: readonly string[];
}

const novoDia = (data: string, hoje: string): DiaDaAgendaDoInicio => ({
  data, titulo: tituloDoDiaDaAgenda(data, hoje), rotulo: `${rotuloDoDiaDaAgenda(data)}${data === hoje ? ', hoje' : ''}`, itens: [],
});

/** Tudo o que as fontes trouxeram, sem canceladas nem agendas escondidas, em ordem. */
export function itensDaAgendaDoInicio(f: FontesDaAgendaDoInicio): ItemDaAgendaDoInicio[] {
  const { hoje } = f;
  const ocultas = new Set(f.ocultas ?? []);
  const calendario = [
    ...(f.compromissos ?? []).map(itemDeCompromisso),
    ...(f.eventos ?? []).map((o) => itemDeEvento(o, f.agendas ?? [])),
  ].filter((i) => !i.cancelado && !ocultas.has(i.agendaId));
  const aniversarios = ocultas.has(AGENDA_ANIVERSARIOS) ? [] : aniversariantesDosProximosDias(f.aniversariantes ?? [], hoje, diasDosAniversariosDaAgenda(hoje))
    .map((a): ItemDaAgendaDoInicio => {
      const data = somarDias(hoje, a.diasAte);
      return { tipo: 'aniversario', aluno: a, chave: `aniversario:${a.alunoId}`, data, dataFim: data, titulo: a.nome, horario: null, cor: COR_DOS_ANIVERSARIOS };
    });
  return [...calendario.map(doCalendario), ...aniversarios].sort(comparar);
}

/**
 * A lista "Próximos 30 dias": de hoje a hoje + {@link DIAS_DOS_PROXIMOS}, por dia, até `limite` itens; `total` conta todos.
 * `soAniversarios`: há o que listar, mas nenhum compromisso nem evento nos 30 dias (também os que ficaram além do `limite`).
 */
export function proximosDaAgenda(itens: readonly ItemDaAgendaDoInicio[], hoje: string, limite = LIMITE_DA_LISTA): { dias: DiaDaAgendaDoInicio[]; total: number; soAniversarios: boolean } {
  const fim = somarDias(hoje, DIAS_DOS_PROXIMOS);
  // O que começou antes de hoje e ainda não acabou aparece em hoje.
  const todos = itens.filter((i) => i.dataFim >= hoje && i.data <= fim).map((i) => (i.data < hoje ? { ...i, data: hoje } : i)).sort(comparar);
  const dias: DiaDaAgendaDoInicio[] = [];
  for (const item of todos.slice(0, limite)) {
    let dia = dias.at(-1);
    if (dia?.data !== item.data) dias.push(dia = novoDia(item.data, hoje));
    dia.itens.push(item);
  }
  return { dias, total: todos.length, soAniversarios: todos.length > 0 && todos.every((i) => i.tipo === 'aniversario') };
}

/** O dia tocado no calendário (o evento de vários dias aparece em cada um): até `limite` itens; `total` conta todos. */
export function diaDaAgenda(itens: readonly ItemDaAgendaDoInicio[], data: string, hoje: string, limite = LIMITE_DA_LISTA): { dia: DiaDaAgendaDoInicio; total: number } {
  const todos = itens.filter((i) => i.data <= data && i.dataFim >= data);
  return { dia: { ...novoDia(data, hoje), itens: todos.slice(0, limite) }, total: todos.length };
}

/** O dia na tela Agenda, no mesmo Todos/Só os meus. */
export const enderecoDoDiaNaAgenda = (data: string, meus: boolean) => `/treinador/agenda?visao=dia&data=${data}${meus ? '&meus=true' : ''}`;

/** As semanas (segunda a domingo) do mês "AAAA-MM": casa vazia antes do dia 1, dias do mês seguinte apagados no fim. */
export function mesDaAgenda(mes: string, itens: readonly ItemDaAgendaDoInicio[], hoje: string): (DiaDoMesDaAgenda | null)[][] {
  return semanasDoMes(`${mes}-01`, hoje).filter((semana) => semana.some((c) => c.doMes)).map((semana) => semana.map((c) => {
    if (!c.doMes && c.data < `${mes}-01`) return null;
    const { dia, total } = diaDaAgenda(itens, c.data, hoje, Infinity);
    return {
      data: c.data, dia: c.dia, doMes: c.doMes, hoje: c.hoje, cores: [...new Set(dia.itens.map((i) => i.cor))].slice(0, LIMITE_DE_PONTOS),
      rotulo: [rotuloDoDiaDaAgenda(c.data), total ? `${total} ${total === 1 ? 'item' : 'itens'}` : '', c.hoje ? 'hoje' : ''].filter(Boolean).join(', '),
    };
  }));
}

// ---- Filtro: quais agendas aparecem (a preferência `agendasOcultas`, a mesma da tela Agenda) ----

/**
 * A preferência sem ids de agendas pessoais que não existem mais, mantendo a dos aniversários. Com a leitura das agendas
 * falhando (`null`), vale a gravada. Só para mostrar e alternar: nunca regravar sem um toque da pessoa.
 */
export function ocultasDoInicio(gravadas: readonly string[], pessoais: readonly Pick<AgendaPessoal, 'id'>[] | null): string[] {
  if (!pessoais) return [...gravadas];
  return agendasOcultasValidas(gravadas, pessoais.map((a) => a.id));
}

/** As agendas do filtro do cartão: compromissos com alunos, aniversários (com `ALUNO_LER`) e as pessoais. Sem atualizações. */
export function agendasDoFiltroDoInicio(pessoais: readonly AgendaPessoal[], ocultas: readonly string[], aniversarios: boolean): AgendaDoPainel[] {
  const lista = agendasDoPainel(pessoais, ocultas, { compromissos: true, atualizacoes: false });
  if (!aniversarios) return lista;
  const fixa: AgendaDoPainel = { chave: AGENDA_ANIVERSARIOS, nome: 'Aniversários', cor: COR_DOS_ANIVERSARIOS, fixa: true, visivel: !ocultas.includes(AGENDA_ANIVERSARIOS) };
  const depois = lista.findIndex((a) => a.chave === AGENDA_COMPROMISSOS) + 1;
  return [...lista.slice(0, depois), fixa, ...lista.slice(depois)];
}

/** Quantas agendas do filtro estão escondidas (entram no contador do funil, com o "Só os meus"). */
export const agendasEscondidasNoFiltro = (agendas: readonly AgendaDoPainel[]): number => agendas.filter((a) => !a.visivel).length;

// ---- Falha parcial ----

export type FonteDaAgendaDoInicio = 'compromissos' | 'eventos' | 'aniversarios';

const NOMES_DAS_FONTES: Record<FonteDaAgendaDoInicio, string> = {
  compromissos: 'os compromissos com alunos',
  eventos: 'os eventos pessoais',
  aniversarios: 'os aniversários',
};

/** Aviso discreto quando uma ou duas fontes falharam e o resto apareceu: "Não carregaram os eventos pessoais." */
export function avisoDeFalhaParcial(falhas: readonly FonteDaAgendaDoInicio[]): string | null {
  if (!falhas.length) return null;
  const nomes = falhas.map((f) => NOMES_DAS_FONTES[f]);
  const lista = nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0];
  return `Não carregaram ${lista}.`;
}
