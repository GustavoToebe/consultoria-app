import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { Receita } from '../../api/tipos';
import { rotuloDaPasta, subtituloVisivel } from '../../dominio/cabecalhoDoEditor';
import { hojeEmBrasilia } from '../../dominio/financeiro';
import { type ConteudoMobilidade, normalizarMobilidade } from '../../dominio/mobilidade';
import { periodoCurto } from '../../dominio/periodoCurto';
import { PERMISSOES_DO_PLANO, rotaDoEditor, rotaDoEditorDoModelo } from '../../dominio/permissoes';
import { SUBTITULO_DO_MODELO, tituloDoModelo, tituloDoPlanoDoAluno } from '../../dominio/planoDoAluno';
import { situacaoDoRascunho } from '../../dominio/resumoDoQuestionario';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_EDITOR, LARGURA_TEXTO_CORRIDO } from '../../tema/tokens';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { gerarPdfDoPlano } from '../gerarPdf';
import { useNomeDoAluno } from '../plano/FaixaDoPlano';
import { TelaDaVisualizacao, visibilidadeDoEstado } from '../plano/TelaDaVisualizacao';
import { trilhaDoPlano } from '../plano/trilha';
import { usePlanoEditor } from '../plano/usePlanoEditor';
import { useVoltarParaAPasta } from '../plano/VoltarParaAPasta';
import { SecoesEmLeitura } from './SecoesEmLeitura';

/**
 * Visualização da mobilidade do aluno (rota `/treinador/mobilidades/[id]`, Frente 4 passo 5): o rascunho atual (D10) no
 * arranjo do editor, só para ler, para quem só vê e para quem edita. "Editar" (só com `TREINO_ALTERAR`) leva ao `…/editar`;
 * o PDF sai da versão publicada ou, nunca publicada, do rascunho carregado, sem salvar (R1). Nada depende da funcionalidade
 * `MOBILIDADE` do plano da consultoria (R3): ver continua livre.
 */
export function VisualizacaoDaMobilidade() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const editor = usePlanoEditor<ConteudoMobilidade>('mobilidade', id, normalizarMobilidade);
  const { pode } = useSessao();
  const nomeDoAluno = useNomeDoAluno(editor.estado?.plano.alunoId);
  const pasta = useVoltarParaAPasta(editor.estado?.plano.alunoId ?? '', editor.estado?.plano.pastaId);
  const titulo = tituloDoPlanoDoAluno('mobilidade', nomeDoAluno);
  const estado = editor.estado;
  if (!estado) {
    return (
      <Tela bordas={['top']} largura={LARGURA_EDITOR}>
        <Cabecalho titulo={titulo} voltar="/treinador/alunos" />
        {editor.erroCarga ? <MensagemErro texto={textoDoErro(editor.erroCarga)} erro={editor.erroCarga} tentarDeNovo={editor.recarregar}
          acao={{ rotulo: 'Voltar à lista', aoTocar: () => router.navigate('/treinador/alunos') }} /> : <Esqueleto />}
      </Tela>
    );
  }
  const p = estado.plano;
  return (
    <TelaDaVisualizacao
      colunas
      cabecalho={{
        titulo,
        subtitulo: subtituloVisivel(titulo, p.titulo),
        descricao: 'A mobilidade como está agora no rascunho, só para ler. O aluno só vê o que foi publicado: use "Ver como o aluno vê" no Resumo para conferir.',
        trilha: trilhaDoPlano(false, p.alunoId, titulo, pasta ? { rotulo: rotuloDaPasta({ inicio: p.inicio, fim: p.fim }), href: pasta.href, aoTocar: pasta.voltar } : undefined),
        voltar: pasta?.href ?? `/treinador/alunos/${p.alunoId}`,
        aoVoltar: pasta?.voltar,
      }}
      visibilidade={visibilidadeDoEstado(estado)}
      pdf={{ versao: p.versaoPublicada, gerar: () => gerarPdfDoPlano('mobilidade', p, estado.conteudo) }}
      editar={pode(PERMISSOES_DO_PLANO.mobilidade.alterar) ? rotaDoEditor('mobilidade', id) : null}>
      <CartaoDeLeitura titulo="Plano" dados={[['Período', periodoCurto(p, hojeEmBrasilia()) || '—', true], ['Orientações', estado.conteudo.orientacoes]]} />
      <SecoesEmLeitura conteudo={estado.conteudo} situacao={situacaoDoRascunho(p.versaoPublicada, p.rascunhoAlteradoDepoisDePublicar)} />
    </TelaDaVisualizacao>
  );
}

/**
 * Visualização do modelo de mobilidade do Planejamento (rota `/treinador/planejamento/modelo/[id]`, tipo `MOBILIDADE`): o
 * cabeçalho e o corpo do editor do modelo, só para ler; descrição e orientações no cartão "Sobre o modelo" (no editor, a linha
 * que abre os campos). Modelo não tem versão nem PDF. "Editar" só com `MODELO_ALTERAR`.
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
      editar={podeEditar ? rotaDoEditorDoModelo(r.id) : null}>
      <CartaoDeLeitura titulo="Sobre o modelo" dados={[['Descrição', r.descricao ?? ''], ['Orientações', conteudo.orientacoes]]} />
      <SecoesEmLeitura conteudo={conteudo} />
    </TelaDaVisualizacao>
  );
}

/** O cartão do topo em leitura: rótulo e valor em pares, "—" no que falta (o "Plano" do treino em leitura). */
function CartaoDeLeitura({ titulo, dados }: { titulo: string; dados: [string, string, boolean?][] }) {
  return (
    <Cartao titulo={titulo}>
      <View style={estilos.dados}>
        {dados.map(([rotulo, valor, numerico]) => (
          <View key={rotulo} style={estilos.dado}>
            <Texto variante="rotulo">{rotulo}</Texto>
            <Texto numerico={numerico} style={estilos.leitura}>{valor.trim() || '—'}</Texto>
          </View>
        ))}
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  dados: { gap: espaco(2) },
  dado: { gap: 2 },
  leitura: { maxWidth: LARGURA_TEXTO_CORRIDO },
});
