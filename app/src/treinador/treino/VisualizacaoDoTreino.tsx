import { useLocalSearchParams } from 'expo-router';

import { PERMISSOES_DO_PLANO, rotaDoEditor } from '../../dominio/permissoes';
import { useSessao } from '../../sessao/SessaoProvider';
import EditorDeTreino from './EditorDeTreino';

/**
 * Visualização do treino do aluno (rota `/treinador/treinos/[id]`): o próprio editor em leitura (14/12), com o rascunho
 * atual (D10) inteiro no layout do editor. "Editar" (só com `TREINO_ALTERAR`) leva ao `…/editar`; "Ver como o aluno"
 * mostra o que ele recebe; o PDF sai da versão publicada ou, nunca publicado, do rascunho carregado, sem salvar (R1).
 */
export function VisualizacaoDoTreino() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { pode } = useSessao();
  return (
    <EditorDeTreino key={id} leitura={{
      descricao: 'O treino como está agora no rascunho, só para ler. O aluno só vê o que foi publicado: use "Ver como o aluno" para conferir.',
      editar: pode(PERMISSOES_DO_PLANO.treino.alterar) ? rotaDoEditor('treino', id) : null,
    }} />
  );
}
