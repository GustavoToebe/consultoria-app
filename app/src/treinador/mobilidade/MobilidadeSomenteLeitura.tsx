import { router, useLocalSearchParams } from 'expo-router';
import { Pencil } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { CartaoDaSecaoDaMobilidade, CartaoDasOrientacoesDaMobilidade } from '../../aluno/PecasDaMobilidade';
import { type ConteudoMobilidade, mobilidadeParaApi, normalizarMobilidade } from '../../dominio/mobilidade';
import { PERMISSOES_DO_PLANO, rotaDoEditor } from '../../dominio/permissoes';
import { tituloDoPlanoDoAluno } from '../../dominio/planoDoAluno';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_EDITOR } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useNomeDoAluno } from '../plano/FaixaDoPlano';
import { trilhaDoPlano } from '../plano/trilha';
import { usePlanoEditor } from '../plano/usePlanoEditor';

/** O aviso de leitura, o mesmo padrão do questionário sem `QUESTIONARIO_ALTERAR` ("Você pode ver …, mas não alterá-lo."). */
export function AvisoDeLeitura({ oQue }: { oQue: string }) {
  return <Texto variante="suave">Você pode ver {oQue}, mas não alterá-lo.</Texto>;
}

/**
 * A mobilidade (do aluno ou modelo) só para ler (R1130-C26): os cartões da tela do aluno (`aluno/PecasDaMobilidade`), sem
 * nenhum controle de escrita. O conteúdo passa por `mobilidadeParaApi`, como na prévia do editor. "Ver vídeo" abre fora do
 * app, sem token nem cookie, como na tela do aluno.
 */
export function MobilidadeEmLeitura({ conteudo }: { conteudo: ConteudoMobilidade }) {
  const { avisar } = useAviso();
  const api = mobilidadeParaApi(conteudo);
  const abrirVideo = (url: string) => {
    void abrirLinkExterno(url).then((ok) => { if (!ok) avisar('Não foi possível abrir o vídeo.', 'perigo'); });
  };
  if (!api.orientacoes?.trim() && api.secoes.length === 0) return <Vazio titulo="Sem itens" texto="Ainda não há seções nem itens de mobilidade." />;
  return (
    <View style={estilos.pilha}>
      <CartaoDasOrientacoesDaMobilidade texto={api.orientacoes} />
      {api.secoes.map((s) => <CartaoDaSecaoDaMobilidade key={s.uid} secao={s} aoVerVideo={abrirVideo} />)}
    </View>
  );
}

/**
 * Visualização do plano de mobilidade do aluno (rota `/treinador/mobilidades/[id]`): o rascunho atual, só leitura, sem
 * Salvar, Publicar, Modelos nem arrastar. Com `TREINO_ALTERAR`, "Editar" leva ao `…/editar`; sem, o aviso de leitura. A API
 * recusa a escrita de qualquer forma.
 */
export default function PlanoDeMobilidadeSomenteLeitura() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const editor = usePlanoEditor<ConteudoMobilidade>('mobilidade', id, normalizarMobilidade);
  const nomeDoAluno = useNomeDoAluno(editor.estado?.plano.alunoId);
  const podeEditar = useSessao().pode(PERMISSOES_DO_PLANO.mobilidade.alterar);
  const estado = editor.estado;
  if (!estado) {
    return (
      <Tela bordas={['top']} largura={LARGURA_EDITOR}>
        <Cabecalho titulo="Plano de mobilidade" voltar="/treinador/alunos" />
        {editor.erroCarga ? <MensagemErro texto={textoDoErro(editor.erroCarga)} erro={editor.erroCarga} tentarDeNovo={editor.recarregar}
          acao={{ rotulo: 'Voltar à lista', aoTocar: () => router.navigate('/treinador/alunos') }} /> : <Esqueleto />}
      </Tela>
    );
  }
  const titulo = tituloDoPlanoDoAluno('mobilidade', nomeDoAluno);
  return (
    <Tela bordas={['top']} largura={LARGURA_EDITOR}>
      <Cabecalho titulo={titulo} subtitulo={estado.plano.titulo} descricao="Os itens de alongamento e mobilidade do aluno, como estão no rascunho. O aluno só vê o que foi publicado."
        trilha={trilhaDoPlano(false, estado.plano.alunoId, titulo)} voltar={`/treinador/alunos/${estado.plano.alunoId}`}
        acoes={podeEditar ? <Botao rotulo="Editar" tipo="acao" Icone={Pencil} aoTocar={() => router.push(rotaDoEditor('mobilidade', id))} /> : undefined} />
      {podeEditar ? null : <AvisoDeLeitura oQue="este plano" />}
      <MobilidadeEmLeitura conteudo={estado.conteudo} />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
});
