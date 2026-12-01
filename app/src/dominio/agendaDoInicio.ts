import type { AgendaPessoal, Compromisso, CorDaAgenda, OcorrenciaDeEvento } from '../api/agendaTipos';
import {
  AGENDA_COMPROMISSOS, type AgendaDoPainel, agendasDoPainel, agendasOcultasValidas, compararItensDoCalendario, DIAS_DA_SEMANA_CURTOS,
  DIAS_DA_SEMANA_POR_EXTENSO, itemDeCompromisso, itemDeEvento, type ItemDoCalendario, nomeDoMes,
} from './agendaCalendario';
import { COR_DOS_ANIVERSARIOS } from './agendaItem';
import { nomesDosParticipantes } from './agendaPresencial';
import { type Aniversariante, aniversariantesDosProximosDias, type NascimentoSemAno } from './aniversariosDosAlunos';
import { diaDaSemanaIso, somarDias } from './formatos';
import { textoDoIntervalo } from './horarioDaAgenda';

/**
 * Cartão "Agenda" do Início do treinador, em lista no jeito do Google Agenda (plano
 * `docs/planos/agenda-lista-e-editor-unificado-30-11.md`, A1 e A6): junta compromissos, eventos pessoais e aniversariantes
 * dos próximos 14 dias (de hoje de Brasília, inclusive), tira as agendas escondidas, ordena, agrupa por mês e dia, marca
 * hoje, esconde o dia sem nada e corta em 8 itens, guardando o total. Regra pura: o "hoje" chega por parâmetro.
 */

export const DIAS_DA_AGENDA_DO_INICIO = 14;
export const LIMITE_DA_AGENDA_DO_INICIO = 8;
/** Chave da agenda fixa dos aniversários em `agendasOcultas` (a mesma preferência da tela Agenda). */
export const AGENDA_ANIVERSARIOS = 'aniversarios';
/** A cor da agenda dos aniversários é a do bloco unificado (`dominio/agendaItem`). */
export { COR_DOS_ANIVERSARIOS };
export const FRASE_AGENDA_VAZIA = `Nada marcado nos próximos ${DIAS_DA_AGENDA_DO_INICIO} dias`;
export const PERIODO_DA_AGENDA_DO_INICIO = `Próximos ${DIAS_DA_AGENDA_DO_INICIO} dias`;

/** De hoje a hoje + 13: a janela das três fontes. */
export function periodoDaAgendaDoInicio(hoje: string): { de: string; ate: string } {
  return { de: hoje, ate: somarDias(hoje, DIAS_DA_AGENDA_DO_INICIO - 1) };
}

export interface AniversarianteDaAgenda extends NascimentoSemAno {
  alunoId: string;
}

interface BaseDoItem {
  /** Única na lista. */
  chave: string;
  /** Dia em que aparece (AAAA-MM-DD): o item que começou antes de hoje aparece em hoje. */
  data: string;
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
  /** "dom." */
  curto: string;
  numero: number;
  hoje: boolean;
  /** "domingo, 6 de dezembro" (", hoje" no fim quando é hoje). */
  rotulo: string;
  itens: ItemDaAgendaDoInicio[];
}

export interface MesDaAgendaDoInicio {
  /** AAAA-MM. */
  chave: string;
  /** "Dezembro"; com o ano quando não é o ano de hoje ("Janeiro de 2027"). */
  titulo: string;
  dias: DiaDaAgendaDoInicio[];
}

export interface AgendaDoInicio {
  meses: MesDaAgendaDoInicio[];
  /** Quantos itens há na janela (antes do corte); o "Ver agenda completa" diz o número. */
  total: number;
  vazia: boolean;
}

const partes = (iso: string) => iso.split('-').map(Number) as [number, number, number];
const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Compromisso: o nome do aluno ou "N alunos" (não tem título nem dia inteiro, A2). */
export function tituloDoCompromisso(c: Pick<Compromisso, 'participantes'>): string {
  return c.participantes.length > 1 ? `${c.participantes.length} alunos` : nomesDosParticipantes(c);
}

/** Início e fim do item com hora (compromisso, evento com hora); `null` no dia inteiro e na atualização. */
export function horasDoItemDoCalendario(item: ItemDoCalendario): { hora: string; horaFim: string | null } | null {
  const f = item.fonte;
  if (f.origem === 'COMPROMISSO') return { hora: f.compromisso.hora, horaFim: f.compromisso.horaFim };
  if (item.diaInteiro || f.origem !== 'EVENTO' || !f.ocorrencia.hora) return null;
  return { hora: f.ocorrencia.hora, horaFim: f.ocorrencia.horaFim ?? null };
}

/** "17:50 – 18:50" ou "Dia inteiro" (só o evento tem dia inteiro). */
export function horarioDoItemDoCalendario(item: ItemDoCalendario): string {
  const h = horasDoItemDoCalendario(item);
  return h ? textoDoIntervalo(h.hora, h.horaFim) : 'Dia inteiro';
}

function doCalendario(item: ItemDoCalendario, hoje: string): ItemDaAgendaDoInicio {
  const f = item.fonte;
  return {
    tipo: 'calendario', item, chave: item.chave, data: item.data < hoje ? hoje : item.data, cor: item.cor, horario: horarioDoItemDoCalendario(item),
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

export function tituloDoMesDaAgenda(chave: string, hoje: string): string {
  const [a, m] = partes(`${chave}-01`);
  return `${maiuscula(nomeDoMes(m))}${a !== partes(hoje)[0] ? ` de ${a}` : ''}`;
}

export interface FontesDaAgendaDoInicio {
  hoje: string;
  compromissos?: readonly Compromisso[] | null;
  eventos?: readonly OcorrenciaDeEvento[] | null;
  /** A lista de `GET /alunos/aniversariantes?dias=15`: a janela de 14 dias é refeita aqui. */
  aniversariantes?: readonly AniversarianteDaAgenda[] | null;
  /** As pessoais (dão a cor do evento). */
  agendas?: readonly Pick<AgendaPessoal, 'id' | 'cor'>[] | null;
  /** `agendasOcultas` já validada ({@link ocultasDoInicio}). */
  ocultas?: readonly string[];
  limite?: number;
}

export function montarAgendaDoInicio(f: FontesDaAgendaDoInicio): AgendaDoInicio {
  const { hoje } = f;
  const { ate } = periodoDaAgendaDoInicio(hoje);
  const ocultas = new Set(f.ocultas ?? []);
  const calendario = [
    ...(f.compromissos ?? []).map(itemDeCompromisso),
    ...(f.eventos ?? []).map((o) => itemDeEvento(o, f.agendas ?? [])),
  ].filter((i) => !i.cancelado && !ocultas.has(i.agendaId) && i.dataFim >= hoje && i.data <= ate);
  const aniversarios: ItemDaAgendaDoInicio[] = ocultas.has(AGENDA_ANIVERSARIOS) ? [] : aniversariantesDosProximosDias(f.aniversariantes ?? [], hoje, DIAS_DA_AGENDA_DO_INICIO - 1)
    .map((a) => ({
      tipo: 'aniversario', aluno: a, chave: `aniversario:${a.alunoId}`, data: somarDias(hoje, a.diasAte), titulo: a.nome, horario: null,
      cor: COR_DOS_ANIVERSARIOS,
    }));
  const todos = [...calendario.map((i) => doCalendario(i, hoje)), ...aniversarios].sort(comparar);
  const limite = f.limite ?? LIMITE_DA_AGENDA_DO_INICIO;

  const meses: MesDaAgendaDoInicio[] = [];
  for (const item of todos.slice(0, limite)) {
    const chaveDoMes = item.data.slice(0, 7);
    let mes = meses[meses.length - 1];
    if (mes?.chave !== chaveDoMes) {
      mes = { chave: chaveDoMes, titulo: tituloDoMesDaAgenda(chaveDoMes, hoje), dias: [] };
      meses.push(mes);
    }
    let dia = mes.dias[mes.dias.length - 1];
    if (dia?.data !== item.data) {
      const ehHoje = item.data === hoje;
      dia = {
        data: item.data, curto: DIAS_DA_SEMANA_CURTOS[diaDaSemanaIso(item.data) - 1], numero: partes(item.data)[2], hoje: ehHoje,
        rotulo: `${rotuloDoDiaDaAgenda(item.data)}${ehHoje ? ', hoje' : ''}`, itens: [],
      };
      mes.dias.push(dia);
    }
    dia.itens.push(item);
  }
  return { meses, total: todos.length, vazia: todos.length === 0 };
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

/** Quantas agendas do filtro estão escondidas (o funil ganha a moldura com alguma, ou com "Só os meus"). */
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
