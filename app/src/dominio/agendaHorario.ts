/**
 * Início, fim e duração do editor da Agenda (agenda: editor unificado, 30/11). A API trabalha com `hora` + `duracaoMinutos`
 * e o formulário também (`hora` e `duracao`); o fim é digitado (HH:MM) e convertido aqui. A diferença entre os tipos: o
 * evento pessoal pode passar da meia-noite (23:00 → 01:00 é o dia seguinte, até 24 h), o compromisso com aluno não (fim
 * antes do início é erro e passar da meia-noite também, "O compromisso precisa terminar no mesmo dia"; o fim 00:00 é a
 * meia-noite do fim do dia, 30/11). Duração de 5 a 480 min no compromisso e de 5 a 1440 no evento, como a API.
 */
import type { TipoDaCriacao } from './agendaCriacao';
import { LIMITES_DO_EVENTO } from './agendaEvento';
import {
  duracaoEntre, erroDoFim, horaDigitada, LIMITES_COMPROMISSO, mascaraHora, MESMO_DIA, type LimitesDeDuracao, minutosDaHora, type OpcaoDoFim, opcoesDoFim,
  terminaNoDiaSeguinte,
} from './agendaPresencial';

export const LIMITES_DO_HORARIO: Record<TipoDaCriacao, LimitesDeDuracao> = {
  compromisso: { duracaoMinima: LIMITES_COMPROMISSO.duracaoMinima, duracaoMaxima: LIMITES_COMPROMISSO.duracaoMaxima },
  evento: { duracaoMinima: LIMITES_DO_EVENTO.duracaoMinima, duracaoMaxima: LIMITES_DO_EVENTO.duracaoMaxima },
};

/** Só o evento passa da meia-noite. */
export const viraODia = (tipo: TipoDaCriacao): boolean => tipo === 'evento';

export const FIM_ANTES_DO_INICIO = 'O fim precisa ser depois do início.';
export { MESMO_DIA };
const HORA_INVALIDA = 'Use HH:MM, de 00:00 a 23:59.';
const MINUTOS_DO_DIA = 24 * 60;

/**
 * Máscara do campo de hora enquanto digita: só dígitos vira "HH:MM" ("0930" → "09:30", "930" → "93:0", que o campo recusa ao
 * sair); com separador depois de um ou dois dígitos ("9:3", "9h30", "9.30") a hora ganha o zero ("09:3", "09:30").
 */
export function mascaraDaHora(texto: string): string {
  const separada = /^(\d{1,2})[:hH.](\d{0,2})/.exec(texto.replace(/[^\d:hH.]/g, ''));
  return separada ? `${separada[1].padStart(2, '0')}:${separada[2]}` : mascaraHora(texto);
}

/** Atalhos de duração ao lado do fim. */
export const ATALHOS_DE_DURACAO: readonly { minutos: number; rotulo: string }[] = [
  { minutos: 30, rotulo: '30 min' },
  { minutos: 45, rotulo: '45 min' },
  { minutos: 60, rotulo: '1 h' },
  { minutos: 90, rotulo: '1h30' },
];

/**
 * O fim digitado vira a duração: `{ duracao }`, `{ erro }` (texto curto para o próprio campo) ou `null` quando o início ainda
 * não vale (o erro é do início, não do fim). Aceita "1030", "10:30", "10h30". No compromisso, fim igual ou antes do início é
 * erro; no evento é o dia seguinte. Fora dos limites do tipo, o erro diz o mínimo ou o máximo.
 */
export function duracaoDoFim(tipo: TipoDaCriacao, inicio: string, fimDigitado: string): { duracao: number } | { erro: string } | null {
  if (minutosDaHora(inicio) === null) return null;
  if (!fimDigitado.trim()) return { erro: 'Informe o fim.' };
  const fim = horaDigitada(fimDigitado);
  if (fim === null) return { erro: HORA_INVALIDA };
  const limites = LIMITES_DO_HORARIO[tipo];
  // No compromisso o fim 00:00 é a meia-noite do fim do dia (24:00), não o começo; o resto antes do início passaria da
  // meia-noite. Se o dia seguinte caberia na duração máxima, foi isso que a pessoa quis (23:30 → 00:30): diz o porquê.
  const a = minutosDaHora(inicio) ?? 0;
  const b = minutosDaHora(fim) ?? 0;
  if (!viraODia(tipo) && b !== 0 && b <= a) return { erro: b < a && b + MINUTOS_DO_DIA - a <= limites.duracaoMaxima ? MESMO_DIA : FIM_ANTES_DO_INICIO };
  const erro = erroDoFim(inicio, fim, limites);
  const duracao = duracaoEntre(inicio, fim, limites.duracaoMaxima);
  return erro || duracao === null ? { erro: erro ?? FIM_ANTES_DO_INICIO } : { duracao };
}

/** A lista de apoio do fim: a do tipo, sem as que passam da meia-noite no compromisso. */
export function opcoesDoFimDoTipo(tipo: TipoDaCriacao, inicio: string, duracaoAtual?: string): OpcaoDoFim[] {
  const opcoes = opcoesDoFim(inicio, LIMITES_DO_HORARIO[tipo], duracaoAtual);
  return viraODia(tipo) ? opcoes : opcoes.filter((o) => !o.diaSeguinte);
}

/**
 * Erro do horário guardado no formulário (início válido + duração) que a conferência por limites não pega: o compromisso que
 * passaria da meia-noite (23:30 + 1 h). `null` quando está certo ou quando o início ainda não vale.
 */
export function erroDoHorarioGuardado(tipo: TipoDaCriacao, hora: string, duracao: string): string | null {
  return !viraODia(tipo) && terminaNoDiaSeguinte(hora, duracao) ? MESMO_DIA : null;
}

/**
 * Desligar "Dia inteiro" num evento que era de dia inteiro (sem hora gravada): o início sugerido é 09:00 e a duração, a do
 * formulário se ainda valer (senão 1 h), para o fim aparecer na hora. Com hora, nada muda.
 */
export function horarioAoSairDoDiaInteiro(hora: string, duracao: string): { hora: string; duracao: string } {
  const n = /^\d+$/.test(duracao.trim()) ? Number(duracao.trim()) : NaN;
  const cabe = n >= LIMITES_DO_EVENTO.duracaoMinima && n <= LIMITES_DO_EVENTO.duracaoMaxima;
  return { hora: minutosDaHora(hora) === null ? '09:00' : hora, duracao: cabe ? String(n) : '60' };
}
