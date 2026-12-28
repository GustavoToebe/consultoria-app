import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect } from 'react';

/**
 * Mantém a tela acesa enquanto a tela de treino está aberta (o aluno olha o aparelho entre as séries) ou, com `ativo`, só
 * enquanto ele valer (o cardio solta ao pausar). Cada uso simultâneo tem a sua `etiqueta`: soltar uma não solta a outra. Na
 * web o wake lock pode ser negado (aba em segundo plano, economia de bateria, navegador sem suporte): nunca vira erro na tela.
 */
export function useTelaAcesa(ativo = true, etiqueta = 'sessao-de-treino') {
  useEffect(() => {
    if (!ativo) return;
    const pedido = activateKeepAwakeAsync(etiqueta).catch(() => undefined);
    // Solta só depois de o pedido responder: antes disso não há o que soltar e a trava ficaria presa.
    return () => { void pedido.then(() => deactivateKeepAwake(etiqueta)).catch(() => undefined); };
  }, [ativo, etiqueta]);
}
