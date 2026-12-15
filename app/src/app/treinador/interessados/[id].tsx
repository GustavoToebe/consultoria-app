import { useLocalSearchParams } from 'expo-router';

import { TelaInteressados } from '../../../treinador/interessados/TelaInteressados';

/** Link direto de uma inscrição (14/12): a lista de Interessados com o detalhe dela aberto; fechar volta à lista. */
export default function InteressadoAberto() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TelaInteressados key={id} inscricaoInicial={id} />;
}
