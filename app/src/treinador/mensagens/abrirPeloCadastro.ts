import { router } from 'expo-router';
import { useSyncExternalStore } from 'react';

import { situacaoDasConversas } from '../../api/rotas';
import type { CadastroDaConversa } from '../../api/tipos';
import { temNumeroConectado } from '../../dominio/mensagens';
import { useSessao } from '../../sessao/SessaoProvider';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';

/** O "Abrir WhatsApp" da ficha e de Interessados levado para as Mensagens. Só na memória: nada vai ao endereço. */
export interface PedidoDeConversa {
  cadastro: CadastroDaConversa;
  /** O que o botão fazia: abrir fora do app, quando não há conversa (chamado num toque novo). */
  fora: () => void;
  aoAbrirAqui?: () => void;
}

let pendente: PedidoDeConversa | null = null;
const ouvintes = new Set<() => void>();
const assinar = (ouvinte: () => void) => {
  ouvintes.add(ouvinte);
  return () => { ouvintes.delete(ouvinte); };
};
const ler = () => pendente;

/** Entrega o pedido a quem chamar primeiro e esquece. */
export function tomarPedido(): PedidoDeConversa | null {
  const pedido = pendente;
  if (pedido) {
    pendente = null;
    ouvintes.forEach((o) => o());
  }
  return pedido;
}

export const usePedidoDeConversa = () => useSyncExternalStore(assinar, ler, ler);

/**
 * Nulo sem as Mensagens (chave desligada, sem permissão ou acesso de suporte) ou sem número conectado: o botão segue como sempre.
 * A situação é lida antes do toque: na web, o `fora` só abre dentro do gesto da pessoa.
 */
export function useAbrirNasMensagens(): ((pedido: PedidoDeConversa) => void) | null {
  const { pode, usuario } = useSessao();
  const chave = usuario && pode('WHATSAPP_CONVERSAS_VER') ? `situacaoDasConversas:${usuario.id}` : null;
  const { dados } = useCarregarDaSessao(chave, situacaoDasConversas);
  if (!chave || !temNumeroConectado(dados?.situacao)) return null;
  return (pedido) => {
    pendente = pedido;
    ouvintes.forEach((o) => o());
    depoisDeFecharAsFolhas(() => router.push('/treinador/mensagens'));
  };
}
