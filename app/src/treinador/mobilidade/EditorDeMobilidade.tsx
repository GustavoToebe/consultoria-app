import { router, useLocalSearchParams } from 'expo-router';
import { FileText, NotebookTabs } from 'lucide-react-native';
import { useState } from 'react';

import { salvarPlanoComoReceita } from '../../api/rotas';
import type { ResultadoValidacao } from '../../api/tipos';
import { textoDoResumo, trazerMobilidadeParaOEditor } from '../../dominio/importarMobilidadeDeTexto';
import { aplicarModeloDeMobilidade, type ConteudoMobilidade, normalizarMobilidade } from '../../dominio/mobilidade';
import { avisoDoPlanoDoAluno, tituloDoPlanoDoAluno } from '../../dominio/planoDoAluno';
import { rotuloDaPasta, subtituloVisivel } from '../../dominio/cabecalhoDoEditor';
import { uidsDoPrimeiroProblema } from '../../dominio/problemasDoPlano';
import { resumoDasPendencias } from '../../dominio/pontosParaRevisar';
import { juntarValidacoes, problemasDaMobilidade, validarMobilidade } from '../../dominio/resumoDaMobilidade';
import { situacaoDoRascunho } from '../../dominio/resumoDoQuestionario';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { LARGURA_EDITOR } from '../../tema/tokens';
import { Folha } from '../../ui/Folha';
import { Tela } from '../../ui/Tela';
import { FolhaReceitas } from '../FolhaReceitas';
import { FolhaSalvarReceita } from '../FolhaSalvarReceita';
import { avisoModeloSalvo, rotuloSalvarComo } from '../planejamento/modelos';
import { AtualizacaoDoPlano } from '../plano/AtualizacaoDoPlano';
import { BarraDesfazer, type Desfazer } from '../plano/BarraDesfazer';
import { ConfiguracaoDoPlano } from '../plano/ConfiguracaoDoPlano';
import { OpcaoDeModelo } from '../plano/OpcaoDeModelo';
import { useVoltarParaAPasta } from '../plano/VoltarParaAPasta';
import { BotaoDeEstadoDaValidacao } from '../plano/BotaoDeEstadoDaValidacao';
import { ProblemasDoPlano, TopoDoPlano } from '../plano/TopoPlano';
import { TelaDoEditor, useCabecalhoUnico } from '../plano/TelaDoEditor';
import { useNomeDoAluno } from '../plano/FaixaDoPlano';
import { trilhaDoPlano } from '../plano/trilha';
import { usePlanoEditor } from '../plano/usePlanoEditor';
import { FolhaColarMobilidade } from './FolhaColarMobilidade';
import { focarCampoDaMobilidade } from './irAoCampoDaMobilidade';
import { SecoesDeMobilidade } from './SecoesDeMobilidade';
import { OrientacoesDaMobilidade } from './SobreAMobilidade';

/**
 * Editor do plano de mobilidade do aluno: mesmo ciclo do treino e da dieta (salvar rascunho, validar, publicar
 * versão imutável, PDF do rascunho ou da versão publicada pelo `TopoDoPlano`, o arranjo do treino do aluno desde 10/12), com as seções e itens do modelo de
 * mobilidade. "Modelos" (como no treino e na dieta) usa um modelo de mobilidade no rascunho, com "Desfazer", ou guarda o
 * rascunho como modelo no Planejamento. "Ver como o aluno vê" fica no Resumo das seções (`SecoesDeMobilidade`), não na barra.
 */
export default function EditorDeMobilidade() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const editor = usePlanoEditor<ConteudoMobilidade>('mobilidade', id, normalizarMobilidade);
  const nomeDoAluno = useNomeDoAluno(editor.estado?.plano.alunoId);
  const { avisar } = useAviso();
  const { temFuncionalidade } = useSessao();
  // Resultado do servidor (Validar, Publicar) com o conteúdo a que se refere: editou, a lista volta à validação local (como no treino).
  const [servidor, setServidor] = useState<{ resultado: ResultadoValidacao; para: ConteudoMobilidade } | null>(null);
  // Depois do 1º toque no botão de estado, a lista de problemas fica aberta e acompanha a edição, até "Fechar".
  const [verificando, setVerificando] = useState(false);
  const [irPara, setIrPara] = useState<{ uids: string[]; vez: number } | null>(null);
  const [desfazer, setDesfazer] = useState<Desfazer<ConteudoMobilidade> | null>(null);
  const [modelos, setModelos] = useState(false);
  const [folha, setFolha] = useState<'usar' | 'salvar' | 'colar' | null>(null);
  const cabecalhoUnico = useCabecalhoUnico();
  const pasta = useVoltarParaAPasta(editor.estado?.plano.alunoId ?? '', editor.estado?.plano.pastaId);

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
  // Fora do plano a mobilidade abre só para consulta (a API recusa salvar): sem "Modelos", como sem Salvar e Publicar.
  const escritaLiberada = temFuncionalidade('MOBILIDADE');
  // Plano do aluno (10/12, o arranjo do treino do aluno): a frase "Esta mobilidade é só deste aluno…" mora no ⓘ do título, a
  // pasta é um passo da trilha pelo período e o nome do plano só aparece quando diz algo além do título.
  const doAluno = {
    titulo,
    descricao: `Monte os itens de alongamento e mobilidade, com prescrição e vídeo, em rascunho. O aluno só vê o que você publica e marca o que fez. ${avisoDoPlanoDoAluno('mobilidade')}`,
    trilha: trilhaDoPlano(false, estado.plano.alunoId, titulo, pasta ? { rotulo: rotuloDaPasta({ inicio: estado.plano.inicio, fim: estado.plano.fim }), href: pasta.href, aoTocar: pasta.voltar } : undefined),
    subtitulo: subtituloVisivel(titulo, estado.plano.titulo),
    voltar: pasta?.href ?? `/treinador/alunos/${estado.plano.alunoId}`,
    aoVoltar: pasta?.voltar,
  } as const;
  // A validação do treino (11/12): as regras de `validarMobilidade` (as mesmas pendências do Resumo) com o resultado do servidor
  // do conteúdo de agora. Verde "Pronto para publicar"; âmbar "N problemas para publicar" (erros, que a API recusa ao publicar)
  // ou "N pontos para revisar" (avisos). O toque valida no servidor, abre a lista de problemas e leva ao primeiro: a seção, o
  // item aberto e o foco no campo. Publicar segue a regra do treino, na API: erro bloqueia, aviso pede confirmação.
  const local = validarMobilidade(estado.conteudo);
  const doServidor = servidor && servidor.para === estado.conteudo ? servidor.resultado : null;
  const problemas = doServidor ? juntarValidacoes(doServidor, local) : verificando ? local : null;
  const pendencias = problemasDaMobilidade(estado.conteudo);
  const estadoDaValidacao = resumoDasPendencias({ erros: juntarValidacoes(doServidor ?? { erros: [], avisos: [] }, local).erros, pontos: pendencias.filter((p) => !p.erro), modelo: false });
  const irAoProblema = (uids: string[], caminho?: string) => {
    setIrPara((p) => ({ uids, vez: (p?.vez ?? 0) + 1 }));
    if (caminho) focarCampoDaMobilidade(estado.conteudo.secoes, caminho);
  };
  const aoProblemas = (r: ResultadoValidacao | null) => {
    setServidor(r ? { resultado: r, para: estado.conteudo } : null);
    if (!r) setVerificando(false);
  };
  const topoDoAluno = (comCabecalho: boolean) => (
    <TopoDoPlano tipo="mobilidade" editor={editor} aoProblemas={aoProblemas} nomeDoAluno={nomeDoAluno} cabecalho={comCabecalho ? doAluno : undefined}
      validacao={(validar, validando) => (
        <BotaoDeEstadoDaValidacao texto={estadoDaValidacao.texto} pronto={!estadoDaValidacao.alvo} validando={validando}
          rotuloAcessivel={`${estadoDaValidacao.texto} · Validar${estadoDaValidacao.alvo ? ' · Ir à primeira pendência' : ''}`}
          aoTocar={() => {
            setVerificando(true);
            validar();
            const alvo = estadoDaValidacao.alvo;
            if (!alvo) return;
            const caminho = alvo.tipo === 'ponto' ? alvo.ponto.caminho : (local.erros[0] ?? doServidor?.erros[0])?.caminho;
            if (caminho) irAoProblema(uidsDoPrimeiroProblema(estado.conteudo, [{ caminho, mensagem: '' }]), caminho);
          }} />
      )} />
  );

  return (
    <TelaDoEditor
      // A receita do treino (30/11): índice | seção | Resumo enchem a área (sem teto nem margem dos lados), com a 3ª coluna
      // da faixa larga em diante, como o editor de treino do aluno. 10/12: o cabeçalho com as ações rola com a página.
      colunas
      tresDesde="larga"
      cabecalhoRola
      cabecalho={cabecalhoUnico ? topoDoAluno(true) : <Cabecalho {...doAluno} />}
      barra={cabecalhoUnico ? null : topoDoAluno(false)}>
      {/* Plano de uma pasta: lê a atualização sem perder o rascunho (reunião de 30/10); a volta à pasta é a seta e a trilha. */}
      {estado.plano.pastaId ? <AtualizacaoDoPlano cartao alunoId={estado.plano.alunoId} pastaId={estado.plano.pastaId} /> : null}
      {/* A mesma ordem do treino e da dieta: pasta, problemas, o plano. */}
      <ProblemasDoPlano editor={editor} problemas={problemas} aoProblemas={aoProblemas} aoIrAoPrimeiro={irAoProblema} />
      {/* Um cartão só no topo (19/11): título (com o período da pasta na dica, 10/12) e as Orientações na largura toda. */}
      <ConfiguracaoDoPlano editor={editor} periodoNaDica descricao="Título, período e orientações da mobilidade.">
        <OrientacoesDaMobilidade larguraToda valor={estado.conteudo.orientacoes} aoMudar={(orientacoes) => editor.alterarConteudo((c) => ({ ...c, orientacoes }))} />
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
        acoes={escritaLiberada ? <>
          <Botao rotulo="Modelos" tipo="secundario" Icone={NotebookTabs} aoTocar={() => setModelos(true)} />
          {/* O "Colar treino (Docs / PDF)" da mobilidade (11/12): a Folha só mexe no rascunho, com Desfazer. */}
          <Botao rotulo="Colar mobilidade (Docs / PDF)" tipo="secundario" Icone={FileText} aoTocar={() => setFolha('colar')} />
        </> : null} />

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
            const rotulo = `Modelo “${r.nome}” aplicado.`;
            setDesfazer({ rotulo, conteudo: estado.conteudo });
            editor.alterarConteudo((a) => aplicarModeloDeMobilidade(a, r.conteudo), { rotulo });
          }}
        />
      ) : null}
      {folha === 'colar' ? (
        <FolhaColarMobilidade
          conteudo={estado.conteudo}
          aoFechar={() => setFolha(null)}
          aoTrazer={(lidas) => {
            if (lidas.length === 0) return;
            setFolha(null);
            const rotulo = 'Mobilidade colada trazida para o editor.';
            setDesfazer({ rotulo, conteudo: estado.conteudo });
            editor.alterarConteudo((a) => trazerMobilidadeParaOEditor(a, lidas), { rotulo });
            setIrPara((p) => ({ uids: [lidas[0].uid], vez: (p?.vez ?? 0) + 1 }));
            avisar(`Mobilidade trazida: ${textoDoResumo({ secoes: lidas.length, itens: lidas.reduce((n, s) => n + s.itens.length, 0) })}. Confira e salve o rascunho.`, 'sucesso');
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
