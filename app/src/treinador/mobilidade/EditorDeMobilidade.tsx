import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';

import { salvarPlanoComoReceita } from '../../api/rotas';
import type { ResultadoValidacao } from '../../api/tipos';
import { textoDoResumo, trazerMobilidadeParaOEditor } from '../../dominio/importarMobilidadeDeTexto';
import { aplicarModeloDeMobilidade, type ConteudoMobilidade, normalizarMobilidade } from '../../dominio/mobilidade';
import { uidsDoPrimeiroProblema } from '../../dominio/problemasDoPlano';
import { resumoDasPendencias } from '../../dominio/pontosParaRevisar';
import { juntarValidacoes, problemasDaMobilidade, validarMobilidade } from '../../dominio/resumoDaMobilidade';
import { situacaoDoRascunho } from '../../dominio/resumoDoQuestionario';
import { useSessao } from '../../sessao/SessaoProvider';
import { Folha } from '../../ui/Folha';
import { FolhaReceitas } from '../FolhaReceitas';
import { resumoDaMobilidade } from '../../dominio/resumoDaConfiguracao';
import { FolhaSalvarReceita } from '../FolhaSalvarReceita';
import { rotuloSalvarComo } from '../planejamento/modelos';
import { BarraDesfazer, type Desfazer } from '../plano/BarraDesfazer';
import { ConfiguracaoDoPlano } from '../plano/ConfiguracaoDoPlano';
import { OpcaoDeModelo } from '../plano/OpcaoDeModelo';
import { useVoltarParaAPasta } from '../plano/VoltarParaAPasta';
import { BotaoDeEstadoDaValidacao } from '../plano/BotaoDeEstadoDaValidacao';
import { ProblemasDoPlano, TopoDoPlano } from '../plano/TopoPlano';
import { useResumoNaSessao } from '../plano/cacheDosPlanos';
import { cabecalhoDoPlanoDoAluno, ConteudoDaMoldura, EditorCarregando } from '../plano/MolduraDoEditor';
import { useNomeDoAluno } from '../plano/FaixaDoPlano';
import { usePlanoEditor } from '../plano/usePlanoEditor';
import { FolhaTrazerMobilidade } from './FolhaTrazerMobilidade';
import { focarCampoDaMobilidade } from './irAoCampoDaMobilidade';
import { EditorDaMobilidade } from './EditorDaMobilidade';
import { useAtalhosDeDesfazer } from '../../ui/useAtalhosDeDesfazer';
import { LARGURA_EDITOR } from '../../tema/tokens';
import { Cabecalho } from '../../ui/Cabecalho';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Tela } from '../../ui/Tela';
import { CuidadosNoAlto } from '../../ui/AlertaDeCuidado';
import { ComCuidadosDoAluno } from '../treino/ComCuidadosDoAluno';
import { gerarPdfDoPlano } from '../gerarPdf';
import { TelaDaVisualizacao, visibilidadeDoEstado } from '../plano/TelaDaVisualizacao';
import { OrientacoesDaMobilidade } from './SobreAMobilidade';


const semEfeito = () => undefined;
/**
 * Editor do plano de mobilidade do aluno: mesmo ciclo do treino e da dieta (salvar rascunho, validar, publicar
 * versão imutável, PDF do rascunho ou da versão publicada pelo `TopoDoPlano`, o arranjo do treino do aluno desde 10/12), com as seções e itens do modelo de
 * mobilidade. "Modelos" (como no treino e na dieta) usa um modelo de mobilidade no rascunho, com "Desfazer", ou guarda o
 * rascunho como modelo no Planejamento. "Ver como o aluno" fica na barra, como no treino e na dieta (21/12), e segue no Resumo das seções (`EditorDaMobilidade`).
 */
export default function EditorDeMobilidade({ leitura }: {
  /** Visualização = o editor em leitura (14/12): a casca da visualização e o corpo sem campos nem ações de escrita. */
  leitura?: { descricao: string; editar: Href | null };
} = {}) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const editorBruto = usePlanoEditor<ConteudoMobilidade>('mobilidade', id, normalizarMobilidade);
  // Em leitura a escrita para na raiz: nenhuma alteração chega ao rascunho.
  const editor: typeof editorBruto = leitura ? { ...editorBruto, alterarConteudo: () => undefined, alterar: () => undefined } : editorBruto;
  // Ctrl+Z / Ctrl+Y, como no editor de treino (o "Desfazer"/"Refazer" do topo já existe).
  useAtalhosDeDesfazer(leitura ? semEfeito : editorBruto.desfazer, leitura ? semEfeito : editorBruto.refazer);
  // O plano na tela ou, enquanto ele chega, o resumo já conhecido (listas da pasta): o topo da moldura troca na hora.
  const resumoGuardado = useResumoNaSessao('mobilidade', id);
  const planoNaTela = editor.estado?.plano ?? resumoGuardado;
  const nomeDoAluno = useNomeDoAluno(planoNaTela?.alunoId);
  const { temFuncionalidade } = useSessao();
  // Resultado do servidor (Validar, Publicar) com o conteúdo a que se refere: editou, a lista volta à validação local (como no treino).
  const [servidor, setServidor] = useState<{ resultado: ResultadoValidacao; para: ConteudoMobilidade } | null>(null);
  // Depois do 1º toque no botão de estado, a lista de problemas fica aberta e acompanha a edição, até "Fechar".
  const [verificando, setVerificando] = useState(false);
  const [irPara, setIrPara] = useState<{ uids: string[]; vez: number } | null>(null);
  // Pendência num campo da Configuração do plano (o título): remonta o cartão aberto (`vez`) e foca o campo.
  const [aberturaDaConfiguracao, setAberturaDaConfiguracao] = useState({ vez: 0, caminho: null as string | null });
  const [desfazer, setDesfazer] = useState<Desfazer<ConteudoMobilidade> | null>(null);
  const [modelos, setModelos] = useState(false);
  const [folha, setFolha] = useState<'usar' | 'salvar' | 'pronto' | null>(null);
  const pasta = useVoltarParaAPasta(planoNaTela?.alunoId ?? '', planoNaTela?.pastaId);
  // Plano do aluno (10/12, o arranjo do treino do aluno): trilha pela pasta, título e a frase do plano no ⓘ.
  const doAluno = cabecalhoDoPlanoDoAluno('mobilidade', planoNaTela, nomeDoAluno, pasta);

  const estado = editor.estado;
  if (!estado && leitura) {
    return (
      <Tela bordas={['top']} largura={LARGURA_EDITOR}>
        <Cabecalho {...doAluno} />
        {editor.erroCarga ? <MensagemErro texto={textoDoErro(editor.erroCarga)} erro={editor.erroCarga} tentarDeNovo={editor.recarregar}
          acao={{ rotulo: 'Voltar à lista', aoTocar: () => router.navigate('/treinador/alunos') }} /> : <Esqueleto />}
      </Tela>
    );
  }
  if (!estado) {
    return <EditorCarregando tipo="mobilidade" plano={planoNaTela} cabecalho={doAluno} erro={editor.erroCarga} tentarDeNovo={editor.recarregar} tresDesde="larga" />;
  }

  // Fora do plano a mobilidade abre só para consulta (a API recusa salvar): sem "Modelos", como sem Salvar e Publicar.
  const escritaLiberada = temFuncionalidade('MOBILIDADE');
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
    // Pendência fora das seções (o título): abre a Configuração do plano e foca o campo dela.
    if (caminho && !caminho.startsWith('secoes')) {
      setAberturaDaConfiguracao((a) => ({ vez: a.vez + 1, caminho }));
      return;
    }
    setIrPara((p) => ({ uids, vez: (p?.vez ?? 0) + 1 }));
    if (caminho) focarCampoDaMobilidade(estado.conteudo.secoes, caminho);
  };
  const aoProblemas = (r: ResultadoValidacao | null) => {
    setServidor(r ? { resultado: r, para: estado.conteudo } : null);
    if (!r) setVerificando(false);
  };
  const topoDoAluno = (
    <TopoDoPlano tipo="mobilidade" editor={editor} aoProblemas={aoProblemas} cabecalho={doAluno}
      validacao={(validar, validando, forma) => (
        <BotaoDeEstadoDaValidacao texto={estadoDaValidacao.texto} pronto={!estadoDaValidacao.alvo} validando={validando} forma={forma}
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

  if (leitura) {
    const p = estado.plano;
    return (
      <ComCuidadosDoAluno alunoId={p.alunoId}>
        <TelaDaVisualizacao colunas cabecalho={{ ...doAluno, descricao: leitura.descricao }} visibilidade={visibilidadeDoEstado(estado)}
          previa={() => ({ tipo: 'mobilidade', conteudo: estado.conteudo })}
          pdf={{ versao: p.versaoPublicada, gerar: async () => { await gerarPdfDoPlano('mobilidade', p, estado.conteudo); } }} editar={leitura.editar}>
          <ConfiguracaoDoPlano editor={editor} leitura resumo={resumoDaMobilidade(estado.conteudo.orientacoes)}
            blocos={[{ titulo: 'Orientações', largo: true, conteudo: <CampoLeitura rotulo="Orientações" valor={estado.conteudo.orientacoes.trim()} /> }]} />
          <CuidadosNoAlto />
          <EditorDaMobilidade conteudo={estado.conteudo} leitura situacao={situacaoDoRascunho(p.versaoPublicada, p.rascunhoAlteradoDepoisDePublicar)} />
        </TelaDaVisualizacao>
      </ComCuidadosDoAluno>
    );
  }
  return (
    // A receita do treino (30/11): índice | seção | Resumo enchem a área (sem teto nem margem dos lados), com a 3ª coluna
    // da faixa larga em diante, como o editor de treino do aluno. O cabeçalho (com as ações, que rola com a página), o
    // seletor da pasta e o cartão da atualização são da moldura (11/12), que não desmonta na troca de plano.
    <ComCuidadosDoAluno alunoId={estado.plano.alunoId}>
      <ConteudoDaMoldura colunas tresDesde="larga">
        {topoDoAluno}
        {/* A mesma ordem do treino e da dieta: pasta, problemas, o plano. */}
        <ProblemasDoPlano editor={editor} problemas={problemas} aoProblemas={aoProblemas} aoIrAoPrimeiro={irAoProblema} />
        {/* O arranjo comum dos três editores (22/12): o bloco Plano (título e período da pasta) e as Orientações ao lado. */}
        <ConfiguracaoDoPlano key={`configuracao-${aberturaDaConfiguracao.vez}`} aberta={aberturaDaConfiguracao.vez > 0} focar={aberturaDaConfiguracao.caminho}
          editor={editor} resumo={resumoDaMobilidade(estado.conteudo.orientacoes)} blocos={[{
            titulo: 'Orientações',
            largo: true,
            conteudo: <OrientacoesDaMobilidade larguraToda valor={estado.conteudo.orientacoes} aoMudar={(orientacoes) => editor.alterarConteudo((c) => ({ ...c, orientacoes }))} />,
          }]} />
        {/* O modelo aplicado troca as seções inteiras: o Desfazer fica logo acima delas. */}
        <CuidadosNoAlto />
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
        <EditorDaMobilidade conteudo={estado.conteudo} aoMudar={(c) => editor.alterarConteudo(() => c)} irPara={irPara}
          situacao={situacaoDoRascunho(estado.plano.versaoPublicada, estado.plano.rascunhoAlteradoDepoisDePublicar || (estado.plano.versaoPublicada > 0 && editor.pendente))}
          aoAbrirModelos={escritaLiberada ? () => setModelos(true) : undefined}
          aoTrazer={escritaLiberada ? () => setFolha('pronto') : undefined} />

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
        {folha === 'pronto' ? (
          <FolhaTrazerMobilidade
            conteudo={estado.conteudo}
            alunoId={estado.plano.alunoId}
            chaveDaLeitura={`mobilidade:${id}`}
            aoFechar={() => setFolha(null)}
            aoTrazer={(lidas) => {
              if (lidas.length === 0) return;
              setFolha(null);
              const rotulo = `Mobilidade trazida: ${textoDoResumo({ secoes: lidas.length, itens: lidas.reduce((n, s) => n + s.itens.length, 0) })}.`;
              setDesfazer({ rotulo, conteudo: estado.conteudo });
              editor.alterarConteudo((a) => trazerMobilidadeParaOEditor(a, lidas), { rotulo });
              setIrPara((p) => ({ uids: [lidas[0].uid], vez: (p?.vez ?? 0) + 1 }));
            }}
          />
        ) : null}
        {folha === 'salvar' && id ? (
          <FolhaSalvarReceita
            tipo="MOBILIDADE"
            titulo={rotuloSalvarComo('MOBILIDADE')}
            explicacao="Guarda as seções e os itens do rascunho como modelo de mobilidade no Planejamento. O plano continua igual."
            aoFechar={() => setFolha(null)}
            aoSalvar={async (nome, descricao) => {
              if (!(await editor.salvar())) throw new Error('Não deu para salvar o rascunho antes.');
              return salvarPlanoComoReceita('mobilidade', id, nome, descricao);
            }}
          />
        ) : null}
      </ConteudoDaMoldura>
    </ComCuidadosDoAluno>
  );
}
