import { NoPlano } from '../../ui/NoPlano';
import { Permitido } from '../../ui/Permitido';
import { CheckCircle2, Eye, FileDown, Loader, Save, Send } from 'lucide-react-native';
import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { baixarFotoDePerfilDoAluno, listarPlanos, versaoPlano } from '../../api/rotas';
import type { ConteudoDieta, ConteudoTreino, Problema, ResultadoValidacao, TipoPlano } from '../../api/tipos';
import { normalizarDieta } from '../../dominio/dieta';
import { localizar } from '../../dominio/caminhos';
import { textoDosProblemas, uidsDoPrimeiroProblema } from '../../dominio/problemasDoPlano';
import { motivoSemPublicar, visibilidadeDoPlano } from '../../dominio/barraDoEditor';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_MENU_EXPANDIDO, LARGURA_MENU_LATERAL, RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { FotoDePerfil } from '../../ui/FotoDePerfil';
import { Cartao } from '../../ui/Cartao';
import { IconeBotao } from '../../ui/IconeBotao';
import { textoDoErro } from '../../ui/erros';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { useRolagem } from '../../ui/RolagemComTopo';
import { Alerta } from '../../ui/Estados';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { gerarPdfDoPlano } from '../gerarPdf';
import { FolhaPdfDieta } from '../../ui/FolhaPdfDieta';
import { PERMISSOES_DO_PLANO } from '../../dominio/permissoes';
import { desfazerDoEditor } from './BotaoDesfazer';
import { useDuasColunas } from './ColunasDoEditor';
import { FolhaVerComoAluno, type PreviaDoPlano } from './FolhaVerComoAluno';
import { GrupoDesfazer } from './GrupoDesfazer';
import { IndicadorDeSalvamento } from './IndicadorDeSalvamento';
import { SeletorDePlanosDaPasta } from './SeletorDePlanosDaPasta';
import { SeloDeVisibilidade } from './SeloDeVisibilidade';
import type { usePlanoEditor } from './usePlanoEditor';
import type { CorpoDaLiberacao } from '../../api/liberacaoDePlano';
import { escolhaInicial, rotuloAgendado, textoDoPublicado, type EscolhaDaLiberacao } from '../../dominio/liberacaoDePlano';
import { FolhaPublicarComData } from './FolhaPublicarComData';
import { useVoltarParaAPasta } from './VoltarParaAPasta';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { avisoDosOutrosPendentes, outrosPendentesDaPasta, planosDaPasta, TIPOS_DA_PASTA } from '../../dominio/publicarPasta';
import { hojeEmBrasilia } from '../../dominio/financeiro';
import { dataSemAnoCorrente } from '../../dominio/periodoCurto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';

type Editor<C> = ReturnType<typeof usePlanoEditor<C>>;

const ROTULO_PUBLICAR: Record<TipoPlano, string> = { treino: 'Publicar treino', dieta: 'Publicar dieta', mobilidade: 'Publicar mobilidade' };

interface Props<C> {
  tipo: TipoPlano;
  editor: Editor<C>;
  /** Resultado da última validação/publicação (o editor destaca os cartões e mostra o `ProblemasDoPlano`). */
  aoProblemas: (r: ResultadoValidacao | null) => void;
}

/**
 * Estado e ações da barra do plano do aluno (validar, PDF, salvar, publicar com a Folha da data, avisos e conflito), sem o
 * desenho: a `BarraDoPlano` (dieta e mobilidade) e o topo do editor de treino (`treino/TopoDoTreino`) arrumam as peças
 * cada um do seu jeito. `paineis` (Folha da publicação, avisos, conflito e PDF da dieta) vai uma vez na tela. Nulo até o
 * plano carregar.
 */
export function useAcoesDoPlano<C>({ tipo, editor, aoProblemas }: Props<C>) {
  const { avisar } = useAviso();
  const unidade = useUnidadeDeCarga();
  const { temFuncionalidade } = useSessao();
  // Mobilidade fora do plano: a API só bloqueia escrita, então o editor abre para consulta, sem salvar nem publicar.
  const escritaLiberada = tipo !== 'mobilidade' || temFuncionalidade('MOBILIDADE');
  const [validando, setValidando] = useState(false);
  const [publicando, setPublicando] = useState(false);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [folhaDieta, setFolhaDieta] = useState(false);
  const [conteudoPdf, setConteudoPdf] = useState<ConteudoDieta | null>(null);
  const [avisos, setAvisos] = useState<Problema[] | null>(null);
  // Publicar (bloco E): a escolha aberta na Folha (nula = fechada), o erro do campo vindo da API e a liberação da última
  // tentativa, que o "Publicar mesmo assim" reenvia igual.
  const [comData, setComData] = useState<EscolhaDaLiberacao | null>(null);
  const [tentou, setTentou] = useState(false);
  const [erroDaData, setErroDaData] = useState<string | null>(null);
  const [liberacao, setLiberacao] = useState<CorpoDaLiberacao | undefined>(undefined);
  // Outros planos da mesma pasta que o aluno ainda não recebe (hotfix 10/12): lidos ao abrir a Folha de publicar.
  const [outrosPendentes, setOutrosPendentes] = useState<TipoPlano[]>([]);
  const pedidoDosOutros = useRef(0);
  const pasta = useVoltarParaAPasta(editor.estado?.plano.alunoId ?? '', editor.estado?.plano.pastaId);
  const e = editor.estado;
  if (!e) return null;
  const ultima = e.versoes[e.versoes.length - 1];

  const validar = () => {
    setValidando(true);
    editor.validar().then(
      (r) => {
        setValidando(false);
        if (!r) {
          avisar(editor.falhaAoSalvar() ?? 'Não deu para salvar o rascunho. Confira o título e as datas.', 'perigo');
          return;
        }
        aoProblemas(r);
        if (!r.erros.length && !r.avisos.length) avisar('Tudo certo para publicar.', 'sucesso');
      },
      (erro: unknown) => {
        setValidando(false);
        avisar(textoDoErro(erro), 'perigo');
      },
    );
  };

  // PDF da última versão publicada (o que o aluno vê); nunca publicado, sai do rascunho marcado como tal.
  const pdf = async () => {
    if (tipo === 'dieta') {
      setFolhaDieta(true);
      if (e.plano.versaoPublicada > 0) {
        setConteudoPdf(null);
        versaoPlano<unknown>('dieta', e.plano.id, e.plano.versaoPublicada)
          .then((v) => setConteudoPdf(normalizarDieta(v.conteudo)))
          .catch((erro: unknown) => avisar(textoDoErro(erro), 'perigo'));
      } else {
        setConteudoPdf(normalizarDieta(e.conteudo));
      }
      return;
    }
    setGerandoPdf(true);
    try {
      if (e.plano.versaoPublicada === 0 && escritaLiberada) await editor.salvar();
      await gerarPdfDoPlano(tipo, e.plano, e.conteudo, undefined, unidade);
    } catch (erro) {
      avisar(textoDoErro(erro), 'perigo');
    } finally {
      setGerandoPdf(false);
    }
  };

  // `comLiberacao` vem da Folha; `{}` = libera na hora e avisa (o padrão da API).
  const publicar = (confirmarAvisos: boolean, comLiberacao?: CorpoDaLiberacao) => {
    setPublicando(true);
    setLiberacao(comLiberacao);
    void editor.publicar(confirmarAvisos, comLiberacao).then((r) => {
      setPublicando(false);
      setAvisos(null);
      if (r.tipo === 'publicado') {
        setComData(null);
        aoProblemas(null);
        avisar(textoDoPublicado(r.numero, r.liberarEm), 'sucesso');
      } else if (r.tipo === 'erros') {
        setComData(null);
        aoProblemas({ erros: r.erros, avisos: [] });
        avisar('Corrija os erros marcados antes de publicar.', 'perigo');
      } else if (r.tipo === 'liberacaoInvalida') {
        setErroDaData(r.mensagem);
      } else if (r.tipo === 'avisos') {
        setAvisos(r.avisos);
      } else {
        // A Folha fecha: o painel de conflito (409) e o aviso ficam na raiz e não podem nascer atrás dela.
        setComData(null);
        avisar(r.mensagem, 'perigo');
      }
    });
  };

  const agendado = e.plano.liberarEm ? rotuloAgendado(e.plano.liberarEm) : null;
  const semPublicarBase = motivoSemPublicar(editor.situacao, { versao: e.plano.versaoPublicada, alterado: e.plano.rascunhoAlteradoDepoisDePublicar, ativo: e.plano.ativo });
  // Com versão agendada o aluno ainda não vê a última: o motivo diz isso e onde mudar a data.
  const semPublicar = semPublicarBase && agendado
    ? `Nada novo para publicar: a v${e.plano.versaoPublicada} está agendada para ${dataSemAnoCorrente(e.plano.liberarEm ?? '', hojeEmBrasilia())}. Para mudar a data, use o ⋯ do plano na pasta.`
    : semPublicarBase;
  const abrirComData = () => {
    setComData(escolhaInicial(e.plano, 'agora'));
    setTentou(false);
    setErroDaData(null);
    setOutrosPendentes([]);
    const pastaId = e.plano.pastaId;
    if (!pastaId || !e.plano.alunoId) return;
    const pedido = ++pedidoDosOutros.current;
    const comMobilidade = temFuncionalidade('MOBILIDADE');
    const outros = TIPOS_DA_PASTA.filter((t) => t !== tipo && (t !== 'mobilidade' || comMobilidade));
    // Lista que falha (sem permissão de ler o tipo, sem conexão) fica desconhecida e não avisa: o aviso é ajuda, não trava.
    void Promise.all(outros.map((t) => listarPlanos(t, e.plano.alunoId).catch(() => null))).then((listas) => {
      if (pedido !== pedidoDosOutros.current) return;
      const porTipo = Object.fromEntries(outros.map((t, i) => [t, listas[i]]));
      setOutrosPendentes(outrosPendentesDaPasta(planosDaPasta(pastaId, porTipo, comMobilidade), e.plano.id));
    });
  };
  const avisoDaPasta = avisoDosOutrosPendentes(outrosPendentes);
  // "Abrir a pasta": salva o rascunho antes (para o "Publicar tudo" levar o que está na tela) e vai à Folha da pasta.
  const abrirAPasta = () => void editor.salvar().then((ok) => {
    if (!ok) {
      avisar(editor.falhaAoSalvar() ?? 'Não foi possível salvar o rascunho. Confira o título e as datas.', 'perigo');
      return;
    }
    setComData(null);
    // Na web a Folha devolve a entrada dela no histórico ao fechar; navegar antes disso seria desfeito pela volta.
    depoisDeFecharAsFolhas(() => pasta?.voltar());
  });
  const painelDeAvisos = (
    <PainelConfirmacao
      visivel={avisos !== null}
      titulo="Publicar com avisos?"
      mensagem="O plano pode ser publicado, mas confira:"
      rotuloConfirmar="Publicar mesmo assim"
      carregando={publicando}
      aoConfirmar={() => publicar(true, liberacao)}
      aoCancelar={() => setAvisos(null)}>
      {(avisos ?? []).map((p, i) => (
        <ItemProblema key={i} conteudo={e.conteudo} problema={p} tipo="atencao" />
      ))}
    </PainelConfirmacao>
  );
  const verComoAluno = (): PreviaDoPlano => {
    const copia = { plano: e.plano, titulo: e.titulo, inicio: e.inicio, fim: e.fim };
    // O `tipo` diz o formato do conteúdo (o editor é genérico).
    return tipo === 'dieta' ? { tipo, estado: { ...copia, conteudo: e.conteudo as ConteudoDieta } } : { tipo: 'treino', estado: { ...copia, conteudo: e.conteudo as ConteudoTreino } };
  };
  const salvar = () => void editor.salvar().then((ok) => avisar(ok ? 'Rascunho salvo.' : (editor.falhaAoSalvar() ?? 'Não foi possível salvar o rascunho. Confira o título e as datas.'), ok ? 'sucesso' : 'perigo'));
  const situacao = editor.situacao;
  const paineis = (
    <>
      {/* Com a Folha aberta o painel nasce dentro dela; fora, ficaria atrás do Modal. */}
      {comData ? (
        <FolhaPublicarComData titulo={ROTULO_PUBLICAR[tipo]} plano={e.plano} escolha={comData} tentou={tentou} erroDaApi={erroDaData} publicando={publicando}
          aoMudar={(v) => { setComData(v); setErroDaData(null); }}
          aoPublicar={(corpo) => { setTentou(true); if (corpo) publicar(false, corpo); }}
          aoFechar={() => setComData(null)}>
          {avisoDaPasta ? (
            <Alerta tom="atencao" texto={avisoDaPasta}>
              {pasta ? <Botao rotulo="Abrir a pasta para publicar tudo" tipo="secundario" desabilitado={publicando} aoTocar={abrirAPasta} /> : null}
            </Alerta>
          ) : null}
          {painelDeAvisos}
        </FolhaPublicarComData>
      ) : painelDeAvisos}
      <PainelConfirmacao
        visivel={situacao === 'conflito'}
        titulo="Este plano foi alterado em outra aba"
        mensagem="Outra pessoa ou outra aba salvou este rascunho depois de você. Recarregue para ver a versão atual; as mudanças feitas aqui desde o último salvamento serão perdidas."
        rotuloConfirmar="Recarregar"
        rotuloCancelar="Fechar"
        aoConfirmar={editor.recarregar}
        aoCancelar={() => undefined}
      />
      {tipo === 'dieta' ? (
        <FolhaPdfDieta
          visivel={folhaDieta}
          aoFechar={() => setFolhaDieta(false)}
          conteudo={conteudoPdf}
          versao={e.plano.versaoPublicada > 0 ? e.plano.versaoPublicada : null}
          aoBaixar={async (lista, variacaoUid) => {
            if (e.plano.versaoPublicada === 0 && escritaLiberada) await editor.salvar();
            await gerarPdfDoPlano(tipo, e.plano, e.conteudo, lista, undefined, variacaoUid);
          }}
        />
      ) : null}
    </>
  );
  return {
    estado: e, ultima, situacao, escritaLiberada, agendado, semPublicar,
    validar, validando, pdf, gerandoPdf, salvar, abrirComData, verComoAluno, paineis,
    comPrevia: tipo === 'treino' || tipo === 'dieta',
    rotuloPublicar: ROTULO_PUBLICAR[tipo],
    permissaoPublicar: PERMISSOES_DO_PLANO[tipo].publicar,
    /** "Salvar rascunho" desabilitado e o porquê (salvo, data inválida, conflito). */
    semSalvar: situacao === 'salvo' || situacao === 'dataInvalida' || situacao === 'conflito',
    motivoSemSalvar: situacao === 'dataInvalida' ? 'Confira o título e as datas.' : situacao === 'conflito' ? 'Recarregue o plano antes.' : situacao === 'salvo' ? 'Já está salvo.' : undefined,
  };
}

/**
 * Largura do cabeçalho a partir da qual "Ver como o aluno" e "PDF" cabem com o rótulo na linha do título (a mesma conta do
 * `treino/TopoDoTreino`: 320 do título mais as ações com o salvamento e o Desfazer/Refazer).
 */
const CABEM_OS_ROTULOS = 1540;

/** Quem só consulta (mobilidade fora do plano): o motivo fica à vista no lugar de Salvar e Publicar. */
const SO_CONSULTA = 'Disponível em outro plano: dá para consultar, mas não salvar nem publicar.';

interface PropsDoTopo<C> extends Props<C> {
  nomeDoAluno: string | null;
  /**
   * Com ele (web a partir de 768 px, `TelaDoEditor cabecalhoRola`): trilha, título com o selo do que o aluno vê e as ações
   * numa faixa só, que rola com a página. Sem ele (celular): a barra fixa, com o estado numa linha e as ações na de baixo.
   */
  cabecalho?: ComponentProps<typeof Cabecalho>;
  /**
   * O botão de estado da validação (`BotaoDeEstadoDaValidacao`), montado pelo editor com a regra dele e o `validar` daqui.
   * Nulo (a dieta antes da primeira validação: não há regra local para dizer "Pronto para publicar"): o "Validar" simples.
   */
  validacao?: (validar: () => void, validando: boolean) => ReactNode;
}

/**
 * Topo do editor do plano de dieta e de mobilidade do aluno (10/12, o arranjo do `treino/TopoDoTreino`, sem a faixa fina de
 * estado): na linha do título, o selo do que o aluno vê depois do ⓘ e a foto do aluno antes do título (só em duas colunas);
 * à direita, "Ver como o aluno" (só dieta) e o PDF discretos (só o ícone quando o rótulo não cabe), a validação, o salvamento
 * ("● Salvo às 14:32"), Desfazer e Refazer, "Salvar rascunho" e "Publicar" (o único primário). O período mora na dica do
 * Título da configuração. Os motivos dos botões desabilitados vão na `DicaDoBotao`. Nada é salvo sozinho.
 * shortcut: o `treino/TopoDoTreino` é o mesmo arranjo com o botão de pendências do treino; juntar os dois quando o dono do treino quiser.
 */
export function TopoDoPlano<C>({ nomeDoAluno, cabecalho, validacao, ...props }: PropsDoTopo<C>) {
  const a = useAcoesDoPlano(props);
  const { editor } = props;
  const duas = useDuasColunas();
  const janela = useWindowDimensions().width;
  const estreito = janela < LARGURA_MENU_LATERAL;
  // Até medir, a janela menos o menu aberto e o recuo (a mesma estimativa da `TelaDoEditor`).
  const [largura, setLargura] = useState<number | null>(null);
  const [previa, setPrevia] = useState<PreviaDoPlano | null>(null);
  if (!a) return null;
  const e = a.estado;
  const comRotulos = !estreito && (largura ?? janela - (janela >= LARGURA_MENU_EXPANDIDO ? 240 : 88) - 32) >= CABEM_OS_ROTULOS;
  const visibilidade = visibilidadeDoPlano({
    versao: e.plano.versaoPublicada, alterado: e.plano.rascunhoAlteradoDepoisDePublicar, publicadoEm: a.ultima?.publicadoEm ?? e.plano.publicadoEm, agendado: a.agendado,
  });
  const salvamento = <IndicadorDeSalvamento situacao={editor.situacao} salvoAs={editor.salvoAs} mensagemDeErro={editor.mensagemDeErro} />;
  const desfazer = <GrupoDesfazer desfazer={desfazerDoEditor(editor)} />;
  // Plano de uma pasta: "Treino · Dieta · Mobilidade" da mesma pasta (11/12), no meio da linha do título ou, no celular, na barra.
  const seletor = e.plano.pastaId ? <SeletorDePlanosDaPasta tipo={props.tipo} plano={e.plano} editor={editor} compacto={!cabecalho} /> : undefined;
  const soConsulta = <Texto variante="suave" style={estilos.soConsulta}>{SO_CONSULTA}</Texto>;

  const acoes = (
    <View style={estilos.acoes} accessibilityRole="toolbar" accessibilityLabel="Ações do editor">
      {a.comPrevia ? (comRotulos
        ? <Botao rotulo="Ver como o aluno" tipo="fantasma" Icone={Eye} aoTocar={() => setPrevia(a.verComoAluno())} />
        : <IconeBotao Icone={Eye} rotulo="Ver como o aluno" aoTocar={() => setPrevia(a.verComoAluno())} />) : null}
      <NoPlano funcionalidade="PDF">
        {comRotulos
          ? <Botao rotulo={e.plano.versaoPublicada ? `PDF v${e.plano.versaoPublicada}` : 'PDF (rascunho)'} tipo="fantasma" Icone={FileDown} carregando={a.gerandoPdf} aoTocar={() => void a.pdf()} />
          : <IconeBotao Icone={a.gerandoPdf ? Loader : FileDown} rotulo={e.plano.versaoPublicada ? `PDF da versão ${e.plano.versaoPublicada}` : 'PDF do rascunho'} desabilitado={a.gerandoPdf} aoTocar={() => void a.pdf()} />}
      </NoPlano>
      {a.escritaLiberada ? (
        <>
          {validacao ? validacao(a.validar, a.validando) : (comRotulos || !estreito
            ? <Botao rotulo="Validar" tipo="fantasma" Icone={CheckCircle2} carregando={a.validando} aoTocar={a.validar} />
            : <IconeBotao Icone={a.validando ? Loader : CheckCircle2} rotulo="Validar" desabilitado={a.validando} aoTocar={a.validar} />)}
          {cabecalho ? <>{salvamento}{desfazer}</> : null}
          <DicaDoBotao rotulo="Salvar rascunho" motivo={a.semSalvar ? a.motivoSemSalvar : undefined}>
            {(m) => (
              <Botao rotulo={estreito ? 'Salvar' : 'Salvar rascunho'} rotuloAcessivel="Salvar rascunho" tipo="secundario" Icone={Save}
                carregando={a.situacao === 'salvando'} desabilitado={a.semSalvar} motivo={m} aoTocar={a.salvar} />
            )}
          </DicaDoBotao>
          <Permitido codigo={a.permissaoPublicar}>
            {/* Só é o principal quando há versão para publicar; publicar abre a Folha com quando o aluno vê (bloco E). */}
            <DicaDoBotao rotulo={a.rotuloPublicar} motivo={a.semPublicar}>
              {(m) => <Botao rotulo={a.rotuloPublicar} tipo={a.semPublicar ? 'secundario' : 'primario'} Icone={Send} desabilitado={!!a.semPublicar} motivo={m} aoTocar={a.abrirComData} />}
            </DicaDoBotao>
          </Permitido>
        </>
      ) : cabecalho ? <>{soConsulta}{salvamento}</> : null}
    </View>
  );

  return (
    <>
      {cabecalho ? (
        // Sobe de camada (o ⓘ abre o balão por cima da configuração, que vem depois na página).
        <View style={estilos.topo} onLayout={(ev) => setLargura(ev.nativeEvent.layout.width)}>
          <Cabecalho {...cabecalho} setaNaTrilha acoesNaLinha acoes={acoes} meio={seletor}
            antesDoTitulo={duas ? (
              <View style={estilos.foto}>
                <FotoDePerfil chave={`perfil:${e.plano.alunoId}`} carregar={() => baixarFotoDePerfilDoAluno(e.plano.alunoId)} nome={nomeDoAluno} tamanho={24} />
              </View>
            ) : undefined}
            depoisDaAjuda={<SeloDeVisibilidade visibilidade={visibilidade} />} />
        </View>
      ) : (
        <View style={estilos.barra}>
          {seletor ? <View style={estilos.linhaDoSeletor}>{seletor}</View> : null}
          {/* Celular: o salvamento, Desfazer/Refazer e o que o aluno vê numa linha; as ações na de baixo. */}
          <View style={estilos.estado} testID="estado-do-editor">
            {salvamento}
            {a.escritaLiberada ? desfazer : null}
            <SeloDeVisibilidade visibilidade={visibilidade} />
          </View>
          {a.escritaLiberada ? null : soConsulta}
          {acoes}
        </View>
      )}
      {previa ? <FolhaVerComoAluno previa={previa} aoFechar={() => setPrevia(null)} /> : null}
      {a.paineis}
    </>
  );
}

/**
 * Resultado da validação, logo abaixo do cabeçalho (dentro da rolagem): "N problemas para publicar · ir ao primeiro"
 * seleciona a sessão/abre o cartão (`aoIrAoPrimeiro`) e rola até ele.
 */
export function ProblemasDoPlano<C>({ editor, problemas, aoProblemas, aoIrAoPrimeiro }: { editor: Editor<C>; problemas: ResultadoValidacao | null; aoProblemas: (r: ResultadoValidacao | null) => void; aoIrAoPrimeiro?: (uids: string[], caminho?: string) => void }) {
  const { rolarAte } = useRolagem();
  const e = editor.estado;
  if (!e || !problemas) return null;
  // Cada erro e aviso leva ao lugar dele (sessão/exercício ou refeição), não só o primeiro.
  const irPara = aoIrAoPrimeiro ? (lista: Problema[]) => { const uids = uidsDoPrimeiroProblema(e.conteudo, lista); aoIrAoPrimeiro(uids, lista[0]?.caminho); rolarAte(uids); } : undefined;
  return <ListaProblemas conteudo={e.conteudo} resultado={problemas} aoFechar={() => aoProblemas(null)} irPara={irPara} />;
}

function ListaProblemas({ conteudo, resultado, aoFechar, irPara }: { conteudo: unknown; resultado: ResultadoValidacao; aoFechar: () => void; irPara?: (lista: Problema[]) => void }) {
  const limpo = !resultado.erros.length && !resultado.avisos.length;
  return (
    <Cartao titulo="Resultado da validação" acoes={<Botao rotulo="Fechar" tipo="fantasma" aoTocar={aoFechar} />}>
      {limpo ? <Selo texto="Sem erros nem avisos" tipo="sucesso" /> : null}
      {resultado.erros.length ? (
        <Alerta tom="perigo">
          {irPara
            ? <Botao rotulo={`${textoDosProblemas(resultado.erros.length)} · ir ao primeiro`} tipo="secundario" aoTocar={() => irPara(resultado.erros)} />
            : <Selo texto={textoDosProblemas(resultado.erros.length)} tipo="perigo" />}
          {resultado.erros.map((p, i) => (
            <ItemProblema key={`e${i}`} conteudo={conteudo} problema={p} tipo="perigo" aoIr={irPara ? () => irPara([p]) : undefined} />
          ))}
        </Alerta>
      ) : null}
      {/* Avisos não impedem publicar: caixa de atenção, separada dos erros. */}
      {resultado.avisos.length ? (
        <Alerta tom="atencao" titulo={resultado.avisos.length === 1 ? '1 aviso' : `${resultado.avisos.length} avisos`}>
          {resultado.avisos.map((p, i) => (
            <ItemProblema key={`a${i}`} conteudo={conteudo} problema={p} tipo="atencao" aoIr={irPara ? () => irPara([p]) : undefined} />
          ))}
        </Alerta>
      ) : null}
    </Cartao>
  );
}

function ItemProblema({ conteudo, problema, tipo, aoIr }: { conteudo: unknown; problema: Problema; tipo: 'perigo' | 'atencao'; aoIr?: () => void }) {
  const { cores } = useTema();
  const onde = localizar(conteudo, problema.caminho).texto;
  return (
    <Pressable disabled={!aoIr} onPress={aoIr} accessibilityRole={aoIr ? 'link' : undefined} accessibilityLabel={aoIr ? `Ir até: ${onde || problema.mensagem}` : undefined}
      style={({ pressed }) => [estilos.problema, { backgroundColor: pressed ? cores.sobre : 'transparent' }]}>
      <Selo texto={tipo === 'perigo' ? 'Erro' : 'Aviso'} tipo={tipo} />
      <View style={estilos.textoProblema}>
        {onde ? <Texto style={estilos.onde}>{onde}</Texto> : null}
        <Texto variante="suave">{problema.mensagem}</Texto>
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  topo: { zIndex: 2 },
  // A foto (24 px) no meio da primeira linha do título (32 px).
  foto: { marginTop: espaco(0.5) },
  barra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  linhaDoSeletor: { flexBasis: '100%' },
  estado: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), flexShrink: 1 },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: espaco(1), marginLeft: 'auto', maxWidth: '100%' },
  soConsulta: { flexShrink: 1 },
  // Linha simples dentro do `Alerta` (24/11, sem a faixa lateral): selo + texto, alinhada ao texto do aviso, sem moldura.
  // O raio só aparece no fundo de pressionado.
  problema: { flexDirection: 'row', gap: espaco(1), alignItems: 'flex-start', paddingVertical: 2, minHeight: 44, borderRadius: RAIO },
  textoProblema: { flex: 1, gap: 2 },
  onde: { fontFamily: fontes.semi, fontSize: 14 },
});
