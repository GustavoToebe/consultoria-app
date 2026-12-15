import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { Receita } from '../../api/tipos';
import { PERMISSOES_DO_PLANO, rotaDoEditor, rotaDoEditorDoModelo } from '../../dominio/permissoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { LARGURA_TEXTO_CORRIDO } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { Texto } from '../../ui/Texto';
import EditorDeDieta from './EditorDeDieta';

/**
 * Visualização da dieta do aluno (rota `/treinador/dietas/[id]`): o próprio editor em leitura (15/12, como o treino), com o
 * rascunho atual (D10) inteiro no layout do editor. "Editar" (só com `DIETA_ALTERAR`) leva ao `…/editar`; "Ver como o
 * aluno" mostra o que ele recebe; o PDF sai da versão publicada ou, nunca publicado, do rascunho carregado, sem salvar
 * (R1). Outros (medicação e ergogênicos) só com `ERGOGENICO_LER` e só a lista que a API mandou (R2).
 */
export function VisualizacaoDaDieta() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { pode } = useSessao();
  return (
    <EditorDeDieta key={id} leitura={{
      descricao: 'A dieta como está agora no rascunho, só para ler. O aluno só vê o que foi publicado: use "Ver como o aluno" para conferir.',
      editar: pode(PERMISSOES_DO_PLANO.dieta.alterar) ? rotaDoEditor('dieta', id) : null,
    }} />
  );
}

/**
 * Visualização do modelo de dieta ou de refeição do Planejamento (rota `/treinador/planejamento/modelo/[id]`): o editor do
 * modelo em leitura. "Editar" só com `MODELO_ALTERAR`; "Ver como o aluno" mostra a dieta (ou só a refeição) como o aluno a
 * receberia. Modelo não tem PDF nem o que o aluno vê, e nunca leva Outros.
 */
export function VisualizacaoDoModeloDeDieta({ receita: r }: { receita: Receita }) {
  const { pode } = useSessao();
  const descricao = r.descricao?.trim();
  return (
    <EditorDeDieta modelo unica={r.tipo === 'REFEICAO'} leitura={{
      descricao: 'O molde que a equipe reaproveita, só para ler: aplicar a um aluno cria uma cópia sem ligação com o modelo.',
      editar: pode('MODELO_ALTERAR') ? rotaDoEditorDoModelo(r.id) : null,
      antes: descricao ? (
        <Cartao titulo="Sobre o modelo">
          <View style={estilos.dado}>
            <Texto variante="rotulo">Descrição</Texto>
            <Texto style={estilos.leitura}>{descricao}</Texto>
          </View>
        </Cartao>
      ) : undefined,
    }} />
  );
}

const estilos = StyleSheet.create({
  dado: { gap: 2 },
  leitura: { maxWidth: LARGURA_TEXTO_CORRIDO },
});
