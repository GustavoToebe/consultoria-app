import { useLocalSearchParams } from 'expo-router';

import EditorDeDieta from '../../../../treinador/dieta/EditorDeDieta';

/**
 * Editor da dieta do aluno: a guarda pede `DIETA_ALTERAR`; quem só vê é levado à visualização (`../[id]`, D4). A chave é o plano:
 * trocar para outro plano do mesmo tipo (menu do seletor) remonta o editor, sem levar o estado da tela de um para o outro.
 */
export default function EditarDieta() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EditorDeDieta key={id} />;
}
