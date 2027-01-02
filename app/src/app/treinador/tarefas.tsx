import { Redirect } from 'expo-router';

import { ehDesktop } from '../../plataforma/ambiente';
import { useSessao } from '../../sessao/SessaoProvider';
import { TelaTarefas } from '../../treinador/tarefas/TelaTarefas';

/** Só no app de computador e fora do suporte (a API barra): no resto o endereço volta ao Início, sem montar a tela nem chamar a API. */
export default function RotaDasTarefas() {
  const { suporte } = useSessao();
  return ehDesktop() && !suporte ? <TelaTarefas /> : <Redirect href="/treinador" />;
}
