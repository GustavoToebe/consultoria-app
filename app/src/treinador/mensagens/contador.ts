import { useEffect } from 'react';

import { contadorDeConversas } from '../../api/rotas';
import { useSessao } from '../../sessao/SessaoProvider';
import { buscarNaRede, preCarregar, useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { usePeriodico } from './usePeriodico';

/** Piso entre buscas ao trocar de tela, como o dos outros números do menu (`contadoresDoMenu`). */
const VALIDADE = 15_000;
const INTERVALO = 60_000;

/** Sem a permissão (que já inclui a chave da plataforma) não há chave do cache: nenhum pedido sai. */
function useChave(): string | null {
  const { pode, usuario } = useSessao();
  return usuario && pode('WHATSAPP_CONVERSAS_VER') ? `contadorDeConversas:${usuario.id}` : null;
}

/** Quantas conversas têm mensagem não lida. Só em memória e só o número; a falha fica calada (vale o último, ou zero). */
export function useContadorDeConversas(): { naoLidas: number; atualizar: () => void } {
  const chave = useChave();
  const { dados } = useCarregarDaSessao(chave, contadorDeConversas, { validade: VALIDADE });
  return {
    naoLidas: chave ? dados?.naoLidas ?? 0 : 0,
    atualizar: () => { if (chave) buscarNaRede(chave, contadorDeConversas).catch(() => undefined); },
  };
}

/** No layout do treinador: mantém o número em dia ao trocar de tela, ao voltar ao app e a cada minuto. */
export function useManterContadorDeConversas(caminho: string): void {
  const chave = useChave();
  const revalidar = () => { if (chave) preCarregar(chave, contadorDeConversas, VALIDADE); };
  useEffect(() => { if (chave) preCarregar(chave, contadorDeConversas, VALIDADE); }, [chave, caminho]);
  usePeriodico(INTERVALO, revalidar);
}
