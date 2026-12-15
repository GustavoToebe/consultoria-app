import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

import { useCarregarDaSessao } from '../ui/cacheDaSessao';

/**
 * Cache da ficha do aluno (texto D, 15/12; `ui/cacheDaSessao`, só em memória, limpo ao sair da conta): a aba que volta mostra
 * na hora o que já buscou e, passado `VALIDADE_DA_FICHA`, revalida embaixo. Curta de propósito: outra tela ou outra pessoa
 * pode ter mudado o aluno. Quem altera chama `recarregar` (sempre da rede) ou `definir` (grava o novo).
 */
export const VALIDADE_DA_FICHA = 15_000;

/** O `useCarregar` dos cartões da ficha. `naFicha: false` (o mesmo cartão no app do aluno): sem cache. */
export function useCarregarDaFicha<T>(chave: string | null, buscar: (chave: string) => Promise<T>, naFicha = true) {
  return useCarregarDaSessao(chave, buscar, { validade: VALIDADE_DA_FICHA, usar: naFicha });
}

/**
 * Busca de novo ao VOLTAR para a tela (vindo da revisão de uma atualização, por exemplo), não ao montar: montar já lê o
 * guardado e revalida se venceu; recarregar ali derrubaria o guardado e a aba piscaria o carregamento.
 */
export function useRevalidarAoVoltar(recarregar: () => void) {
  const primeira = useRef(true);
  useFocusEffect(useCallback(() => {
    if (primeira.current) { primeira.current = false; return; }
    recarregar();
  }, [recarregar]));
}
