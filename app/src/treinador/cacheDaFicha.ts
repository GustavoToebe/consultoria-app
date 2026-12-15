import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

import { buscarNaRede, envelhecerDaSessao, idadeNaSessao, useCarregarDaSessao } from '../ui/cacheDaSessao';

/**
 * Cache da ficha do aluno (texto D, 15/12; `ui/cacheDaSessao`, só em memória, limpo ao sair da conta): a aba que volta mostra
 * na hora o que já buscou e, passado `VALIDADE_DA_FICHA`, revalida embaixo. Curta de propósito: outra tela ou outra pessoa
 * pode ter mudado o aluno. Quem altera chama `recarregar` (sempre da rede) ou `definir` (grava o novo).
 */
export const VALIDADE_DA_FICHA = 15_000;

/** O `useCarregar` dos cartões da ficha. `naFicha: false` (o mesmo cartão no app do aluno): sem cache. */
export function useCarregarDaFicha<T>(chave: string | null, buscar: (chave: string) => Promise<T>, naFicha = true) {
  const busca = useRef(buscar);
  useEffect(() => { busca.current = buscar; });
  // Na web, a janela que volta ao foco revalida o que venceu (a resposta troca o guardado; a tela não pisca).
  useEffect(() => {
    if (!naFicha || chave === null || typeof document === 'undefined') return;
    const aoVoltar = () => {
      if (document.visibilityState === 'visible' && idadeNaSessao(chave) >= VALIDADE_DA_FICHA) {
        buscarNaRede(chave, () => busca.current(chave)).catch(() => undefined);
      }
    };
    window.addEventListener('focus', aoVoltar);
    document.addEventListener('visibilitychange', aoVoltar);
    return () => { window.removeEventListener('focus', aoVoltar); document.removeEventListener('visibilitychange', aoVoltar); };
  }, [naFicha, chave]);
  return useCarregarDaSessao(chave, buscar, { validade: VALIDADE_DA_FICHA, usar: naFicha });
}

/** O pré-carregamento da lista de alunos (parar o mouse na linha) é de agora há pouco: vale; o resto revalida. */
export const RECENTE_AO_CHEGAR = 3_000;

/**
 * Ao chegar à ficha (montar, não trocar de aba): o que está guardado desse aluno aparece na hora, mas vai à rede de novo,
 * porque outra tela (o editor que publicou, a revisão) pode tê-lo mudado nesse meio-tempo.
 */
export function envelhecerFichaAoChegar(alunoId: string): void {
  envelhecerDaSessao((c) => c.includes(alunoId), RECENTE_AO_CHEGAR);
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
