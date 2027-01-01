import { useEffect } from 'react';

import { aoResponderApi, ErroApi } from '../api/cliente';

/**
 * Cartão de leitura parado em "Sem conexão": busca de novo quando a API volta a responder, mesmo sem o aparelho avisar.
 * Só com 2xx (401 e 429 em sequência não viram laço) e uma vez por falha. Nunca em formulário com algo digitado.
 */
export function useRecarregarAoResponder(erro: unknown, recarregar: () => void): void {
  const caiu = erro instanceof ErroApi && erro.semConexao;
  useEffect(() => {
    if (!caiu) return undefined;
    const parar = aoResponderApi((_saiuEm, ok) => {
      if (!ok) return;
      parar();
      recarregar();
    });
    return parar;
  }, [caiu, recarregar]);
}
