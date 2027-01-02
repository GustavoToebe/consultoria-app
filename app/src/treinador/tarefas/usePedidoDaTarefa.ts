import { useRef } from 'react';

import type { TarefaDados, TarefaNova } from '../../api/tipos';
import { novoUid } from '../../dominio/uid';

/**
 * O `pedidoId` de cada criação: o mesmo só quando a nova tentativa leva o mesmo corpo (a API devolve a tarefa do primeiro
 * envio e ignoraria o que mudou). `criada` encerra a intenção, para duas tarefas iguais poderem existir.
 */
export function usePedidoDaTarefa() {
  const ultimo = useRef<{ corpo: string; pedidoId: string } | null>(null);
  return {
    pedido: (dados: TarefaDados): TarefaNova => {
      const corpo = JSON.stringify(dados);
      if (ultimo.current?.corpo !== corpo) ultimo.current = { corpo, pedidoId: novoUid() };
      return { ...dados, pedidoId: ultimo.current.pedidoId };
    },
    criada: () => { ultimo.current = null; },
  };
}
