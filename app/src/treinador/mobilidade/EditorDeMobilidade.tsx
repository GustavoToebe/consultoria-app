import { router, useLocalSearchParams } from 'expo-router';
import { NotebookTabs } from 'lucide-react-native';
import { useState } from 'react';

import { salvarPlanoComoReceita } from '../../api/rotas';
import type { ResultadoValidacao } from '../../api/tipos';
import { BLOCO_DA_MOBILIDADE } from '../../dominio/colunasDaMobilidade';
import { aplicarModeloDeMobilidade, type ConteudoMobilidade, normalizarMobilidade } from '../../dominio/mobilidade';
import { tituloDoPlanoDoAluno } from '../../dominio/planoDoAluno';
import { situacaoDoRascunho } from '../../dominio/resumoDoQuestionario';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Tela } from '../../ui/Tela';
import { FolhaReceitas } from '../FolhaReceitas';
import { FolhaSalvarReceita } from '../FolhaSalvarReceita';
import { avisoModeloSalvo, rotuloSalvarComo } from '../planejamento/modelos';
import { AtualizacaoDoPlano } from '../plano/AtualizacaoDoPlano';
import { BarraDesfazer, type Desfazer } from '../plano/BarraDesfazer';
import { ConfiguracaoDoPlano } from '../plano/ConfiguracaoDoPlano';
import { OpcaoDeModelo } from '../plano/OpcaoDeModelo';
import { VoltarParaAPasta } from '../plano/VoltarParaAPasta';
import { BarraDoPlano, ProblemasDoPlano } from '../plano/TopoPlano';
import { TelaDoEditor } from '../plano/TelaDoEditor';
import { FaixaDoPlanoDoAluno, useNomeDoAluno } from '../plano/FaixaDoPlano';
import { trilhaDoPlano } from '../plano/trilha';
import { usePlanoEditor } from '../plano/usePlanoEditor';
import { SecoesDeMobilidade } from './SecoesDeMobilidade';
import { OrientacoesDaMobilidade } from './SobreAMobilidade';

/**
 * Editor do plano de mobilidade do aluno: mesmo ciclo do treino e da dieta (salvar rascunho, validar, publicar
 * versão imutável, PDF do rascunho ou da versão publicada pela `BarraDoPlano`), com as seções e itens do modelo de
 * mobilidade. "Modelos" (como no treino e na dieta) usa um modelo de mobilidade no rascunho, com "Desfazer", ou guarda o
 * rascunho como modelo no Planejamento. Não há "Ver como o aluno" na mobilidade: com a linha a partir de 1440 px a prévia ao vivo
 * fica ao lado da seção (`SecoesDeMobilidade`).
 */
export default function EditorDeMobilidade() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const editor = usePlanoEditor<ConteudoMobilidade>('mobilidade', id, normalizarMobilidade);
  const nomeDoAluno = useNomeDoAluno(editor.estado?.plano.alunoId);
  const { avisar } = useAviso();
  const { temFuncionalidade } = useSessao();
  const [problemas, setProblemas] = useState<ResultadoValidacao | null>(null);
  const [irPara, setIrPara] = useState<{ uids: string[]; vez: number } | null>(null);
  const [desfazer, setDesfazer] = useState<Desfazer<ConteudoMobilidade> | null>(null);
  const [modelos, setModelos] = useState(false);
  const [folha, setFolha] = useState<'usar' | 'salvar' | null>(null);

  const estado = editor.estado;
  if (!estado) {
    return (
      <Tela bordas={['top']} largura={BLOCO_DA_MOBILIDADE}>
        <Cabecalho titulo="Plano de mobilidade" voltar="/treinador/alunos" />
        {editor.erroCarga ? <MensagemErro texto={textoDoErro(editor.erroCarga)} erro={editor.erroCarga} tentarDeNovo={editor.recarregar}
          acao={{ rotulo: 'Voltar à lista', aoTocar: () => router.navigate('/treinador/alunos') }} /> : <Esqueleto />}
      </Tela>
    );
  }

  const titulo = tituloDoPlanoDoAluno('mobilidade', nomeDoAluno);
  // Fora do plano a mobilidade abre só para consulta (a API recusa salvar): sem "Modelos", como sem Salvar e Publicar.
  const escritaLiberada = temFuncionalidade('MOBILIDADE');

  return (
    <TelaDoEditor
      colunas
      // O bloco (cabeçalho, barra e colunas) para na soma dos máximos de índice | seção | prévia (2428), centralizado.
      largura={BLOCO_DA_MOBILIDADE}
      cabecalho={<Cabecalho titulo={titulo} descricao="Monte os itens de alongamento e mobilidade, com prescrição e vídeo, em rascunho. O aluno só vê o que você publica e marca o que fez." trilha={trilhaDoPlano(false, estado.plano.alunoId, titulo)} subtitulo={estado.plano.titulo} voltar={`/treinador/alunos/${estado.plano.alunoId}`} />}
      barra={<BarraDoPlano tipo="mobilidade" editor={editor} aoProblemas={setProblemas} />}>
      {/* Plano de uma pasta: volta à Folha dela e lê a atualização sem perder o rascunho (reunião de 30/10). */}
      {estado.plano.pastaId ? (
        <LinhaDeAcoes>
          <VoltarParaAPasta alunoId={estado.plano.alunoId} pastaId={estado.plano.pastaId} />
          <AtualizacaoDoPlano alunoId={estado.plano.alunoId} pastaId={estado.plano.pastaId} />
        </LinhaDeAcoes>
      ) : null}
      {/* A mesma ordem do treino e da dieta: pasta, problemas, de quem é o plano, o plano. */}
      <ProblemasDoPlano editor={editor} problemas={problemas} aoProblemas={setProblemas}
        aoIrAoPrimeiro={(uids) => setIrPara((p) => ({ uids, vez: (p?.vez ?? 0) + 1 }))} />
      <FaixaDoPlanoDoAluno tipo="mobilidade" />
      {/* Um cartão só no topo (19/11): título, período e as Orientações (as do plano, que o modelo aplicado não troca). */}
      <ConfiguracaoDoPlano editor={editor} descricao="Título, período e orientações da mobilidade.">
        <OrientacoesDaMobilidade valor={estado.conteudo.orientacoes} aoMudar={(orientacoes) => editor.alterarConteudo((c) => ({ ...c, orientacoes }))} />
      </ConfiguracaoDoPlano>
      {/* O modelo aplicado troca as seções inteiras: o Desfazer fica logo acima delas. */}
      {desfazer ? (
        <BarraDesfazer
          desfazer={desfazer}
          aoDesfazer={() => {
            const anterior = desfazer.conteudo;
            setDesfazer(null);
            editor.alterarConteudo(() => anterior);
          }}
          aoFechar={() => setDesfazer(null)}
        />
      ) : null}
      <SecoesDeMobilidade conteudo={estado.conteudo} aoMudar={(c) => editor.alterarConteudo(() => c)} irPara={irPara}
        situacao={situacaoDoRascunho(estado.plano.versaoPublicada, estado.plano.rascunhoAlteradoDepoisDePublicar || (estado.plano.versaoPublicada > 0 && editor.pendente))}
        acoes={escritaLiberada ? <Botao rotulo="Modelos" tipo="secundario" Icone={NotebookTabs} aoTocar={() => setModelos(true)} /> : null} />

      {modelos ? (
        <Folha visivel titulo="Modelos" aoFechar={() => setModelos(false)}>
          <OpcaoDeModelo
            titulo="Usar modelo de mobilidade"
            descricao="Troca as seções do plano pelas do modelo (as orientações ficam). Dá para desfazer."
            aoEscolher={() => { setModelos(false); setFolha('usar'); }}
          />
          <OpcaoDeModelo
            titulo={rotuloSalvarComo('MOBILIDADE')}
            descricao="Guarda as seções e os itens deste rascunho para reutilizar. O plano continua igual."
            aoEscolher={() => { setModelos(false); setFolha('salvar'); }}
          />
        </Folha>
      ) : null}
      {folha === 'usar' ? (
        <FolhaReceitas
          tipo="MOBILIDADE"
          titulo="Usar modelo de mobilidade"
          explicacao="As seções do plano são trocadas pelas do modelo (as orientações ficam). Dá para desfazer logo depois."
          aoFechar={() => setFolha(null)}
          aoUsar={(r) => {
            setFolha(null);
            setDesfazer({ rotulo: `Modelo “${r.nome}” aplicado.`, conteudo: estado.conteudo });
            editor.alterarConteudo((a) => aplicarModeloDeMobilidade(a, r.conteudo));
          }}
        />
      ) : null}
      {folha === 'salvar' && id ? (
        <FolhaSalvarReceita
          titulo={rotuloSalvarComo('MOBILIDADE')}
          explicacao="Guarda as seções e os itens do rascunho como modelo de mobilidade no Planejamento. O plano continua igual."
          aoFechar={() => setFolha(null)}
          aoSalvar={async (nome, descricao) => {
            if (!(await editor.salvar())) throw new Error('Não deu para salvar o rascunho antes.');
            await salvarPlanoComoReceita('mobilidade', id, nome, descricao);
            setFolha(null);
            avisar(avisoModeloSalvo('MOBILIDADE'), 'sucesso');
          }}
        />
      ) : null}
    </TelaDoEditor>
  );
}
