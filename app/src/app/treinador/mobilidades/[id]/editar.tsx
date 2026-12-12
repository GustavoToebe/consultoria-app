import { useLocalSearchParams } from 'expo-router';

import EditorDeMobilidade from '../../../../treinador/mobilidade/EditorDeMobilidade';

/**
 * Editor da mobilidade do aluno: a guarda pede `TREINO_ALTERAR`; quem só vê é levado à visualização (`../[id]`, D4). A chave é o plano:
 * trocar para outro plano do mesmo tipo (menu do seletor) remonta o editor, sem levar o estado da tela de um para o outro.
 */
export default function EditarMobilidade() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EditorDeMobilidade key={id} />;
}
