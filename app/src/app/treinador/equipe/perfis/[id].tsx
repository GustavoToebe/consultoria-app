import { useLocalSearchParams } from 'expo-router';

import { TelaDoPerfil } from '../../../../treinador/equipe/TelaDoPerfil';

/**
 * Página do perfil de acesso: `/treinador/equipe/perfis/<id>` edita, `/treinador/equipe/perfis/novo` cria (11/12).
 * `?secao=Alunos,Planos` abre essas seções (destino de link, 4.8).
 */
export default function PerfilDeAcesso() {
  const { id, secao } = useLocalSearchParams<{ id: string; secao?: string }>();
  return <TelaDoPerfil id={id} secoesAbertas={secao ? secao.split(',') : []} />;
}
