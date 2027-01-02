import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

import { useSessao } from '../../sessao/SessaoProvider';

/** O aparelho está sem rede agora, ou a sessão abriu sem internet e ainda não falou com o servidor. */
export function useSemInternet(): boolean {
  const { offline } = useSessao();
  const [semRede, setSemRede] = useState(false);
  useEffect(() => NetInfo.addEventListener((estado) => setSemRede(estado.isConnected === false)), []);
  return offline || semRede;
}
