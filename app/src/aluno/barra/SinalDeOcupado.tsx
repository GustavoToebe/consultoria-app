import { useEffect, useRef } from 'react';

import { relogioDoDescanso } from '../../dominio/descanso';
import { hojeIso } from '../../dominio/formatos';
import { treinoEsquecido } from '../../dominio/treinoEmAndamento';
import { useAluno } from '../../offline/AlunoProvider';
import { registrarOcupacao } from '../../plataforma/ocupado';
import { useTreinoEmAndamentoAtual } from './TreinoEmAndamento';

/**
 * Treino, descanso e cardio em andamento seguram a troca de versão da web (`plataforma/ocupado`), sem tela. Treino
 * esquecido aberto (a mesma regra do "Ainda treinando?") deixa de segurar: está gravado no aparelho.
 */
export function SinalDeOcupado() {
  const andamento = useTreinoEmAndamentoAtual()?.andamento ?? null;
  const { descanso, cardioEmAndamento } = useAluno();
  const atual = useRef({ andamento, descanso, cardioEmAndamento });
  useEffect(() => {
    atual.current = { andamento, descanso, cardioEmAndamento };
  });
  useEffect(() => registrarOcupacao(() => {
    const { andamento: treino, descanso: pausa, cardioEmAndamento: cardio } = atual.current;
    if (pausa && relogioDoDescanso(pausa, Date.now()).fase === 'CONTANDO') return 'descanso';
    if (cardio && cardio.data === hojeIso()) return 'cardio';
    return treino && !treinoEsquecido(treino, new Date()) ? 'treino' : null;
  }), []);
  return null;
}
