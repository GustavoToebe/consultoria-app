import type { ReactNode } from 'react';

import { PainelDoSino } from './PainelDoSino';
import { ContextoDoSino, type Sino } from './sino';

/**
 * Leva o sino às telas e desenha o painel (folha lateral no PC, folha de baixo no celular) enquanto ele está aberto.
 * `historico`: a página completa (só o aluno; o treinador tem "Ver todas as novidades").
 */
export function ProvedorDoSino({ valor, historico, children }: { valor: Sino; historico?: string; children: ReactNode }) {
  return (
    <ContextoDoSino.Provider value={valor}>
      {children}
      {valor.aberto ? <PainelDoSino historico={historico} /> : null}
    </ContextoDoSino.Provider>
  );
}
