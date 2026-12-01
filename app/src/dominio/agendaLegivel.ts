import type { Compromisso } from '../api/agendaTipos';
import { resumoDosParticipantes } from './agendaPresencial';
import { textoDoIntervalo } from './horarioDaAgenda';

/**
 * Legibilidade dos itens da agenda (reunião de 30/10 com o Saraiva: "a cor ocupa pouco do evento"). A cor da agenda
 * aparece só numa faixa de 8 px à esquerda, sobre o fundo neutro (o fundo tingido saiu com o guia de 11/11: cor é sinal);
 * o texto do item é sempre a cor `texto` do tema, nunca a cor da agenda, e o status vai escrito (selo) ou, no bloco que
 * não cabe, em ícone com o nome acessível.
 */

/** Largura da faixa da cor da agenda, à esquerda do item (antes eram 4 px). */
export const LARGURA_DA_FAIXA = 8;
/** Texto ≥ 4,5:1 (WCAG 1.4.3); faixa e ícones ≥ 3:1 (WCAG 1.4.11). */
export const CONTRASTE_DO_TEXTO = 4.5;
export const CONTRASTE_DO_GRAFICO = 3;

/**
 * O status do compromisso no fim do nome acessível (", cancelado", ", realizado", ", 2 de 3 realizados · 1 faltou"). Vazio
 * quando todos ainda estão agendados: o nome continua o de antes ("Abrir compromisso de Ana, das 9h às 10h").
 */
export function statusNoRotuloDoCompromisso(c: Pick<Compromisso, 'cancelado' | 'participantes'>): string {
  if (!c.cancelado && c.participantes.every((p) => p.situacao === 'AGENDADO')) return '';
  const resumo = resumoDosParticipantes(c);
  return `, ${resumo.charAt(0).toLowerCase()}${resumo.slice(1)}`;
}

/** Como o bloco da grade se arranja na altura e na largura que tem. */
export interface ArranjoDoBloco {
  /** Horário numa linha própria embaixo do título; senão, uma linha só "09:00 Título". */
  horarioSeparado: boolean;
  linhasDoTitulo: 1 | 2;
  /** `selo` escrito, `icone` (o status vai no nome acessível e na folha) ou nada (evento sem status). */
  status: 'selo' | 'icone' | null;
}

/**
 * Largura mínima do bloco (com a faixa de 8 px) para o selo curto ("Cancelado", "Realizado") caber numa linha com o ícone,
 * sem cortar; cresce junto com o tamanho do texto.
 */
export const LARGURA_PARA_SELO = 124;
/** Na faixa de dia inteiro o selo fica ao lado do título ("Atrasada há 12 dias"): só a partir desta largura. */
export const LARGURA_PARA_SELO_AO_LADO = 260;
/** Bordas (1 + 1), respiro do lugar (1 + 1) e do bloco (2 + 2): o que sobra para o texto é a altura menos isso. */
const MOLDURA_DO_BLOCO = 8;
const ESPACO = 2;

/**
 * Arranjo do bloco pela altura e largura medidas e pela altura de linha do texto (16 px, vezes o tamanho do texto que a
 * pessoa escolheu): só entra o que cabe inteiro, para nada ser cortado pela borda sem reticências. O selo tem a altura
 * da linha mais 6 px (respiro e borda). Largura 0 (antes de medir) = ícone.
 */
export function arranjoDoBloco(altura: number, largura: number, temStatus: boolean, linha = 16): ArranjoDoBloco {
  const util = altura - MOLDURA_DO_BLOCO;
  const selo = linha + 6;
  const horarioSeparado = util >= 2 * linha + ESPACO;
  if (!horarioSeparado) return { horarioSeparado, linhasDoTitulo: 1, status: temStatus ? 'icone' : null };
  const cabeSelo = temStatus && largura >= (LARGURA_PARA_SELO * linha) / 16 && util >= 2 * linha + selo + 2 * ESPACO;
  const resto = util - (cabeSelo ? selo + ESPACO : 0);
  const linhasDoTitulo = resto >= 3 * linha + 2 * ESPACO ? 2 : 1;
  return { horarioSeparado, linhasDoTitulo, status: temStatus ? (cabeSelo ? 'selo' : 'icone') : null };
}

/**
 * Largura mínima do bloco (com a faixa de 8 px, bordas e respiro) para o intervalo "09:00 – 10:00" caber inteiro na linha do
 * horário; cresce com o tamanho do texto. Medida no Chromium (01/12): o intervalo ocupa 84 px na fonte normal de 13 px
 * com algarismos tabulares, mais 17 de faixa, bordas e respiro, e 4 de folga.
 */
export const LARGURA_PARA_INTERVALO = 105;
/** O ícone do status (14 px) e o vão (4 px) dividem a linha do horário. */
const LARGURA_DO_ICONE = 18;

/**
 * O horário escrito no bloco (agenda: retoques, 23/11): o intervalo quando cabe; no bloco estreito (sobrepostos, coluna da
 * Semana), só o início ("09:00"), para não cortar no meio. O intervalo inteiro fica no nome acessível e no bloco aberto.
 * Largura 0 (antes de medir) = só o início.
 */
export function horarioNoBloco(hora: string, horaFim: string | null, largura: number, comIcone: boolean, linha = 16): string {
  const minima = ((LARGURA_PARA_INTERVALO + (comIcone ? LARGURA_DO_ICONE : 0)) * linha) / 16;
  return largura >= minima ? textoDoIntervalo(hora, horaFim) : hora;
}

/**
 * Item de dia inteiro (uma linha de 44 px): o selo vai ao lado do título quando a largura medida deixa (o Dia, no PC); na
 * Semana, a coluna é estreita e o status fica no ícone antes do título (e escrito no nome acessível e na ficha).
 */
export function statusNoDiaInteiro(largura: number, temStatus: boolean, linha = 16): 'selo' | 'icone' | null {
  if (!temStatus) return null;
  return largura >= (LARGURA_PARA_SELO_AO_LADO * linha) / 16 ? 'selo' : 'icone';
}

/**
 * Texto do item na célula do mês: hora de início e título (ou só o título no dia inteiro e na atualização).
 * Cancelado escreve a palavra; o riscado sozinho não diz o status.
 */
export function textoDoItemNoMes(item: {
  titulo: string; diaInteiro: boolean; origem: string; cancelado: boolean; inicioCurto: string;
}): string {
  const base = item.diaInteiro || item.origem === 'ATUALIZACAO' ? item.titulo : `${item.inicioCurto} ${item.titulo}`;
  return item.cancelado ? `${base} · Cancelado` : base;
}
