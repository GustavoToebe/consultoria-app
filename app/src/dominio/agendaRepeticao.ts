/**
 * Repetição e escopo no editor unificado da Agenda (agenda: editor unificado, 30/11). A expansão de verdade é da API; aqui
 * ficam o que a tela mostra e escolhe: as opções da lista ("Não se repete", "Todo dia", "Toda semana", "Todo mês",
 * "Personalizar…"), as opções de término (o compromisso não tem "Nunca"), o resumo "Repete toda segunda, 10 vezes", a prévia
 * das datas (só para o resumo, sem pretender substituir a API) e o que cada escopo de edição ("Só este", "Este e os
 * seguintes", "Todos") deixa mudar. A conferência e o pedido continuam em `repeticaoDoFormulario` (compromisso) e
 * `repeticaoDoEvento` (evento).
 */
import type { DiaDaSemana, EscopoDaSerie, TipoDeRepeticaoDeEvento } from '../api/agendaTipos';
import type { TipoDaCriacao } from './agendaCriacao';
import { LIMITES_DO_EVENTO, primeiroDiaDaRegra } from './agendaEvento';
import {
  DIAS_DA_SEMANA, DIAS_NO_TEXTO, juntarComE, OCORRENCIAS_MAXIMO, OCORRENCIAS_MINIMO, PERSONALIZAR_REPETICAO, proximaDataDaSerie,
} from './agendaPresencial';
import { dataSemAnoCorrente } from './datasRelativas';

/** A repetição como os dois formulários guardam (o fim do compromisso nunca é `NUNCA`). */
export interface RepeticaoNoEditor {
  tipo: TipoDeRepeticaoDeEvento;
  dias: readonly DiaDaSemana[];
  fim: 'NUNCA' | 'DATA' | 'VEZES';
  /** AAAA-MM-DD (já convertida da tela) ou vazio. */
  ate: string;
  vezes: string;
}

export type OpcaoDaRepeticao = TipoDeRepeticaoDeEvento | typeof PERSONALIZAR_REPETICAO;

/** Os tipos que só aparecem por "Personalizar…" (a lista principal tem os quatro do pedido). */
const SO_NO_PERSONALIZAR: readonly TipoDeRepeticaoDeEvento[] = ['DIAS_UTEIS', 'ANUAL'];

/** As cinco opções da lista principal. */
export const OPCOES_DA_REPETICAO: readonly { valor: OpcaoDaRepeticao; rotulo: string }[] = [
  { valor: 'NENHUMA', rotulo: 'Não se repete' },
  { valor: 'DIARIA', rotulo: 'Todo dia' },
  { valor: 'SEMANAL', rotulo: 'Toda semana' },
  { valor: 'MENSAL', rotulo: 'Todo mês' },
  { valor: PERSONALIZAR_REPETICAO, rotulo: 'Personalizar…' },
];

/** Os tipos de "Personalizar…", com o que a API aceita além dos quatro da lista. */
export const OPCOES_DO_PERSONALIZAR: readonly { valor: Exclude<TipoDeRepeticaoDeEvento, 'NENHUMA'>; rotulo: string }[] = [
  { valor: 'DIARIA', rotulo: 'Todo dia' },
  { valor: 'DIAS_UTEIS', rotulo: 'Dias úteis' },
  { valor: 'SEMANAL', rotulo: 'Dias da semana' },
  { valor: 'MENSAL', rotulo: 'Todo mês' },
  { valor: 'ANUAL', rotulo: 'Todo ano' },
];

/** O valor da lista principal para o tipo guardado: dias úteis e anual ficam em "Personalizar…" (nunca somem). */
export function opcaoDaRepeticao(tipo: TipoDeRepeticaoDeEvento, personalizando: boolean): OpcaoDaRepeticao {
  return personalizando || SO_NO_PERSONALIZAR.includes(tipo) ? PERSONALIZAR_REPETICAO : tipo;
}

export const MOTIVO_SEM_NUNCA = 'O compromisso com aluno precisa de fim: escolha uma data ou o número de vezes.';

/** Opções de término. No compromisso "Nunca" aparece desabilitado, com o motivo. */
export function opcoesDeTermino(tipo: TipoDaCriacao): { valor: RepeticaoNoEditor['fim']; rotulo: string; desabilitada?: boolean; motivo?: string }[] {
  return [
    { valor: 'NUNCA', rotulo: 'Nunca', ...(tipo === 'compromisso' ? { desabilitada: true, motivo: MOTIVO_SEM_NUNCA } : {}) },
    { valor: 'DATA', rotulo: 'Em uma data' },
    { valor: 'VEZES', rotulo: 'Depois de algumas vezes' },
  ];
}

/** Quantas vezes, no máximo, como a API: 52 no compromisso, 999 no evento. */
export const vezesMaximas = (tipo: TipoDaCriacao): number => (tipo === 'compromisso' ? OCORRENCIAS_MAXIMO : LIMITES_DO_EVENTO.vezesMaximo);

const ARTIGO: Record<DiaDaSemana, string> = {
  MONDAY: 'toda', TUESDAY: 'toda', WEDNESDAY: 'toda', THURSDAY: 'toda', FRIDAY: 'toda', SATURDAY: 'todo', SUNDAY: 'todo',
};

/**
 * "Repete toda segunda", "Repete toda segunda e todo sábado, até 30/12", "Repete todo dia, 10 vezes", "Repete todo mês, sem
 * fim". `dataIso` dá o dia do mês ("todo mês, no dia 18"); `hoje` tira o ano corrente da data final.
 */
export function resumoDaRepeticao(r: RepeticaoNoEditor, dataIso: string | null, hoje: string): string {
  if (r.tipo === 'NENHUMA') return 'Não se repete';
  const dia = dataIso ? Number(dataIso.slice(8, 10)) : null;
  const dias = DIAS_DA_SEMANA.filter((d) => r.dias.includes(d));
  const base: Record<Exclude<TipoDeRepeticaoDeEvento, 'NENHUMA'>, string> = {
    DIARIA: 'todo dia',
    DIAS_UTEIS: 'de segunda a sexta',
    SEMANAL: dias.length ? juntarComE(dias.map((d) => `${ARTIGO[d]} ${DIAS_NO_TEXTO[d]}`)) : 'toda semana',
    MENSAL: dia ? `todo mês, no dia ${dia}` : 'todo mês',
    ANUAL: 'todo ano',
  };
  const vezes = r.vezes.trim();
  const fim = r.fim === 'DATA' && r.ate ? `, até ${dataSemAnoCorrente(r.ate, hoje)}`
    : r.fim === 'VEZES' && /^\d+$/.test(vezes) ? `, ${Number(vezes)} vezes`
      : r.fim === 'NUNCA' ? ', sem fim' : '';
  return `Repete ${base[r.tipo]}${fim}`;
}

/**
 * As datas da série para a PRÉVIA do resumo (a API é quem gera): a partir do primeiro dia da regra, até `ate` ou `vezes`, no
 * máximo `limite` datas. Sem fim ("Nunca"), as `limite` primeiras. Semanal sem dia, ou entrada incompleta, devolve vazio.
 */
export function previaDasOcorrencias(dataIso: string, r: RepeticaoNoEditor, limite: number): string[] {
  if (r.tipo === 'NENHUMA') return [dataIso];
  if (r.tipo === 'SEMANAL' && r.dias.length === 0) return [];
  const vezes = r.fim === 'VEZES' ? Number(r.vezes.trim()) : NaN;
  if (r.fim === 'VEZES' && !(Number.isInteger(vezes) && vezes > 0)) return [];
  if (r.fim === 'DATA' && !r.ate) return [];
  const teto = r.fim === 'VEZES' ? Math.min(vezes, limite) : limite;
  const dias = new Set(r.dias);
  const datas = [primeiroDiaDaRegra(dataIso, r.tipo, r.dias)];
  while (datas.length < teto) {
    const proxima = proximaDataDaSerie(r.tipo, datas[datas.length - 1], dias);
    if (r.fim === 'DATA' && proxima > r.ate) break;
    datas.push(proxima);
  }
  return r.fim === 'DATA' && datas[0] > r.ate ? [] : datas;
}

/** "10 vezes, de 05/11 a 07/01" (com fim) ou "Próximas: 05/11, 12/11 e 19/11…" (sem fim). Vazio = `null`. */
export function textoDaPrevia(datas: readonly string[], r: Pick<RepeticaoNoEditor, 'fim'>, hoje: string): string | null {
  if (!datas.length) return null;
  const d = (x: string) => dataSemAnoCorrente(x, hoje);
  if (r.fim === 'NUNCA') return `Próximas: ${juntarComE(datas.map(d))}…`;
  return datas.length === 1 ? `Só em ${d(datas[0])}` : `${datas.length} vezes, de ${d(datas[0])} a ${d(datas[datas.length - 1])}`;
}

/** Mínimo de vezes da API (as duas), para a ajuda do campo. */
export const VEZES_MINIMAS = OCORRENCIAS_MINIMO;

// ---- Escopo da edição de uma série ----

/** Os escopos de editar: os três numa série, nenhum (sem a pergunta) no item avulso. */
export const escoposDaEdicao = (serie: boolean): EscopoDaSerie[] => (serie ? ['ESTA', 'SEGUINTES', 'TODAS'] : []);

export const MOTIVO_DATA_SO_NESTE = 'A data só muda em "Só este".';
export const MOTIVO_AGENDA_SO_EM_TODOS = 'A agenda só muda em "Todos".';
export const MOTIVO_REPETICAO_NESTE = 'Em "Só este" a repetição da série não muda.';
export const MOTIVO_NOTIFICACOES_NA_SERIE = 'As notificações valem para a série inteira: escolha "Este e os seguintes" ou "Todos".';

export interface TravasDoEscopo { data: string | null; agenda: string | null; repeticao: string | null; notificacoes: string | null }

/**
 * O que o escopo trava, com o motivo (`null` = livre): a data (só `ESTA` muda, 400 `DATA_SO_NESTA_OCORRENCIA`); no evento, a
 * agenda (só `TODAS`, 400 `AGENDA_SO_NA_SERIE_TODA`), a repetição (ignorada em `ESTA`) e as notificações (da série inteira,
 * 400 `LEMBRETES_SO_NA_SERIE` em `ESTA`). Sem escopo (item avulso ou novo), nada trava.
 */
export function travasDoEscopo(escopo: EscopoDaSerie | null): TravasDoEscopo {
  if (escopo === null) return { data: null, agenda: null, repeticao: null, notificacoes: null };
  const so = escopo === 'ESTA';
  return {
    data: so ? null : MOTIVO_DATA_SO_NESTE,
    agenda: escopo === 'TODAS' ? null : MOTIVO_AGENDA_SO_EM_TODOS,
    repeticao: so ? MOTIVO_REPETICAO_NESTE : null,
    notificacoes: so ? MOTIVO_NOTIFICACOES_NA_SERIE : null,
  };
}
