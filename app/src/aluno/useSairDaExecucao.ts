import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { BackHandler, Platform } from 'react-native';

import { useSaidaGuardada } from '../ui/GuardaDeSaida';

/**
 * Sair do exercício volta UMA tela, para a divisão (pedido do Gustavo, 01/12; antes ia à lista Treino): a seta do topo e o
 * voltar do Android levam ao mesmo `destino` e passam pela guarda de saída. `dismissTo` volta à divisão que já está na
 * pilha (aberta pela lista ou pela barra do treino em andamento) em vez de empilhar outra; sem divisão na pilha (exercício
 * aberto pela barra, de outra aba), troca o exercício por ela. Assim a seta da divisão e o voltar do navegador seguem para
 * trás, sem laço exercício↔divisão. O treino segue contando: sair não conclui nem descarta nada.
 */
export function useSairDaExecucao(destino: Href): () => void {
  const { confirmar } = useSaidaGuardada();
  const sair = () => confirmar(() => router.dismissTo(destino));
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const assinatura = BackHandler.addEventListener('hardwareBackPress', () => {
      confirmar(() => router.dismissTo(destino));
      return true;
    });
    return () => assinatura.remove();
  }, [confirmar, destino]);
  return sair;
}
