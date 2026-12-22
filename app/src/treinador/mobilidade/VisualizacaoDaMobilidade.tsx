import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { Receita } from '../../api/tipos';
import { normalizarMobilidade } from '../../dominio/mobilidade';
import { PERMISSOES_DO_PLANO, rotaDoEditor, rotaDoEditorDoModelo } from '../../dominio/permissoes';
import { SUBTITULO_DO_MODELO, tituloDoModelo } from '../../dominio/planoDoAluno';
import { resumoDoSobre } from '../../dominio/resumoDaMobilidade';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Cartao } from '../../ui/Cartao';
import { Texto } from '../../ui/Texto';
import { TelaDaVisualizacao } from '../plano/TelaDaVisualizacao';
import { EditorDaMobilidade } from './EditorDaMobilidade';
import EditorDeMobilidade from './EditorDeMobilidade';

/**
 * Visualização da mobilidade do aluno (rota `/treinador/mobilidades/[id]`): o próprio editor em leitura (14/12), com o
 * rascunho atual (D10). "Editar" (só com `TREINO_ALTERAR`) leva ao `…/editar`; o PDF sai da versão publicada ou, nunca
 * publicada, do rascunho carregado, sem salvar (R1). Ver não depende da funcionalidade `MOBILIDADE` do plano (R3).
 */
export function VisualizacaoDaMobilidade() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { pode } = useSessao();
  return (
    <EditorDeMobilidade key={id} leitura={{
      descricao: 'A mobilidade como está agora no rascunho, só para ler. O aluno só vê o que foi publicado: use "Ver como o aluno" para conferir.',
      editar: pode(PERMISSOES_DO_PLANO.mobilidade.alterar) ? rotaDoEditor('mobilidade', id) : null,
    }} />
  );
}

/**
 * Visualização do modelo de mobilidade do Planejamento (rota `/treinador/planejamento/modelo/[id]`, tipo `MOBILIDADE`): o
 * editor do modelo em leitura (14/12), com "Sobre o modelo" recolhido e os valores. Modelo não tem versão nem PDF. "Editar"
 * só com `MODELO_ALTERAR`.
 */
export function VisualizacaoDoModeloDeMobilidade({ receita: r }: { receita: Receita }) {
  const podeEditar = useSessao().pode('MODELO_ALTERAR');
  const tipo = tituloDoModelo(r.tipo);
  const conteudo = normalizarMobilidade(r.conteudo);
  return (
    <TelaDaVisualizacao
      colunas
      cabecalho={{
        titulo: r.nome.trim() || tipo, subtitulo: SUBTITULO_DO_MODELO,
        descricao: 'O molde que a equipe reaproveita: aplicar a um aluno cria uma cópia sem ligação com o modelo.',
        trilha: [{ rotulo: 'Planejamento', href: '/treinador/planejamento' }, { rotulo: tipo }], voltar: '/treinador/planejamento',
      }}
      previa={() => ({ tipo: 'mobilidade', conteudo })}
      editar={podeEditar ? rotaDoEditorDoModelo(r.id) : null}>
      <Cartao faixa titulo="Sobre o modelo" recolhivel acoes={<Texto variante="suave" style={estilos.resumo}>{resumoDoSobre(r.nome, conteudo.orientacoes)}</Texto>}>
        <View style={estilos.dados}>
          <CampoLeitura rotulo="Nome do modelo" valor={r.nome.trim()} />
          <CampoLeitura rotulo="Descrição" valor={r.descricao?.trim()} />
          <CampoLeitura rotulo="Orientações" valor={conteudo.orientacoes.trim()} />
        </View>
      </Cartao>
      <EditorDaMobilidade conteudo={conteudo} leitura />
    </TelaDaVisualizacao>
  );
}

const estilos = StyleSheet.create({
  dados: { gap: espaco(2) },
  resumo: { flexShrink: 1 },
});
