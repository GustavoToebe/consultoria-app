import type { Sessao } from '../api/tipos';
import { removerExercicio } from './combinacoes';
import { rotuloDaSessao } from './editorTreino';

/**
 * "Mover para outra sessão" do ⋯ do exercício (R1128-C11, 01/12): o exercício sai da sessão de origem pela mesma regra da
 * lixeira (`removerExercicio`, que desfaz o grupo que cair abaixo do mínimo) e entra no fim da de destino, solto e com o
 * mesmo uid. Mesma sessão, índice ou destino inexistente: nada muda.
 */
export function moverParaOutraSessao(sessoes: Sessao[], de: number, indice: number, para: number): Sessao[] {
  const exercicio = sessoes[de]?.exercicios[indice];
  if (!exercicio || de === para || !sessoes[para]) return sessoes;
  return sessoes.map((s, i) => {
    if (i === de) return { ...s, ...removerExercicio(s, indice) };
    if (i === para) return { ...s, exercicios: [...s.exercicios, { ...exercicio, grupoUid: null }] };
    return s;
  });
}

export interface DestinoDoMover {
  /** "Seg · Costas" (o mesmo rótulo das abas das Sessões). */
  rotulo: string;
  /** "Sessão atual" ou quantos exercícios a sessão já tem. */
  detalhe: string;
  atual: boolean;
}

/** As sessões do plano como destinos, na ordem do plano; a atual vem desabilitada. Uma sessão só: nada a oferecer. */
export function destinosDoMover(sessoes: Sessao[], atual: number): DestinoDoMover[] {
  if (sessoes.length < 2) return [];
  return sessoes.map((s, i) => {
    const n = s.exercicios.length;
    return {
      rotulo: rotuloDaSessao(s, i),
      detalhe: i === atual ? 'Sessão atual' : n ? `${n} ${n === 1 ? 'exercício' : 'exercícios'}` : 'Sem exercícios',
      atual: i === atual,
    };
  });
}
