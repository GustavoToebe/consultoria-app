/**
 * Arrastar na grade de horários (uso rápido, 22/12): marcar uma faixa vazia, mover um item de dia e hora e puxar a borda de
 * baixo para mudar a duração. Regra pura: quem lê o ponteiro é `treinador/agenda/useArrasteNaGrade`. Minutos são do dia de
 * Brasília (0 a 1440); a faixa nunca passa da meia-noite.
 */
import { type ItemDoCalendario, minutoDoDiaEmBrasilia } from './agendaCalendario';
import { LIMITES_DO_EVENTO } from './agendaEvento';
import { DURACAO_PADRAO, horaDosMinutos, instanteDeBrasilia, LIMITES_COMPROMISSO, minutosDaHora, situacaoDoCompromisso } from './agendaPresencial';
import { textoDoIntervalo } from './horarioDaAgenda';
import { somarDias } from './formatos';

const MINUTOS_DO_DIA = 1440;
/** O arraste anda de 15 em 15 minutos. */
const PASSO = 15;

export interface FaixaDaGrade { data: string; inicio: number; fim: number }

/**
 * O que se arrasta: o compromisso ainda agendado e o evento com hora, os dois num dia só. A atualização nunca: a data dela é
 * o prazo do aluno. Realizado, falta e cancelado são registro do que houve. O que só se edita no Google também não.
 */
export function podeArrastar(item: ItemDoCalendario): boolean {
  if (item.diaInteiro || item.cancelado || item.data !== item.dataFim || item.google === 'SO_LA') return false;
  const f = item.fonte;
  return f.origem === 'EVENTO' || (f.origem === 'COMPROMISSO' && situacaoDoCompromisso(f.compromisso) === 'AGENDADO');
}

const duracaoDoItem = (item: ItemDoCalendario) => Math.round((Date.parse(item.fim) - Date.parse(item.inicio)) / 60_000);

export function faixaDoItem(item: ItemDoCalendario): FaixaDaGrade {
  const inicio = minutoDoDiaEmBrasilia(item.inicio);
  return { data: item.data, inicio, fim: inicio + duracaoDoItem(item) };
}

/** O clique num horário vazio: uma hora a partir dali (menos perto da meia-noite). */
export function faixaDoClique(data: string, hora: string): FaixaDaGrade {
  const inicio = minutosDaHora(hora) ?? 0;
  return { data, inicio, fim: Math.min(MINUTOS_DO_DIA, inicio + DURACAO_PADRAO) };
}

const prender = (n: number, de: number, ate: number) => Math.max(de, Math.min(ate, n));

/** A faixa entre os dois pontos do arraste (em qualquer sentido), aberta até o passo de cada lado. */
export function faixaMarcada(data: string, a: number, b: number): FaixaDaGrade {
  const inicio = prender(Math.floor(Math.min(a, b) / PASSO) * PASSO, 0, MINUTOS_DO_DIA - PASSO);
  return { data, inicio, fim: prender(Math.ceil(Math.max(a, b) / PASSO) * PASSO, inicio + PASSO, MINUTOS_DO_DIA) };
}

/** O item levado a outro dia e `deslocamento` minutos adiante, com a mesma duração; a hora anda pela grade de 15 min. */
export function faixaMovida(faixa: FaixaDaGrade, data: string, deslocamento: number): FaixaDaGrade {
  const duracao = faixa.fim - faixa.inicio;
  // Um empurrão menor que meio passo só troca o dia: 09:10 continua 09:10.
  const inicio = Math.abs(deslocamento) < PASSO / 2 ? faixa.inicio : Math.round((faixa.inicio + deslocamento) / PASSO) * PASSO;
  const preso = prender(inicio, 0, MINUTOS_DO_DIA - duracao);
  return { data, inicio: preso, fim: preso + duracao };
}

/** A borda de baixo puxada até `minuto`: ao menos um passo, no máximo a duração do tipo e nunca depois da meia-noite. */
export function faixaEsticada(faixa: FaixaDaGrade, minuto: number, origem: ItemDoCalendario['origem']): FaixaDaGrade {
  const maxima = origem === 'COMPROMISSO' ? LIMITES_COMPROMISSO.duracaoMaxima : LIMITES_DO_EVENTO.duracaoMaxima;
  return { ...faixa, fim: prender(Math.round(minuto / PASSO) * PASSO, faixa.inicio + PASSO, Math.min(MINUTOS_DO_DIA, faixa.inicio + maxima)) };
}

export const mesmaFaixa = (a: FaixaDaGrade, b: FaixaDaGrade): boolean => a.data === b.data && a.inicio === b.inicio && a.fim === b.fim;

/** "09:00 – 10:15"; até a meia-noite, "23:00 – 00:00". */
export const textoDaFaixa = (f: FaixaDaGrade): string => textoDoIntervalo(horaDosMinutos(f.inicio), horaDosMinutos(f.fim));

/** Os instantes da faixa (o fim 1440 é a meia-noite do dia seguinte). */
export const instantesDaFaixa = (f: FaixaDaGrade): { inicio: string; fim: string } => ({
  inicio: instanteDeBrasilia(f.data, horaDosMinutos(f.inicio)),
  fim: f.fim >= MINUTOS_DO_DIA ? instanteDeBrasilia(somarDias(f.data, 1), '00:00') : instanteDeBrasilia(f.data, horaDosMinutos(f.fim)),
});

/** O item já no lugar novo, para a grade o mostrar ali enquanto a API não responde (a fonte também muda: o bloco lê a hora dela). */
export function itemNaFaixa(item: ItemDoCalendario, faixa: FaixaDaGrade): ItemDoCalendario {
  const quando = { ...instantesDaFaixa(faixa), data: faixa.data, hora: horaDosMinutos(faixa.inicio), horaFim: horaDosMinutos(faixa.fim) };
  const f = item.fonte;
  const fonte = f.origem === 'COMPROMISSO' ? { ...f, compromisso: { ...f.compromisso, ...quando, duracaoMinutos: faixa.fim - faixa.inicio } }
    : f.origem === 'EVENTO' ? { ...f, ocorrencia: { ...f.ocorrencia, ...quando } } : f;
  return { ...item, fonte, inicio: quando.inicio, fim: quando.fim, data: faixa.data, dataFim: faixa.data };
}

/** Os outros itens com hora que a faixa cobre (só para avisar). */
export function itensNoHorario(itens: readonly ItemDoCalendario[], chave: string | null, faixa: FaixaDaGrade): ItemDoCalendario[] {
  const { inicio, fim } = instantesDaFaixa(faixa);
  return itens.filter((i) => i.chave !== chave && !i.diaInteiro && !i.cancelado && Date.parse(i.inicio) < Date.parse(fim) && Date.parse(i.fim) > Date.parse(inicio));
}
