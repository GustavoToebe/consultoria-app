import { Redirect } from 'expo-router';

import { ehDesktop } from '../../plataforma/ambiente';
import { useSessao } from '../../sessao/SessaoProvider';
import { TelaFoco } from '../../treinador/foco/TelaFoco';

/** Só no app de computador e fora do suporte: no resto o endereço volta ao Início, sem montar a tela. */
export default function RotaDoFoco() {
  const { suporte } = useSessao();
  return ehDesktop() && !suporte ? <TelaFoco /> : <Redirect href="/treinador" />;
}
