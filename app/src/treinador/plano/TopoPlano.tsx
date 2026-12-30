import { CheckCircle2, CircleAlert, CircleCheck, Ellipsis, Eye, FileCheck, FileDown, Loader, Pencil, Save, Send } from 'lucide-react-native';
import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { listarPlanos, versaoPlano } from '../../api/rotas';
import type { ConteudoDieta, ConteudoTreino, Problema, ResultadoValidacao, TipoPlano } from '../../api/tipos';
import type { ConteudoMobilidade } from '../../dominio/mobilidade';
import { normalizarDieta } from '../../dominio/dieta';
import { localizar } from '../../dominio/caminhos';
import { textoDosProblemas, uidsDoPrimeiroProblema } from '../../dominio/problemasDoPlano';
import { arranjoDaBarra, motivoSemPublicar, visibilidadeDoPlano } from '../../dominio/barraDoEditor';
import { useAtalhosGlobais } from '../../desktop/atalhos';
import { ehDesktop } from '../../plataforma/ambiente';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_MENU_EXPANDIDO, LARGURA_MENU_LATERAL, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { Cartao } from '../../ui/Cartao';
import { IconeBotao } from '../../ui/IconeBotao';
import { textoDoErro } from '../../ui/erros';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { useRolagem } from '../../ui/RolagemComTopo';
import { Alerta } from '../../ui/Estados';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { PreviaDaMobilidade } from '../mobilidade/PreviaDaMobilidade';
import { gerarPdfDoPlano } from '../gerarPdf';
import { FolhaPdfDieta } from '../../ui/FolhaPdfDieta';
import { PERMISSOES_DO_PLANO } from '../../dominio/permissoes';
import type { FormaDaValidacao } from './BotaoDeEstadoDaValidacao';
import { desfazerDoEditor } from './BotaoDesfazer';
import { FolhaVerComoAluno, type PreviaDoPlano } from './FolhaVerComoAluno';
import { BotaoDoGrupo, GrupoDesfazer } from './GrupoDesfazer';
import { PublicarAlteracoesDaPasta, usePendentesDaPasta } from './PublicarAlteracoesDaPasta';
import { useLarguraDoTopo, usePublicarNoTopo } from './MolduraDoEditor';
import { SeloNaBarra } from './SeloNaBarra';
import type { usePlanoEditor } from './usePlanoEditor';
import type { CorpoDaLiberacao } from '../../api/liberacaoDePlano';
import { escolhaInicial, rotuloAgendado, textoDoPublicado, type EscolhaDaLiberacao } from '../../dominio/liberacaoDePlano';
import { FolhaPublicarComData } from './FolhaPublicarComData';
import { useVoltarParaAPasta } from './VoltarParaAPasta';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { avisoDosOutrosPendentes, outrosPendentesDaPasta, planosDaPasta, TIPOS_DA_PASTA } from '../../dominio/publicarPasta';
import { contagemPublicavel, estadoDaBarra, juntarComE, TEXTO_DO_CONFLITO_DO_PLANO, type EstadoDaBarra } from '../../dominio/editorDaPasta';
import { dataSemAnoCorrente } from '../../dominio/periodoCurto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';

type Editor<C> = ReturnType<typeof usePlanoEditor<C>>;

const ROTULO_PUBLICAR: Record<TipoPlano, string> = { treino: 'Publicar treino', dieta: 'Publicar dieta', mobilidade: 'Publicar mobilidade' };

type PreviaDeMobilidade = { tipo: 'mobilidade'; conteudo: ConteudoMobilidade };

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
  const hoje = useHojeEmBrasilia();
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
    ? `Nada novo para publicar: a v${e.plano.versaoPublicada} está agendada para ${dataSemAnoCorrente(e.plano.liberarEm ?? '', hoje)}. Para mudar a data, use o ⋯ do plano na pasta.`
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
  const verComoAluno = (): PreviaDoPlano | PreviaDeMobilidade => {
    const copia = { plano: e.plano, titulo: e.titulo, inicio: e.inicio, fim: e.fim };
    // O `tipo` diz o formato do conteúdo (o editor é genérico).
    if (tipo === 'mobilidade') return { tipo, conteudo: e.conteudo as ConteudoMobilidade };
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
        titulo="Este plano foi alterado"
        mensagem={TEXTO_DO_CONFLITO_DO_PLANO}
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
            return gerarPdfDoPlano(tipo, e.plano, e.conteudo, lista, undefined, variacaoUid);
          }}
        />
      ) : null}
    </>
  );
  return {
    estado: e, ultima, situacao, escritaLiberada, agendado, semPublicar,
    validar, validando, pdf, gerandoPdf, salvar, abrirComData, verComoAluno, paineis,
    rotuloPublicar: ROTULO_PUBLICAR[tipo],
    permissaoPublicar: PERMISSOES_DO_PLANO[tipo].publicar,
    /** "Salvar rascunho" desabilitado e o porquê (salvo, data inválida, conflito, lock desktop). */
    semSalvar: situacao === 'salvo' || situacao === 'dataInvalida' || situacao === 'conflito' || !!editor.bloqueadoPorJanela,
    motivoSemSalvar: editor.bloqueadoPorJanela ? 'Este rascunho já está em edição em outra janela.' : situacao === 'dataInvalida' ? 'Confira o título e as datas.' : situacao === 'conflito' ? 'Recarregue o plano antes.' : situacao === 'salvo' ? 'Já está salvo.' : undefined,
  };
}

/** Quem só consulta (mobilidade fora do plano): o motivo fica à vista no lugar de Salvar e Publicar. */
const SO_CONSULTA = 'Disponível em outro plano: dá para consultar, mas não salvar nem publicar.';

interface PropsDoTopo<C> extends Props<C> {
  /** Trilha, título, subtítulo e volta (`cabecalhoDoPlanoDoAluno`), que a moldura desenha. */
  cabecalho: ComponentProps<typeof Cabecalho>;
  /**
   * O botão de estado da validação (`BotaoDeEstadoDaValidacao`), montado pelo editor com a regra dele e o `validar` daqui.
   * Nulo (ou a função devolve nulo: a dieta e o treino antes da primeira validação, sem regra local para dizer "Pronto
   * para publicar"): o "Validar" simples.
   */
  validacao?: (validar: () => void, validando: boolean, forma: FormaDaValidacao) => ReactNode;
}

/**
 * Topo do editor do plano do aluno, igual nos três (10/12; 11/12, na moldura que não desmonta): publica na `MolduraDoEditor`
 * o título, a trilha, o plano (para o seletor da pasta) e a barra de ações (21/12): três grupos com um divisor entre eles,
 * todos com 44 px e o mesmo centro. **Conferir** (Ver como o aluno, PDF, Validar), **Estado** (o selo, Desfazer e Refazer) e
 * **Salvar** (Salvar rascunho e Publicar, o único primário). O estado mora só no selo, com largura reservada: mudar de estado
 * não move nada. Nada fica embaixo dos botões: o porquê vai na dica do selo e do botão desabilitado. Sem espaço, Conferir vira
 * ícones e depois "Mais ações" (`dominio/barraDoEditor.arranjoDaBarra`); no celular, o estado numa linha e Salvar e Publicar
 * na de baixo. Nada é salvo sozinho.
 */
export function TopoDoPlano<C>({ cabecalho, validacao, ...props }: PropsDoTopo<C>) {
  const a = useAcoesDoPlano(props);
  if (!a) return null;
  return <TopoPublicado a={a} cabecalho={cabecalho} validacao={validacao} {...props} />;
}

function TopoPublicado<C>({ a, cabecalho, validacao, tipo, editor, aoProblemas }: PropsDoTopo<C> & { a: NonNullable<ReturnType<typeof useAcoesDoPlano<C>>> }) {
  const { cores, fatorTexto } = useTema();
  const { pode, temFuncionalidade } = useSessao();
  const janela = useWindowDimensions().width;
  const estreito = janela < LARGURA_MENU_LATERAL;
  // A largura da faixa do título, medida pela moldura; até medir, a janela menos o menu aberto e o recuo.
  const largura = useLarguraDoTopo() ?? janela - (janela >= LARGURA_MENU_EXPANDIDO ? 240 : 88) - 32;
  const [previa, setPrevia] = useState<PreviaDoPlano | PreviaDeMobilidade | null>(null);
  const [menu, setMenu] = useState(false);
  const e = a.estado;
  const daPasta = !!e.plano.pastaId;
  const pendentes = usePendentesDaPasta(tipo, editor, e.plano);
  const { itens } = pendentes;
  const estado = estadoDaBarra({
    situacao: editor.situacao, mensagemDeErro: editor.mensagemDeErro, salvoAs: editor.salvoAs, itens, agendados: pendentes.agendados,
    foraDeUso: !e.plano.ativo, daPasta, conferidos: pendentes.conferidos,
    publicacao: visibilidadeDoPlano({ versao: e.plano.versaoPublicada, alterado: false, publicadoEm: a.ultima?.publicadoEm ?? e.plano.publicadoEm, agendado: null }).texto,
  });
  // Sem permissão, "Publicar" desabilitado não se explica pelo selo ("Rascunho salvo"): vale o motivo do item.
  const motivoDoPublicar = itens.find((i) => i.motivo)?.motivo ?? estado.explicacao;
  // Este plano salvo com outra aba por salvar: "Já está salvo." ao lado de "Alterações não salvas" confundiria.
  const outrasPorSalvar = itens.filter((i) => i.naoSalvo && i.planoId !== e.plano.id).map((i) => i.rotulo);
  const motivoDoSalvar = a.semSalvar ? (a.situacao === 'salvo' && outrasPorSalvar.length ? `Este plano já está salvo. Falta salvar: ${juntarComE(outrasPorSalvar)}.` : a.motivoSemSalvar) : undefined;
  const publicar = daPasta || pode(a.permissaoPublicar);

  const estadoDaValidacao = (validar: () => void, forma: FormaDaValidacao) => (a.escritaLiberada ? validacao?.(validar, a.validando, forma) : null);
  const arranjo = estreito ? 'duasLinhas' : arranjoDaBarra(largura, fatorTexto);
  const rotulos = arranjo === 'rotulos';
  const duasLinhas = arranjo === 'duasLinhas';
  const noMenu = duasLinhas || arranjo === 'mais';
  const rotuloDoPdf = e.plano.versaoPublicada ? `PDF da versão ${e.plano.versaoPublicada}` : 'PDF do rascunho';
  const verComoAluno = () => setPrevia(a.verComoAluno());
  const comPdf = temFuncionalidade('PDF');

  useAtalhosGlobais(
    {
      'salvar-rascunho': () => {
        if (a.escritaLiberada && editor.pendente && a.situacao !== 'conflito' && !editor.bloqueadoPorJanela) {
          a.salvar();
          return true;
        }
        return false;
      },
      'imprimir-pdf': () => {
        if (comPdf && !a.gerandoPdf) {
          void a.pdf();
          return true;
        }
        return false;
      },
      desfazer: () => {
        if (a.escritaLiberada && editor.rotuloDoDesfazer) {
          editor.desfazer();
          return true;
        }
        return false;
      },
      refazer: () => {
        if (a.escritaLiberada && editor.rotuloDoRefazer) {
          editor.refazer();
          return true;
        }
        return false;
      },
    },
    ehDesktop(),
  );

  const conferir = noMenu ? <BotaoDoGrupo Icone={Ellipsis} rotulo="Mais ações" habilitado aoTocar={() => setMenu(true)} /> : (
    <View style={estilos.grupo} role="group" aria-label="Conferir">
      {rotulos
        ? <Botao rotulo="Ver como o aluno" tipo="fantasma" Icone={Eye} aoTocar={verComoAluno} />
        : <IconeBotao Icone={Eye} rotulo="Ver como o aluno" dica="Ver como o aluno" aoTocar={verComoAluno} />}
      {!comPdf ? null : rotulos
        ? <Botao rotulo={e.plano.versaoPublicada ? `PDF v${e.plano.versaoPublicada}` : 'PDF'} rotuloAcessivel={e.plano.versaoPublicada ? undefined : rotuloDoPdf} tipo="fantasma" Icone={FileDown} carregando={a.gerandoPdf} aoTocar={() => void a.pdf()} style={{ minWidth: LARGURA_DO_PDF * fatorTexto }} />
        : <IconeBotao Icone={a.gerandoPdf ? Loader : FileDown} rotulo={rotuloDoPdf} dica={rotuloDoPdf} desabilitado={a.gerandoPdf} aoTocar={() => void a.pdf()} />}
      {!a.escritaLiberada ? null : estadoDaValidacao(a.validar, rotulos ? 'curta' : 'icone') ?? (rotulos
        ? <Botao rotulo="Validar" tipo="fantasma" Icone={CheckCircle2} carregando={a.validando} aoTocar={a.validar} />
        : <IconeBotao Icone={a.validando ? Loader : CheckCircle2} rotulo="Validar" dica="Validar" desabilitado={a.validando} aoTocar={a.validar} />)}
    </View>
  );
  const doEstado = (
    <View style={[estilos.grupo, estreito && estilos.cresce]} testID="estado-do-editor">
      <SeloDeEstado estado={estado} largura={estreito ? undefined : LARGURA_DO_SELO * fatorTexto} />
      {a.escritaLiberada ? <GrupoDesfazer desfazer={desfazerDoEditor(editor)} /> : null}
    </View>
  );
  const salvar = a.escritaLiberada ? (
    <View style={[estilos.grupo, estreito && estilos.cresce]} role="group" aria-label="Salvar">
      <DicaDoBotao rotulo="Salvar rascunho" motivo={motivoDoSalvar}>
        {() => (
          <Botao rotulo={estreito ? 'Salvar' : 'Salvar rascunho'} rotuloAcessivel="Salvar rascunho" tipo="secundario" Icone={estreito ? undefined : Save}
            carregando={a.situacao === 'salvando'} desabilitado={a.semSalvar} aoTocar={a.salvar} style={{ minWidth: (estreito ? LARGURA_DO_SALVAR_CURTO : LARGURA_DO_SALVAR) * fatorTexto }} />
        )}
      </DicaDoBotao>
      {!publicar ? null : daPasta ? (
        // Plano de pasta (18/12): publica tudo o que está pendente na pasta; "Agendar…" (só este) fica no ▾.
        <PublicarAlteracoesDaPasta tipo={tipo} editor={editor} plano={e.plano} pendentes={pendentes} motivo={motivoDoPublicar} aoProblemas={aoProblemas}
          rotuloDoPlano={a.rotuloPublicar} aoAgendar={a.abrirComData} semAgendar={a.semPublicar} esticar={estreito} />
      ) : (
        // Só é o principal quando há versão para publicar; publicar abre a Folha com quando o aluno vê (bloco E).
        <DicaDoBotao rotulo={a.rotuloPublicar} motivo={a.semPublicar}>
          {() => <Botao rotulo={a.rotuloPublicar} tipo={a.semPublicar ? 'secundario' : 'primario'} Icone={Send} desabilitado={!!a.semPublicar} aoTocar={a.abrirComData} style={estreito ? estilos.cresce : undefined} />}
        </DicaDoBotao>
      )}
    </View>
  ) : <Texto variante="suave" style={estilos.soConsulta}>{SO_CONSULTA}</Texto>;
  // No toque não há dica: o que o selo e os botões não dizem sozinhos (falha, sem permissão) fica escrito, acima deles.
  const aviso = !estreito ? null : estado.tipo === 'perigo' ? estado.explicacao : itens.length && !contagemPublicavel(itens) ? motivoDoPublicar : null;
  const acoes = (
    <View style={duasLinhas ? [estilos.duasLinhas, estreito && estilos.cheia] : estilos.linha} accessibilityRole="toolbar" accessibilityLabel="Ações do editor">
      {duasLinhas ? (
        <>
          <View style={[estilos.linha, estreito && estilos.cheia]}>{doEstado}{conferir}</View>
          {aviso ? <Texto variante="pequeno" cor={estado.tipo === 'perigo' ? cores.perigo : undefined} style={estilos.aviso}>{aviso}</Texto> : null}
          {salvar}
        </>
      ) : <>{conferir}<DivisorDaBarra />{doEstado}<DivisorDaBarra />{salvar}</>}
    </View>
  );
  usePublicarNoTopo({
    tipo, cabecalho, plano: e.plano, acoes,
    editor: { pendente: editor.pendente, salvar: editor.salvar, falhaAoSalvar: editor.falhaAoSalvar },
  });

  return (
    <>
      {ehDesktop() && editor.bloqueadoPorJanela ? (
        <Alerta tom="atencao" texto="Este rascunho já está aberto para edição em outra janela.">
          <Botao rotulo="Focar janela em edição" tipo="secundario" aoTocar={editor.focarJanelaEmEdicao} />
        </Alerta>
      ) : null}
      {ehDesktop() && editor.rascunhoLocal && !editor.bloqueadoPorJanela ? (
        <Alerta tom="atencao" texto="Há um rascunho local mais recente salvo automaticamente neste computador.">
          <View style={estilos.grupo}>
            <Botao rotulo="Restaurar rascunho" tipo="secundario" aoTocar={editor.restaurarRascunhoLocal} />
            <Botao rotulo="Descartar" tipo="fantasma" aoTocar={editor.descartarRascunhoLocal} />
          </View>
        </Alerta>
      ) : null}
      {!previa ? null : previa.tipo === 'mobilidade' ? <PreviaDaMobilidade conteudo={previa.conteudo} aoFechar={() => setPrevia(null)} />
        : <FolhaVerComoAluno previa={previa} aoFechar={() => setPrevia(null)} />}
      {menu ? (
        <FolhaDeAcoes titulo="Mais ações" aoFechar={() => setMenu(false)} acoes={[
          { rotulo: 'Ver como o aluno', Icone: Eye, aoTocar: verComoAluno },
          comPdf && { rotulo: rotuloDoPdf, Icone: FileDown, desabilitado: a.gerandoPdf, aoTocar: () => void a.pdf() },
          a.escritaLiberada && !estadoDaValidacao(a.validar, 'inteira') && { rotulo: 'Validar', Icone: CheckCircle2, desabilitado: a.validando, aoTocar: a.validar },
        ]}>
          {estadoDaValidacao(() => { setMenu(false); a.validar(); }, 'inteira')}
        </FolhaDeAcoes>
      ) : null}
      {a.paineis}
    </>
  );
}

/** Larguras reservadas, com o texto no tamanho normal: o maior texto do selo ("Alterações não salvas") e os botões com o ícone ou o indicador. */
const LARGURA_DO_SELO = 220;
const LARGURA_DO_SALVAR = 178;
const LARGURA_DO_PDF = 116;
const LARGURA_DO_SALVAR_CURTO = 82;

const ICONE_DO_ESTADO = { sucesso: CircleCheck, neutro: FileCheck, atencao: Pencil, perigo: CircleAlert } as const;

/**
 * O selo de estado da barra: a altura e o raio dos botões (`SeloNaBarra`), com a explicação na dica (mouse, foco e toque).
 * Sem `largura` (celular), ocupa o que sobra da linha. Região viva educada: o leitor de tela ouve a troca sem perder o foco.
 */
function SeloDeEstado({ estado, largura }: { estado: EstadoDaBarra; largura: number | undefined }) {
  return (
    <View testID="selo-de-estado" accessibilityLiveRegion="polite" style={largura ? null : estilos.cresce}>
      <DicaDeTexto rotulo={estado.texto} texto={estado.explicacao} estiloDoAlvo={largura ? { width: largura } : estilos.alvoDoSelo}
        desenho={() => <SeloNaBarra texto={estado.texto} tipo={estado.tipo} Icone={largura ? ICONE_DO_ESTADO[estado.tipo] : undefined} style={largura ? estilos.selo : estilos.seloEstreito} />} />
    </View>
  );
}

/** O fio entre os grupos da barra. */
function DivisorDaBarra() {
  const { cores } = useTema();
  return <View aria-hidden testID="divisor-da-barra" style={[estilos.divisor, { backgroundColor: cores.borda }]} />;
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
  // Uma linha só (21/12): sem quebra; quem não cabe muda de forma (`arranjoDaBarra`).
  linha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: espaco(1.5), marginLeft: 'auto', maxWidth: '100%' },
  duasLinhas: { alignItems: 'flex-end', gap: espaco(1), marginLeft: 'auto', maxWidth: '100%' },
  cheia: { alignSelf: 'stretch', flexGrow: 1, marginLeft: 0, alignItems: 'stretch' },
  grupo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), flexShrink: 0 },
  cresce: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  divisor: { width: 1, height: 24 },
  alvoDoSelo: { alignSelf: 'stretch' },
  selo: { alignSelf: 'stretch', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  seloEstreito: { alignSelf: 'stretch', justifyContent: 'center', borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(0.5) },
  aviso: { textAlign: 'left' },
  soConsulta: { flexShrink: 1 },
  // Linha simples dentro do `Alerta` (24/11, sem a faixa lateral): selo + texto, alinhada ao texto do aviso, sem moldura.
  // O raio só aparece no fundo de pressionado.
  problema: { flexDirection: 'row', gap: espaco(1), alignItems: 'flex-start', paddingVertical: 2, minHeight: 44, borderRadius: RAIO },
  textoProblema: { flex: 1, gap: 2 },
  onde: { fontFamily: fontes.semi, fontSize: 14 },
});
