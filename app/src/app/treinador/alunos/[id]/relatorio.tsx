import { useLocalSearchParams } from 'expo-router';

import { TelaDoRelatorio } from '../../../../treinador/relatorio/TelaDoRelatorio';

export default function RelatorioDoAluno() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Outro aluno é outra tela: nada do anterior aparece enquanto o novo carrega.
  return <TelaDoRelatorio key={id} alunoId={id} />;
}
