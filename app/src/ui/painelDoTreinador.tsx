import { createContext, useContext, type ReactNode } from 'react';

const Contexto = createContext(false);

/**
 * Posto pelo layout do treinador em volta das rotas: tudo o que está dentro tem o menu lateral e segue a regra "sem faixa
 * vazia" (07/12): o conteúdo ocupa a largura toda da área ao lado do menu. As telas públicas, o app do aluno e as folhas
 * ficam fora (regra 4) e mantêm o teto que declaram.
 */
export function PainelDoTreinador({ children }: { children: ReactNode }) {
  return <Contexto.Provider value>{children}</Contexto.Provider>;
}

export const useNoPainelDoTreinador = (): boolean => useContext(Contexto);
