import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { chaveDasOrientacoesVistas } from '../../dominio/mobilidadePassoAPasso';
import { useSessao } from '../../sessao/SessaoProvider';
import { useCarregar } from '../../ui/useCarregar';

/**
 * As orientações vêm abertas na primeira vez que o aluno vê aquela versão da mobilidade neste aparelho; depois, fechadas.
 * Gravar o "visto" não muda o que está na tela: elas continuam abertas até o aluno fechar ou sair.
 */
export function useOrientacoesDaVersao(versaoId: string, temTexto: boolean): { abertas: boolean; alternar: () => void } {
  const { usuario } = useSessao();
  const chave = usuario && temTexto ? chaveDasOrientacoesVistas(usuario.id) : null;
  // Leitura que falhou: fechadas, como em toda visita depois da primeira.
  const { dados, carregando, erro } = useCarregar(chave, (c) => AsyncStorage.getItem(c));
  const primeiraVez = chave !== null && !carregando && !erro && dados !== versaoId;
  const [escolha, setEscolha] = useState<{ versao: string; abertas: boolean } | null>(null);
  useEffect(() => {
    if (primeiraVez && chave) AsyncStorage.setItem(chave, versaoId).catch(() => undefined);
  }, [primeiraVez, chave, versaoId]);
  const abertas = escolha?.versao === versaoId ? escolha.abertas : primeiraVez;
  return { abertas, alternar: () => setEscolha({ versao: versaoId, abertas: !abertas }) };
}
