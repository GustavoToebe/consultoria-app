import { router, useLocalSearchParams, type Href } from 'expo-router';
import { ChevronsDownUp, ChevronsUpDown, Import, NotebookTabs, Plus, ShoppingCart, Sigma } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { catalogoAlimentosPorIds, listarAlimentos, listarErgogenicos, suplementoDaResposta, versaoPlano } from '../../api/rotas';
import type { Alimento, CatalogoAlimento, ConteudoDieta, Receita, Refeicao, ResultadoValidacao } from '../../api/tipos';
import { uidsComProblema } from '../../dominio/caminhos';
import type { AbaDosComplementos } from '../../dominio/complementosDaDieta';
import { LARGURA_TOTAL_NA_ULTRALARGA, larguraDoTotalNaColuna } from '../../dominio/colunasDaDieta';
import { comNomesPadrao, itensSemValorNoTotal, moverAlimentoParaRefeicao, opcaoNaFrase, nomeDaOpcao, novaRefeicao, normalizarDieta, reletrarOpcoes } from '../../dominio/dieta';
import { abaDoProblema, complementosNoIndice, type EscolhaDaDieta, escolhaValida } from '../../dominio/indiceDaDieta';
import { mover, remover, substituir } from '../../dominio/editorTreino';
import { proximaSelecao } from '../../dominio/inspetorDoTreino';
import { moverPara } from '../../dominio/reordenar';
import { SUBTITULO_DO_MODELO, tituloDoModelo, tituloDoPlanoDoAluno } from '../../dominio/planoDoAluno';
import { subtituloVisivel } from '../../dominio/cabecalhoDoEditor';
import { resumoDasPendencias } from '../../dominio/pontosParaRevisar';
import { mudarRefeicoesDaSecao, refeicoesDaSecao, secoesDaDieta, variacaoAberta } from '../../dominio/variacoesDaDieta';
import { PaineisRedimensionaveis } from '../../desktop/PaineisRedimensionaveis';
import { ehDesktop } from '../../plataforma/ambiente';
import { useSessao } from '../../sessao/SessaoProvider';
import { ALVO_TOQUE, espaco, LARGURA_EDITOR } from '../../tema/tokens';
import { AlergenosNoAlto } from '../../ui/AlertaDeAlergeno';
import { useAviso } from '../../ui/Aviso';
import { useTema } from '../../tema/TemaProvider';
import { AlcaDeArraste, DestinoDeArraste, ItemArrastavel, ListaArrastavel, useDestinosDeArraste } from '../../ui/ArrasteDaLista';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { Carregando, MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { FolhaPdfDieta } from '../../ui/FolhaPdfDieta';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useRolagem } from '../../ui/RolagemComTopo';
import { aoConfirmarNaSessao, gravarNaSessao, lerNaVersao, useCarregarDaSessao, useVersaoDaSessao } from '../../ui/cacheDaSessao';
import { modoDeTrazerDieta } from '../../dominio/importarDietaDeTexto';
import { alimentoDaTaco, chaveDoItemDaTaco, emLotes, idsDosAlimentosDaDieta } from '../../dominio/taco';
import { useSecoesAbertas } from '../../ui/useSecoesAbertas';
import { CartaoDasProximasSemanas } from '../ciclo/CicloNaFicha';
import { gerarPdfDoPlano } from '../gerarPdf';
import { CHAVE_DOS_ALIMENTOS, CHAVE_DOS_ERGOGENICOS, CHAVE_DOS_SUPLEMENTOS, useResumoNaSessao } from '../plano/cacheDosPlanos';
import { cabecalhoDoPlanoDoAluno, ConteudoDaMoldura, EditorCarregando, useEstadoDaAba } from '../plano/MolduraDoEditor';
import { BarraDesfazer, type Desfazer } from '../plano/BarraDesfazer';
import type { PreviaDoPlano } from '../plano/FolhaVerComoAluno';
import { BlocoAdicionar, BotaoDoBloco } from '../plano/BlocoAdicionar';
import { BotaoDeEstadoDaValidacao } from '../plano/BotaoDeEstadoDaValidacao';
import { ComColunas } from '../plano/ColunasDoEditor';
import { FaixaDoPlanoDoAluno, useNomeDoAluno } from '../plano/FaixaDoPlano';
import { PainelRecolhivel, usePainelRecolhivel } from '../plano/PainelRecolhivel';
import { NumerosDoTrilho, TrilhoDoPainel, type ItemDoTrilho } from '../plano/TrilhoDoPainel';
import { TelaDaVisualizacao, visibilidadeDoEstado } from '../plano/TelaDaVisualizacao';
import { FixoAbaixoDaBarra, mostrarAbaixoDaBarra, TelaDoEditor, useCabecalhoUnico } from '../plano/TelaDoEditor';
import { SobreOModeloDoEditor, TopoDoModeloDoEditor } from '../plano/TopoModelo';
import { ProblemasDoPlano, TopoDoPlano } from '../plano/TopoPlano';
import { TituloComContagens } from '../plano/SeloContagem';
import { trilhaDoPlano } from '../plano/trilha';
import { usePlanoEditor } from '../plano/usePlanoEditor';
import { useVoltarParaAPasta } from '../plano/VoltarParaAPasta';
import { ESPERA_DA_SELECAO } from '../treino/ContadoresDoTreino';
import { ComAlergenosDoAluno } from './ComAlergenosDoAluno';
import { CartaoRefeicao, contagensDasRefeicoes, idDaRefeicao, tituloDaRefeicao, contagemDaRefeicao } from './CartaoRefeicao';
import { ComplementoNoEditor, ComplementosDaDieta } from './ComplementosDaDieta';
import { ComplementosEmLeitura } from './ComplementosEmLeitura';
import { ConfiguracaoDoPlanoDaDieta } from './ConfiguracaoDoPlanoDaDieta';
import { type FolhaDaDieta, FolhasDaDieta } from './FolhasDaDieta';
import { ItemDoComplemento } from './ItemDoComplemento';
import { LapisDoNome } from './NomeDoModeloDeDieta';
import { ListaDeRefeicoes } from './ListaDeRefeicoes';
import { RefeicaoEmLeitura } from './RefeicaoEmLeitura';
import { TotalDoDia } from './TotalDoDia';
import { ResumoDaSemanaDaDieta } from './ResumoDaSemanaDaDieta';
import { type AplicarNasVariacoes, ID_DAS_VARIACOES, VariacoesNoTopo } from './VariacoesDaDieta';

/**
 * Editor do plano de dieta, no formato dos PDFs do Saraiva. Os valores dos itens vêm da biblioteca e são gravados no item;
 * o total do dia soma só a opção A de cada refeição. O topo segue a ordem do editor de treino (pasta, problemas, contexto,
 * configuração) e depois vêm o total, as refeições e os complementos. Cabeçalho (30/11, receita do treino): no modelo, o
 * nome é o título com o lápis e, na web a partir de 768 px, salvamento, ↶ ↷ e ações na linha do título (`TopoDoModeloDoEditor`, 10/12);
 * no plano do aluno, o `TopoDoPlano` (10/12, o arranjo do treino do aluno: selo do que o aluno vê, salvamento, ↶ ↷, validação e
 * ações na linha do título; o cabeçalho rola com a página, `cabecalhoRola`, também no modelo). A água, o que o aluno vê e a
 * leitura dos dias moram na "Configuração do plano" recolhida (resumo em chips); as variações mudam só nas abas e na faixa dos dias. Com 960 px de conteúdo (`TelaDoEditor colunas`), as
 * refeições viram uma lista à esquerda e a escolhida abre inteira à direita (inspetor); os complementos (30/11) entram
 * nesse índice depois das refeições e abrem no mesmo lugar (`ComplementoNoEditor`). A prévia do aluno é uma só, a dieta
 * inteira no "Ver como o aluno" (D7 de 01/12: no cabeçalho do modelo; no plano do aluno, no `TopoDoPlano`). Abaixo disso,
 * os cartões empilhados que abrem e fecham e, no fim, o cartão dos complementos com abas; da faixa `larga` em diante (1600 de área) o total do dia vira a 3ª coluna, fixa ao rolar, e as três
 * preenchem a largura (`larguraDoTotalNaColuna`). O modelo de uma refeição só fica sempre empilhado e aberto. Com variações por dia, total, refeições e
 * folhas agem na variação aberta (`secao`): toda escrita passa por `mudarRefeicoesDaSecao` com o uid dela, nunca na raiz.
 */
export interface LeituraDaDieta {
  /** O ⓘ do título: o que esta tela mostra. */
  descricao: string;
  /** O editor do item, só para quem tem o `*_ALTERAR`; nulo = sem "Editar". */
  editar: Href | null;
  /** Antes da Configuração do plano (o "Sobre o modelo" da visualização do modelo). */
  antes?: ReactNode;
}

const semEfeito = () => undefined;

/** Lê da TACO os ids (lotes de 100) e guarda cada um no cache da sessão; o que o catálogo não tem fica nulo (não pede de novo). */
async function buscarNaTacoPorIds(ids: readonly string[]) {
  const guardar = aoConfirmarNaSessao((itens: CatalogoAlimento[]) => {
    const achados = new Map(itens.map((c) => [c.id, c]));
    for (const id of ids) {
      const c = achados.get(id);
      gravarNaSessao(chaveDoItemDaTaco(id), c ? alimentoDaTaco(c) : null);
    }
  });
  const itens = (await Promise.all(emLotes(ids).map(catalogoAlimentosPorIds))).flat();
  guardar(itens);
  return itens.length;
}

/**
 * Com `leitura` (15/12, como o treino), a visualização: a casca é a `TelaDaVisualizacao` (selo "Somente leitura", "Ver como o
 * aluno", PDF e "Editar" só para quem pode) e o corpo, o mesmo layout do editor sem campos nem ações de escrita: a
 * refeição e o complemento abertos são os de leitura (`RefeicaoEmLeitura`, `ComplementosEmLeitura`); empilhado, todas as
 * refeições abertas e os complementos em cartões. Nada da biblioteca é pedido; Outros só da lista que a API mandou (R2).
 */
export default function EditorDeDieta({ modelo = false, unica = false, receita, leitura }: { modelo?: boolean; unica?: boolean; receita?: Receita; leitura?: LeituraDaDieta }) {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Ao abrir: nome vazio vira "Refeição N" e o modelo não leva data de início (C57, C59).
  const abrirConteudo = (c: unknown): ConteudoDieta => {
    const d = comNomesPadrao(normalizarDieta(c));
    return modelo ? { ...d, dataInicio: null } : d;
  };
  const editorBruto = usePlanoEditor<ConteudoDieta>('dieta', id, abrirConteudo, modelo);
  // Em leitura a escrita para na raiz: nenhuma alteração chega ao rascunho (nem um handler esquecido).
  const editor: typeof editorBruto = leitura ? { ...editorBruto, alterarConteudo: semEfeito, alterar: semEfeito, desfazer: semEfeito, refazer: semEfeito } : editorBruto;
  const { avisar } = useAviso();
  // PDF da visualização: a folha e o conteúdo dela (nulo enquanto a versão publicada chega: a folha mostra o esqueleto).
  const [folhaPdf, setFolhaPdf] = useState(false);
  const [conteudoPdf, setConteudoPdf] = useState<ConteudoDieta | null>(null);
  // O plano na tela ou, enquanto ele chega, o resumo já conhecido (listas da pasta): o topo da moldura troca na hora.
  const resumoGuardado = useResumoNaSessao('dieta', modelo ? undefined : id);
  const planoNaTela = editor.estado?.plano ?? resumoGuardado;
  const nomeDoAluno = useNomeDoAluno(modelo ? null : planoNaTela?.alunoId);
  // Bibliotecas no cache da sessão (troca entre os editores sem nova busca; o seletor as pré-carrega).
  // Em leitura nada vem da biblioteca: a refeição de leitura só mostra o que está gravado na dieta.
  const cargaDosAlimentos = useCarregarDaSessao(leitura ? null : CHAVE_DOS_ALIMENTOS, () => listarAlimentos());
  const alimentosComuns = cargaDosAlimentos.dados ?? [];
  const { pode } = useSessao();
  // "Trazer pronto" (22/12): só para quem altera; a rota já não monta o editor para quem só vê, e o botão confere de novo.
  const podeTrazer = pode(modelo ? 'MODELO_ALTERAR' : 'DIETA_ALTERAR');
  // Sem BIBLIOTECA_LER a API recusa a lista: nem pede, e o botão "Suplemento da biblioteca" some.
  const veBiblioteca = !leitura && pode('BIBLIOTECA_LER');
  const cargaDosSuplementos = useCarregarDaSessao(veBiblioteca ? CHAVE_DOS_SUPLEMENTOS : null, () => listarAlimentos(undefined, 'SUPLEMENTO'));
  const suplementosAlimento = cargaDosSuplementos.dados ?? [];
  const suplementosDaBiblioteca = suplementosAlimento.map(suplementoDaResposta);
  const alimentos = [...alimentosComuns, ...suplementosAlimento];
  // Medicação e ergogênicos é dado sensível: sem ERGOGENICO_LER a lista nem é pedida; modelos nunca a levam.
  const veErgogenicos = !modelo && pode('ERGOGENICO_LER');
  const editaErgogenicos = veErgogenicos && pode('ERGOGENICO_ALTERAR');
  const cargaDosErgogenicos = useCarregarDaSessao(!leitura && veErgogenicos && editaErgogenicos ? CHAVE_DOS_ERGOGENICOS : null, () => listarErgogenicos());
  const ergogenicosDaBiblioteca = cargaDosErgogenicos.dados ?? [];
  const daBiblioteca = new Map<string, Alimento>(alimentos.map((a) => [a.id, a]));
  // Alimentos da TACO que a dieta usa sem cópia na biblioteca (17/12): entram só no mapa de consulta (recalcular, nome),
  // nunca na lista das folhas. O escolhido agora já está no cache (a folha grava); os de uma dieta gravada vêm numa chamada
  // só, depois de a biblioteca chegar (antes, todo id pareceria faltar). Falha: o editor segue sem eles.
  const versaoDaSessao = useVersaoDaSessao();
  const daTaco = (id: string) => lerNaVersao<Alimento | null>(chaveDoItemDaTaco(id), versaoDaSessao);
  const idsDaDieta = editorBruto.estado && veBiblioteca && cargaDosAlimentos.dados && cargaDosSuplementos.dados
    ? idsDosAlimentosDaDieta(editorBruto.estado.conteudo).filter((i) => !daBiblioteca.has(i)) : [];
  const faltam = idsDaDieta.filter((i) => daTaco(i) === undefined);
  useCarregarDaSessao(faltam.length ? `taco:por-ids:${faltam.join(',')}` : null, () => buscarNaTacoPorIds(faltam));
  const porId = new Map<string, Alimento>([
    ...daBiblioteca, ...idsDaDieta.flatMap((i): [string, Alimento][] => { const a = daTaco(i); return a ? [[i, a]] : []; }),
  ]);
  // O que a coluna do editor mostra em duas colunas: uma refeição (a que sumiu da lista cai na primeira) ou um complemento
  // (da raiz: trocar de variação não o tira); `escolhaValida` resolve.
  const [escolha, setEscolha] = useEstadoDaAba<EscolhaDaDieta | null>('escolha', null);
  // A pendência clicada abre o alimento dela; escolher outra refeição a esquece (voltar não reabre a linha, 11/12).
  const [linhaDaPendencia, setLinhaDaPendencia] = useState<{ uids: string[]; vez: number; saidas?: boolean } | null>(null);
  // Vez dos links do item sem valor: contagem própria, longe da das pendências (que recomeça em 1), para nunca repetir uma já vista.
  const vezDoLink = useRef(1_000_000);
  const escolherRefeicao = (uid: string) => { setLinhaDaPendencia(null); setEscolha({ tipo: 'refeicao', uid }); };
  // Variação aberta (dieta por dia); a que sumiu (excluída, desfeita, modelo aplicado) cai na primeira.
  const [abertaUid, setAbertaUid] = useEstadoDaAba<string | null>('variacao', null);
  const [problemas, setProblemas] = useState<ResultadoValidacao | null>(null);
  // "Ir ao primeiro" que atinge Suplementação ou Outros: o cartão deles é sem estado de fora, então reabre remontando.
  const [irAoComplemento, setIrAoComplemento] = useState<{ uids: string[]; vez: number } | null>(null);
  const [folha, setFolha] = useState<FolhaDaDieta | null>(null);
  // `refeicaoDaOpcao`/`indiceDaRefeicao`: onde o aviso aparece empilhado (no lugar do que saiu, para o Desfazer ficar à vista).
  const [desfazer, setDesfazer] = useState<(Desfazer<ConteudoDieta> & OndeDesfazer) | null>(null);
  // As refeições na tela, onde um alimento arrastado também cai, e o que acabou de chegar a uma delas.
  const refeicoesDeDestino = useDestinosDeArraste();
  const [alimentoQueChegou, setAlimentoQueChegou] = useState<string | null>(null);
  // Porção da embalagem dos produtos escolhidos nesta abertura, só para referência ao escrever a dose (não é gravada).
  const [porcoes, setPorcoes] = useState<Record<string, string>>({});
  // Largura medida da linha das colunas (lista | refeição | total): decide a 3ª coluna (`larguraDoTotalNaColuna`).
  const [linhaDasColunas, setLinhaDasColunas] = useState<number | null>(null);
  // "Editar nome" do modelo; e a configuração remonta aberta (por `key`) quando é preciso mostrar algo de dentro dela
  // (problema de campo da raiz no "ir ao primeiro").
  const [editandoNome, setEditandoNome] = useState(false);
  // Pendência num campo da Configuração do plano: remonta o cartão aberto (`vez`) e foca o campo do caminho.
  const [aberturaDaConfiguracao, setAberturaDaConfiguracao] = useState({ vez: 0, caminho: null as string | null });
  const abrirConfiguracao = (caminho: string | null = null) => setAberturaDaConfiguracao((a) => ({ vez: a.vez + 1, caminho }));
  // Modelo na web com o menu lateral: título, estado e ações numa faixa só, grudada (como o modelo de treino).
  const cabecalhoUnico = useCabecalhoUnico();
  // Plano de uma pasta: a volta a ela é a seta e o passo da trilha (como no treino do aluno, 10/12).
  const pasta = useVoltarParaAPasta(planoNaTela?.alunoId ?? '', modelo ? null : planoNaTela?.pastaId);
  // Plano do aluno (10/12, o arranjo do treino do aluno): trilha pela pasta, título e a frase do plano no ⓘ.
  const doAluno = cabecalhoDoPlanoDoAluno('dieta', planoNaTela, nomeDoAluno, pasta);

  const estado = editor.estado;
  // Refeições da seção que o editor mostra: a raiz sem variações, senão a variação aberta (antes do hook, que não pode
  // ficar depois do retorno do carregamento).
  const aberta = estado ? variacaoAberta(estado.conteudo, abertaUid) : null;
  // A única seção abre sozinha (D2); a que chega depois (outra variação, refeição de modelo) entra fechada. Nova, erro e desfazer abrem à mão.
  const refeicoesAbertas = useSecoesAbertas((estado ? refeicoesDaSecao(estado.conteudo, aberta?.uid ?? null) : []).map((r) => r.uid));
  if (!estado && leitura) {
    return (
      <Tela bordas={['top']} largura={LARGURA_EDITOR}>
        <Cabecalho {...(modelo ? { titulo: 'Modelo', voltar: '/treinador/planejamento' as const } : doAluno)} />
        {editor.erroCarga ? <MensagemErro texto={textoDoErro(editor.erroCarga)} erro={editor.erroCarga} tentarDeNovo={editor.recarregar}
          acao={{ rotulo: 'Voltar à lista', aoTocar: () => router.navigate(modelo ? '/treinador/planejamento' : '/treinador/alunos') }} /> : <Esqueleto />}
      </Tela>
    );
  }
  if (!estado && !modelo) {
    return <EditorCarregando tipo="dieta" plano={planoNaTela} cabecalho={doAluno} erro={editor.erroCarga} tentarDeNovo={editor.recarregar} colunas={!unica} />;
  }
  if (!estado) {
    return (
      <Tela bordas={['top']} largura={LARGURA_EDITOR}>
        <Cabecalho titulo="Plano de dieta" voltar="/treinador/alunos" />
        {editor.erroCarga ? <MensagemErro texto={textoDoErro(editor.erroCarga)} erro={editor.erroCarga} tentarDeNovo={editor.recarregar}
          acao={{ rotulo: 'Voltar à lista', aoTocar: () => router.navigate('/treinador/alunos') }} /> : <Esqueleto />}
      </Tela>
    );
  }

  const c = estado.conteudo;
  // A seção que o editor mostra: a raiz sem variações (`null`), senão a variação aberta.
  const secao = aberta?.uid ?? null;
  const refs = refeicoesDaSecao(c, secao);
  const temRefeicao = secoesDaDieta(c).some((s) => s.refeicoes.length > 0);
  const naSecao = (a: ConteudoDieta, fn: (r: Refeicao[]) => Refeicao[]) => mudarRefeicoesDaSecao(a, secao, fn);
  const comErro = uidsComProblema(c, (problemas?.erros ?? []).map((p) => p.caminho));
  // Toda mudança (menos digitar no Nome da refeição, que o cartão manda direto) sai com "Refeição N" nos nomes vazios:
  // refeição nova, de modelo ou de desfazer nunca chega ao rascunho sem nome (C57; o validador recusa "Refeição sem nome").
  const mudar = (parcial: Partial<ConteudoDieta>) => editor.alterarConteudo((a) => comNomesPadrao({ ...a, ...parcial }));
  const mudarRefeicoes = (fn: (r: ConteudoDieta['refeicoes']) => ConteudoDieta['refeicoes']) =>
    editor.alterarConteudo((a) => comNomesPadrao(naSecao(a, fn)));
  const comDesfazer = (rotulo: string, mudanca: (a: ConteudoDieta) => ConteudoDieta, onde: OndeDesfazer = {}) => {
    setDesfazer({ rotulo, conteudo: c, variacao: secao, ...onde });
    // O mesmo nome no histórico do editor: o ↶ do topo diz "Desfazer: Refeição “Almoço” removida".
    editor.alterarConteudo((a) => comNomesPadrao(mudanca(a)), { rotulo });
  };

  // Nas variações (22/12) o Desfazer vem no aviso rápido, não na barra; a barra de antes sai, porque o conteúdo que ela guarda
  // é de antes desta mudança.
  const nasVariacoes: AplicarNasVariacoes = (rotulo, mudanca, volta = () => c) => {
    setDesfazer(null);
    editor.alterarConteudo((a) => comNomesPadrao(mudanca(a)), { rotulo });
    avisar(rotulo, 'neutro', { rotulo: 'Desfazer', aoTocar: () => editor.alterarConteudo(volta) });
  };

  // Alimento para outra refeição (arrastado ou pelo ⋯), dentro da seção aberta. O Desfazer do aviso volta só esta mudança;
  // o da barra sai, porque o conteúdo que ela guarda é de antes.
  const moverAlimento = (itemUid: string, paraUid: string) => {
    const i = refs.findIndex((r) => r.uid === paraUid);
    const item = refs.flatMap((r) => r.opcoes.flatMap((o) => o.itens)).find((x) => x.uid === itemUid);
    if (i < 0 || !item) return;
    const opcao = refs[i].opcoes.length > 1 ? ` (${opcaoNaFrase(refs[i].opcoes[0].rotulo)})` : '';
    const rotulo = `“${item.nome || 'Alimento'}” movido para ${tituloDaRefeicao(refs[i], i)}${opcao}.`;
    setDesfazer(null);
    setAlimentoQueChegou(itemUid);
    editor.alterarConteudo((a) => comNomesPadrao(naSecao(a, (lista) => moverAlimentoParaRefeicao(lista, itemUid, paraUid))), { rotulo });
    avisar(rotulo, 'neutro', { rotulo: 'Desfazer', aoTocar: () => editor.desfazer(rotulo) });
  };
  const titulosDasRefeicoes = refs.map(tituloDaRefeicao);
  const paraOutraRefeicao = (uid: string) => ({
    nos: refeicoesDeDestino.nos,
    chegou: alimentoQueChegou,
    aoMover: moverAlimento,
    destinos: refs.flatMap((r, i) => (r.uid === uid ? [] : [{
      chave: r.uid,
      // Duas com o mesmo nome se distinguem pela posição.
      nome: titulosDasRefeicoes.indexOf(titulosDasRefeicoes[i]) === titulosDasRefeicoes.lastIndexOf(titulosDasRefeicoes[i]) ? titulosDasRefeicoes[i] : `${titulosDasRefeicoes[i]} (refeição ${i + 1})`,
      detalhe: r.opcoes.length > 1 ? `Entra na ${opcaoNaFrase(r.opcoes[0].rotulo)}.` : contagemDaRefeicao(r),
    }])),
  });

  const titulo = modelo ? tituloDoModelo(unica ? 'REFEICAO' : 'PLANO_DIETA') : tituloDoPlanoDoAluno('dieta', nomeDoAluno);
  // No modelo o nome é o título (o tipo fica na trilha); sem nome, o título genérico e o campo aberto.
  const nomeDoModelo = modelo ? estado.titulo.trim() : '';
  // D7 (01/12): no modelo, um único "Ver como o aluno" no cabeçalho (o plano do aluno o tem no `TopoDoPlano`): a dieta
  // inteira no de dieta e, no de uma refeição (pedido de 01/12), só a refeição na aba Dieta do aluno.
  const previaDoModelo = (): PreviaDoPlano => ({ tipo: 'dieta', estado, refeicao: unica });
  // Sem regra local da dieta, o estado só existe depois de uma validação (o cartão do resultado está à vista); antes, "Validar".
  const pendencias = problemas ? resumoDasPendencias({ erros: problemas.erros, pontos: [], modelo: false }) : null;
  const topoDoAluno = (
    <TopoDoPlano tipo="dieta" editor={editor} aoProblemas={setProblemas} cabecalho={doAluno}
      validacao={pendencias ? (validar, validando, forma) => (
        <BotaoDeEstadoDaValidacao texto={pendencias.texto} pronto={!pendencias.alvo} validando={validando} forma={forma} rotuloAcessivel={`${pendencias.texto} · Validar`} aoTocar={validar} />
      ) : undefined} />
  );
  // Modelo (10/12, o arranjo do modelo de treino): lápis ao lado do título, o aviso do molde no subtítulo e, na faixa do
  // título, as ações com o salvamento e Desfazer/Refazer; no celular, na barra à parte. Sem botão de validação: a dieta não
  // tem regra local e o modelo não valida no servidor (nada se publica).
  const doModelo = {
    titulo: nomeDoModelo || titulo,
    subtitulo: subtituloVisivel(nomeDoModelo || titulo, SUBTITULO_DO_MODELO),
    descricao: 'O molde que você reaproveita: monte aqui e aplique a um aluno, que recebe uma cópia sem ligação com o modelo.',
    trilha: trilhaDoPlano(true, estado.plano.alunoId, titulo),
    voltar: '/treinador/planejamento',
    aoLadoDoTitulo: nomeDoModelo && !editandoNome ? <LapisDoNome rotulo="Editar nome e descrição" aoTocar={() => setEditandoNome(true)} /> : undefined,
  } as const;
  const topoDoModelo = (comCabecalho: boolean) => (
    <TopoDoModeloDoEditor editor={editor} receita={receita} previa={previaDoModelo} comDesfazer cabecalho={comCabecalho ? doModelo : undefined} />
  );
  const cabecalho = cabecalhoUnico ? topoDoModelo(true) : <Cabecalho {...doModelo} />;
  const semValor = itensSemValorNoTotal(refs);
  const escolhaAtual = escolhaValida(escolha, refs.map((r) => r.uid), veErgogenicos);
  const escolhida = escolhaAtual.tipo === 'refeicao' ? refs.find((r) => r.uid === escolhaAtual.uid) : undefined;
  /** Abre (empilhado) e escolhe (duas colunas) a refeição; a rolagem, quando há, é de quem chama. */
  const abrirRefeicao = (uid: string) => { escolherRefeicao(uid); refeicoesAbertas.abrir(uid); };
  // Link para um item sem valor (o chip da refeição, o aviso do Total do dia; 14/12): abre a refeição, a aba da opção dele
  // e o próprio item, com o foco em "Trocar alimento".
  const irAoItemSemValor = (refeicaoUid: string, itemUid: string) => {
    abrirRefeicao(refeicaoUid);
    vezDoLink.current += 1;
    setLinhaDaPendencia({ uids: [itemUid, refeicaoUid], vez: vezDoLink.current, saidas: true });
  };
  // Os complementos (o cartão com abas empilhado e o da coluna do editor) recebem o mesmo.
  const dosComplementos = {
    conteudo: c, aoMudar: mudar, comDesfazer, porcoes, veBiblioteca, veErgogenicos, editaErgogenicos,
    aoEscolherDaBiblioteca: (tipo: 'suplemento' | 'ergogenico') => setFolha({ tipo }),
  };
  const adicionarRefeicao = () => {
    const nova = novaRefeicao();
    mudarRefeicoes((r) => [...r, nova]);
    abrirRefeicao(nova.uid);
    return nova.uid;
  };

  // O único lugar de adicionar: no fim da lista (PC) ou dos cartões (celular), como o "Adicionar próximo exercício" do treino.
  const adicionar = unica || leitura ? null : (
    <BlocoAdicionar titulo="Adicionar próxima refeição" descricao="Comece em branco ou acrescente uma refeição pronta dos modelos.">
      <BotaoAdicionarRefeicao aoAdicionar={adicionarRefeicao} />
      <BotaoDoBloco rotulo="Modelos prontos" tipo="secundario" Icone={NotebookTabs} aoTocar={() => setFolha({ tipo: 'modelos' })} />
      {/* Com a dieta vazia, mais um jeito de começar (o de sempre fica na linha "Refeições"). */}
      {podeTrazer && modoDeTrazerDieta(c) === 'SUBSTITUIR' ? <BotaoDoBloco rotulo="Trazer pronto" tipo="secundario" Icone={Import} aoTocar={() => setFolha({ tipo: 'pronto' })} /> : null}
    </BlocoAdicionar>
  );

  const barra = desfazer && !leitura ? (
    <BarraDesfazer
      key="desfazer"
      desfazer={desfazer}
      aoDesfazer={() => {
        const anterior = desfazer.conteudo;
        setDesfazer(null);
        // A refeição removida volta como estava: o estado de abertas a esqueceu quando ela saiu da lista.
        if (desfazer.reabrir) refeicoesAbertas.abrir(desfazer.reabrir);
        editor.alterarConteudo(() => anterior);
      }}
      aoFechar={() => setDesfazer(null)}
    />
  ) : null;

  const corpo = (
    <ComAlergenosDoAluno alunoId={modelo ? null : estado.plano.alunoId}>
      {modelo || leitura ? null : <ProblemasDoPlano editor={editor} problemas={problemas} aoProblemas={setProblemas}
        aoIrAoPrimeiro={(uids, caminho) => {
          // Com variações, abre antes a primeira variação com problema (nela ou numa refeição dela).
          const alvo = secoesDaDieta(c).find((s) => (s.uid !== null && uids.includes(s.uid)) || s.refeicoes.some((r) => uids.includes(r.uid)));
          if (alvo?.uid) setAbertaUid(alvo.uid);
          const comProblema = (alvo?.refeicoes ?? refs).filter((r) => uids.includes(r.uid)).map((r) => r.uid);
          // Duas colunas: a refeição com problema vai à coluna do editor; senão, o complemento (Suplementação, Outros).
          const complemento = abaDoProblema(c, uids, veErgogenicos);
          if (comProblema[0]) escolherRefeicao(comProblema[0]);
          else if (complemento) setEscolha({ tipo: 'complemento', aba: complemento });
          // Campo da raiz (água, objetivo): mora na configuração. Problema da própria variação (dias, nome): as abas dela.
          if (uids.length === 0) abrirConfiguracao(caminho ?? null);
          else if (alvo?.uid != null && uids.includes(alvo.uid) && comProblema.length === 0) mostrarAbaixoDaBarra(ID_DAS_VARIACOES);
          refeicoesAbertas.abrir(comProblema);
          setIrAoComplemento((p) => ({ uids, vez: (p?.vez ?? 0) + 1 }));
          setLinhaDaPendencia({ uids, vez: (irAoComplemento?.vez ?? 0) + 1 });
        }} />}
      {/* Contexto (de quem é o plano, o ciclo da aluna) junto; depois o plano; depois as refeições. */}
      {/* No modelo o aviso do molde vai no subtítulo do cabeçalho (28/11, como no treino e no `EditorModelo`). */}
      {/* Sem invólucro (como no treino): o aviso do plano comercial e o ciclo somem sem deixar caixa vazia. */}
      {modelo ? null : <FaixaDoPlanoDoAluno tipo="dieta" alunoId={estado.plano.alunoId} semFrase />}
      {modelo ? null : <CartaoDasProximasSemanas alunoId={estado.plano.alunoId} />}
      <AlergenosNoAlto />
      {modelo && !leitura ? <SobreOModeloDoEditor editor={editor} aberto={editandoNome} aoConcluir={() => setEditandoNome(false)} /> : null}
      {leitura?.antes}
      {unica ? null : (
        <ConfiguracaoDoPlanoDaDieta key={`configuracao-${aberturaDaConfiguracao.vez}`} aberta={aberturaDaConfiguracao.vez > 0} focar={aberturaDaConfiguracao.caminho} editor={editor} modelo={modelo}
          aoMudar={mudar} aoAbrirVariacao={setAbertaUid} aplicarNasVariacoes={nasVariacoes} leitura={!!leitura} />
      )}
      {/* Resumo da semana (12/12), como no treino: a semana inteira, antes das variações do dia e das Refeições. */}
      {unica ? null : <ResumoDaSemanaDaDieta conteudo={c} />}
      {unica ? null : (
        <VariacoesNoTopo conteudo={c} aberta={aberta} comProblema={comErro} aoAbrir={setAbertaUid} aplicar={nasVariacoes}
          alterar={(rotulo, mudanca) => editor.alterarConteudo(mudanca, { rotulo })} leitura={!!leitura} />
      )}
      <ComColunas>{(duas, tres) => {
        const totalDoDiaEl = (acoes?: ReactNode) => (
          <TotalDoDia refeicoes={refs} rotulo={aberta?.rotulo} semValor={semValor} aoAbrirRefeicao={abrirRefeicao} aoIrAoItem={leitura ? undefined : irAoItemSemValor} acoes={acoes} />
        );
        // Da faixa `larga` em diante (medida na própria linha), o total vira a 3ª coluna e as três preenchem a largura;
        // antes da primeira medida vale o palpite da `TelaDoEditor` (ultralarga em Automática), para não pular no 1º quadro.
        const larguraDoTotal = linhaDasColunas === null ? (tres ? LARGURA_TOTAL_NA_ULTRALARGA : null) : larguraDoTotalNaColuna(linhaDasColunas);
        // Não depende do que está na coluna do editor: escolher um complemento não tira o total do lugar.
        const totalNaColuna = duas && refs.length > 0 && larguraDoTotal !== null;
        // Empilhadas, várias refeições abertas empurravam o aviso do topo para fora da janela. Opção removida: o aviso fica
        // na refeição dela (se ela está aberta); refeição removida: no lugar dela. Em duas colunas e no resto, no topo.
        const avisoNaRefeicao = !duas && desfazer?.refeicaoDaOpcao !== undefined
          && refs.some((r) => r.uid === desfazer.refeicaoDaOpcao && (unica || refeicoesAbertas.estaAberta(r.uid)));
        // A posição só vale na variação de onde a refeição saiu; em outra, o aviso vai para o topo da lista.
        const avisoNoLugar = !duas && desfazer?.indiceDaRefeicao !== undefined && desfazer.variacao === secao
          ? Math.min(desfazer.indiceDaRefeicao, refs.length) : null;
        // Item de complemento removido: o aviso fica no cartão dos complementos (empilhado) ou no complemento aberto na
        // coluna do editor; com uma refeição aberta ali, no topo da lista.
        const avisoNosComplementos = desfazer?.secao === 'complementos' && (!duas || escolhaAtual.tipo === 'complemento');
        const vazio = leitura
          ? <Vazio titulo="Sem refeições" texto={aberta ? 'Esta variação ainda não tem refeições.' : unica ? 'Este modelo ainda não tem a refeição.' : 'Esta dieta ainda não tem refeições.'} />
          : <Vazio texto={aberta ? 'Nenhuma refeição nesta variação ainda. Adicione a primeira ou comece de um modelo pronto.' : 'Nenhuma refeição ainda. Adicione a primeira ou comece de um modelo pronto.'} />;
        const soltarRefeicao = (de: number, para: number) => {
          const anterior = c;
          mudarRefeicoes((lista) => moverPara(lista, de, para));
          return () => editor.alterarConteudo(() => anterior);
        };
        const cartao = (r: ConteudoDieta['refeicoes'][number], ri: number, noInspetor: boolean, alca?: ReactNode) => leitura ? (
          <RefeicaoEmLeitura key={r.uid} refeicao={r} posicao={ri} style={noInspetor ? estilos.cresce : undefined} />
        ) : (
          <CartaoRefeicao podeSalvarNaBiblioteca={pode('BIBLIOTECA_ALTERAR')}
            key={r.uid}
            refeicao={r}
            alca={alca}
            posicao={ri}
            total={refs.length}
            aberta={noInspetor || unica || refeicoesAbertas.estaAberta(r.uid)}
            comProblema={comErro}
            irPara={linhaDaPendencia}
            alimentos={porId}
            paraOutraRefeicao={paraOutraRefeicao(r.uid)}
            aviso={avisoNaRefeicao && desfazer?.refeicaoDaOpcao === r.uid ? barra : undefined}
            avisoDoAlimento={desfazer?.doAlimento}
            aoAbrir={noInspetor || unica ? undefined : () => { setLinhaDaPendencia(null); refeicoesAbertas.alternar(r.uid); }}
            // Direto, sem o nome padrão: apagar o Nome para digitar outro não pode preencher na hora (preenche ao sair do campo).
            aoMudar={(nova) => editor.alterarConteudo((a) => naSecao(a, (lista) => substituir(lista, ri, nova)))}
            aoSairDoNome={() => { if (refs.some((x) => x.nome.trim() === '')) editor.alterarConteudo(comNomesPadrao); }}
            preencher={noInspetor}
            aoRemoverOpcao={(oi) => comDesfazer(`${nomeDaOpcao(r.opcoes[oi]?.rotulo ?? String(oi + 1))} removida.`, (a) =>
              naSecao(a, (lista) => substituir(lista, ri, { ...lista[ri], opcoes: reletrarOpcoes(remover(lista[ri].opcoes, oi)) })),
              { refeicaoDaOpcao: r.uid })}
            aoRemoverItem={(oi, ii, nomeItem) => comDesfazer(`Alimento “${nomeItem}” removido.`, (a) =>
              naSecao(a, (lista) => substituir(lista, ri, {
                ...lista[ri],
                opcoes: substituir(lista[ri].opcoes, oi, {
                  ...lista[ri].opcoes[oi],
                  itens: remover(lista[ri].opcoes[oi].itens, ii),
                }),
              })),
              { refeicaoDaOpcao: r.uid, doAlimento: true })}
            aoMover={(d) => mudarRefeicoes((lista) => mover(lista, ri, d))}
            aoMoverPara={(para) => avisar('Ordem alterada.', 'neutro', { rotulo: 'Desfazer', aoTocar: soltarRefeicao(ri, para) })}
            nomes={refs.map(tituloDaRefeicao)}
            aoRemover={unica ? undefined : () => {
              const depois = remover(refs, ri);
              if (escolhida) {
                const proxima = proximaSelecao(refs.map((x) => x.uid), depois.map((x) => x.uid), escolhida.uid);
                setEscolha(proxima ? { tipo: 'refeicao', uid: proxima } : null);
              }
              comDesfazer(`Refeição “${r.nome || ri + 1}” removida.`, (a) => naSecao(a, (lista) => remover(lista, ri)),
                { indiceDaRefeicao: ri, reabrir: refeicoesAbertas.estaAberta(r.uid) ? [r.uid] : undefined });
            }}
            aoSalvarModelo={unica ? undefined : () => setFolha({ tipo: 'salvarRefeicao', indice: ri })}
            aoEscolherAlimento={(opcao) => setFolha({ tipo: 'alimento', refeicao: ri, opcao })}
            aoTrocarAlimento={(uid) => setFolha({ tipo: 'trocar', refeicao: ri, uid })}
            aoIrAoItemSemValor={(itemUid) => irAoItemSemValor(r.uid, itemUid)}
          />
        );
        return <>
          {/* Em leitura, sem refeição ou no modelo de uma refeição só, não há total do dia (a visualização de sempre). */}
          {totalNaColuna || (leitura && (unica || refs.length === 0)) ? null : totalDoDiaEl()}
          <View style={estilos.cabecalhoRefeicoes}>
            {/* Selos de contagem (10/12, como "Sessões" no treino): refeições e itens de todas as opções da seção aberta. */}
            <View testID="titulo-das-refeicoes" style={estilos.tituloDasRefeicoes}>
              <TituloComContagens titulo="Refeições" contagens={contagensDasRefeicoes(refs)} />
            </View>
            <LinhaDeAcoes>
              {/* Como na linha "Sessões" do treino: neutro, à vista também com o plano vazio. */}
              {podeTrazer && !unica && !leitura ? <Botao rotulo="Trazer pronto" tipo="secundario" Icone={Import} aoTocar={() => setFolha({ tipo: 'pronto' })} /> : null}
              {/* Secundário (30/11): só consulta, não cria nada; a cor de ação fica no "Adicionar refeição". Só no modelo
                  (15/12): na dieta do aluno a lista é a dele, vista pelo "Ver como o aluno". */}
              {modelo ? <Botao rotulo="Lista de compras" tipo="secundario" Icone={ShoppingCart} desabilitado={!temRefeicao}
                motivo="Adicione uma refeição primeiro." aoTocar={() => setFolha({ tipo: 'compras' })} /> : null}
              {/* Em duas colunas a escolhida já está aberta: não há o que abrir todas. */}
              {/* Em leitura (empilhado) todas já estão abertas. */}
              {!duas && !unica && !leitura && refs.length > 1 ? (
                <Botao rotulo={refeicoesAbertas.todasAbertas ? 'Fechar todas' : 'Abrir todas'} tipo="fantasma" Icone={refeicoesAbertas.todasAbertas ? ChevronsDownUp : ChevronsUpDown}
                  aoTocar={refeicoesAbertas.todasAbertas ? refeicoesAbertas.fecharTodas : refeicoesAbertas.abrirTodas} />
              ) : null}
            </LinhaDeAcoes>
          </View>
          {avisoNaRefeicao || avisoNoLugar !== null || avisoNosComplementos ? null : barra}
          {refs.length === 0 && !duas ? vazio : null}
          {duas && ehDesktop() ? (
            <View onLayout={(e) => setLinhaDasColunas(Math.round(e.nativeEvent.layout.width))}>
              <PaineisRedimensionaveis
                chavePersistencia="editor-dieta"
                rotuloEsquerdo="Refeições"
                rotuloDireito="Total do dia"
                esquerdo={
                  <View style={estilos.listaDesktop}>
                    {refs.length === 0 ? vazio : (
                      <ListaDeRefeicoes destinos={leitura ? undefined : refeicoesDeDestino} leitura={!!leitura} refs={refs} escolhidaUid={escolhida?.uid ?? null} comErro={comErro} aoEscolher={(uid) => { escolherRefeicao(uid); mostrarAbaixoDaBarra(ID_DO_INSPETOR); }}
                        aoSoltar={soltarRefeicao} />
                    )}
                    {adicionar}
                    <ListaDosComplementos leitura={!!leitura} conteudo={c} veErgogenicos={veErgogenicos} escolhida={escolhaAtual.tipo === 'complemento' ? escolhaAtual.aba : null}
                      aoEscolher={(aba) => { setEscolha({ tipo: 'complemento', aba }); mostrarAbaixoDaBarra(ID_DO_INSPETOR); }} />
                  </View>
                }
                principal={
                  <View style={estilos.inspetor} nativeID={ID_DO_INSPETOR}>
                    {escolhida ? cartao(escolhida, refs.indexOf(escolhida), true) : escolhaAtual.tipo === 'complemento' ? leitura ? (
                      <ComplementosEmLeitura conteudo={c} outros={veErgogenicos ? c.ergogenicos ?? [] : null} bloco={escolhaAtual.aba} />
                    ) : (
                      <ComplementoNoEditor {...dosComplementos} preencher aba={escolhaAtual.aba} aviso={desfazer?.secao === 'complementos' ? barra : undefined} />
                    ) : null}
                  </View>
                }
                direito={totalNaColuna ? totalDoDiaEl() : undefined}
              />
            </View>
          ) : duas ? (
            <View style={estilos.colunas} onLayout={(e) => setLinhaDasColunas(Math.round(e.nativeEvent.layout.width))}>
              {/* A lista gruda abaixo da barra com a altura do conteúdo (09/12, sem faixa vazia embaixo dela), como o total. */}
              <ColunaDaLista numeros={refs.map((r, ri) => ({
                chave: r.uid, numero: ri + 1, rotulo: `Refeição ${ri + 1} de ${refs.length}: ${tituloDaRefeicao(r, ri)}`,
                escolhido: r.uid === escolhida?.uid, comProblema: comErro.has(r.uid),
                aoEscolher: () => { escolherRefeicao(r.uid); mostrarAbaixoDaBarra(ID_DO_INSPETOR); },
              }))}>
                {refs.length === 0 ? vazio : (
                  <ListaDeRefeicoes destinos={leitura ? undefined : refeicoesDeDestino} leitura={!!leitura} refs={refs} escolhidaUid={escolhida?.uid ?? null} comErro={comErro} aoEscolher={(uid) => { escolherRefeicao(uid); mostrarAbaixoDaBarra(ID_DO_INSPETOR); }}
                    aoSoltar={soltarRefeicao} />
                )}
                {adicionar}
                <ListaDosComplementos leitura={!!leitura} conteudo={c} veErgogenicos={veErgogenicos} escolhida={escolhaAtual.tipo === 'complemento' ? escolhaAtual.aba : null}
                  aoEscolher={(aba) => { setEscolha({ tipo: 'complemento', aba }); mostrarAbaixoDaBarra(ID_DO_INSPETOR); }} />
              </ColunaDaLista>
              <View style={estilos.inspetor} nativeID={ID_DO_INSPETOR}>
                {escolhida ? cartao(escolhida, refs.indexOf(escolhida), true) : escolhaAtual.tipo === 'complemento' ? leitura ? (
                  <ComplementosEmLeitura conteudo={c} outros={veErgogenicos ? c.ergogenicos ?? [] : null} bloco={escolhaAtual.aba} />
                ) : (
                  <ComplementoNoEditor {...dosComplementos} preencher aba={escolhaAtual.aba} aviso={desfazer?.secao === 'complementos' ? barra : undefined} />
                ) : null}
              </View>
              {totalNaColuna ? <ColunaDoTotal largura={larguraDoTotal}>{totalDoDiaEl}</ColunaDoTotal> : null}
            </View>
          ) : <>
            {/* Empilhado também se arrasta (21/12), pela alça no cabeçalho do cartão. */}
            <ListaArrastavel total={leitura ? 0 : refs.length} aoSoltar={soltarRefeicao}>{(arraste) => <>
              {refs.flatMap((r, ri) => {
                if (leitura) return [cartao(r, ri, false)];
                const item = (
                  <ItemArrastavel key={r.uid} arraste={arraste} indice={ri}>
                    <DestinoDeArraste destinos={refeicoesDeDestino} chave={r.uid}>{cartao(r, ri, false, <AlcaDeArraste arraste={arraste} indice={ri} />)}</DestinoDeArraste>
                  </ItemArrastavel>
                );
                return ri === avisoNoLugar ? [barra, item] : [item];
              })}
            </>}</ListaArrastavel>
            {avisoNoLugar === refs.length ? barra : null}
            {adicionar}
            {/* Empilhado não há índice: os complementos ficam no cartão com abas, depois das refeições. O modelo de uma
                refeição só não os tem (seriam descartados ao aplicar o modelo numa dieta). */}
            {unica ? null : leitura ? <ComplementosEmLeitura conteudo={c} outros={veErgogenicos ? c.ergogenicos ?? [] : null} /> : <ComplementosDaDieta {...dosComplementos} aviso={desfazer?.secao === 'complementos' ? barra : undefined} irPara={irAoComplemento} />}
          </>}
        </>;
      }}</ComColunas>
      {/* Em leitura só a lista de compras (consulta, só no modelo) abre. */}
      {leitura && folha?.tipo !== 'compras' ? null : <FolhasDaDieta
        folha={folha}
        abrir={setFolha}
        fechar={() => setFolha(null)}
        conteudo={c}
        refeicoes={refs}
        temRefeicao={temRefeicao}
        naSecao={naSecao}
        secao={secao}
        rotuloDaSecao={aberta?.rotulo ?? null}
        titulo={estado.titulo}
        modelo={modelo}
        unica={unica}
        nomeDoAluno={nomeDoAluno}
        planoId={id}
        alunoId={modelo ? null : estado.plano.alunoId}
        salvar={editor.salvar}
        alimentos={alimentos}
        alimentosCarregando={cargaDosAlimentos.carregando && !cargaDosAlimentos.dados}
        alimentosIndisponiveis={!!cargaDosAlimentos.erro && !cargaDosAlimentos.dados}
        suplementos={suplementosDaBiblioteca}
        ergogenicos={ergogenicosDaBiblioteca}
        semSuplementos={semLista(cargaDosSuplementos)}
        semErgogenicos={semLista(cargaDosErgogenicos)}
        mudar={mudar}
        mudarRefeicoes={mudarRefeicoes}
        comDesfazer={comDesfazer}
        aoPorcao={(uid, porcao) => setPorcoes((atual) => ({ ...atual, [uid]: porcao }))}
      />}
    </ComAlergenosDoAluno>
  );
  if (leitura) {
    const p = estado.plano;
    // O PDF sobre a versão publicada ou, nunca publicado, o rascunho carregado; baixa sem salvar nada (R1).
    const abrirPdf = async () => {
      setFolhaPdf(true);
      if (p.versaoPublicada === 0) return setConteudoPdf(c);
      setConteudoPdf(null);
      versaoPlano<unknown>('dieta', p.id, p.versaoPublicada)
        .then((v) => setConteudoPdf(normalizarDieta(v.conteudo)))
        .catch((erro: unknown) => { setFolhaPdf(false); avisar(textoDoErro(erro), 'perigo'); });
    };
    return (
      <TelaDaVisualizacao
        colunas={!unica}
        cabecalho={{ ...(modelo ? { ...doModelo, aoLadoDoTitulo: undefined } : doAluno), descricao: leitura.descricao }}
        visibilidade={modelo ? undefined : visibilidadeDoEstado(estado)}
        previa={modelo ? previaDoModelo : () => ({ tipo: 'dieta', estado })}
        pdf={modelo ? undefined : { versao: p.versaoPublicada, gerar: abrirPdf }}
        editar={leitura.editar}>
        {corpo}
        {modelo ? null : (
          <FolhaPdfDieta visivel={folhaPdf} aoFechar={() => setFolhaPdf(false)} conteudo={conteudoPdf}
            versao={p.versaoPublicada > 0 ? p.versaoPublicada : null}
            aoBaixar={(lista, variacaoUid) => gerarPdfDoPlano('dieta', p, c, lista, undefined, variacaoUid)} />
        )}
      </TelaDaVisualizacao>
    );
  }
  // Modelo: a tela própria (10/12: o cabeçalho com as ações rola com a página; só as colunas grudam). Plano do aluno: a área
  // de conteúdo da moldura (11/12), que tem o cabeçalho, o seletor da pasta e o cartão da atualização e não desmonta na troca.
  return modelo ? (
    <TelaDoEditor colunas={!unica} cabecalhoRola cabecalho={cabecalho} barra={cabecalhoUnico ? null : topoDoModelo(false)}>{corpo}</TelaDoEditor>
  ) : (
    <ConteudoDaMoldura colunas={!unica}>{topoDoAluno}{corpo}</ConteudoDaMoldura>
  );
}

/**
 * Os complementos no índice (30/11), depois das refeições e do "Adicionar próxima refeição": Orientações, Observações,
 * Suplementação e, com `ERGOGENICO_LER`, Outros, com a contagem e o que falta (`dominio/indiceDaDieta`). Tocar abre o
 * complemento na coluna do editor.
 */
function ListaDosComplementos({ conteudo, veErgogenicos, escolhida, aoEscolher, leitura }: {
  conteudo: ConteudoDieta;
  leitura: boolean;
  veErgogenicos: boolean;
  escolhida: AbaDosComplementos | null;
  aoEscolher: (aba: AbaDosComplementos) => void;
}) {
  return (
    <View style={estilos.complementos}>
      <Texto variante="bloco" nivel={2}>Complementos</Texto>
      <View style={estilos.itens} role="group" accessibilityLabel="Complementos do plano">
        {complementosNoIndice(conteudo, veErgogenicos).map((item) => (
          <ItemDoComplemento key={item.aba} item={item} escolhido={item.aba === escolhida} aoEscolher={() => aoEscolher(item.aba)} leitura={leitura} />
        ))}
      </View>
    </View>
  );
}

/** Chave da coluna da lista na preferência `paineisRecolhidos` (por aparelho), como a `editor:lista-de-exercicios` do treino. */
export const PAINEL_DA_LISTA_DA_DIETA = 'editor:lista-de-refeicoes';

/**
 * A coluna da esquerda em duas colunas (refeições, "Adicionar próxima refeição" e complementos), grudada abaixo da barra.
 * Recolhe (12/12) como a lista de exercícios do treino: o « no topo e, recolhida, o trilho com os números das refeições
 * (tocar abre a refeição); lembrado no aparelho. A refeição aberta fica com a largura que sobra.
 */
function ColunaDaLista({ numeros, children }: { numeros: readonly ItemDoTrilho[]; children: ReactNode }) {
  const painel = usePainelRecolhivel(PAINEL_DA_LISTA_DA_DIETA, true);
  return (
    <FixoAbaixoDaBarra rola gruda style={painel.recolhido ? estilos.listaRecolhida : estilos.lista} testID="coluna-lista-dieta">
      <PainelRecolhivel painel={painel} nome="lista de refeições" lado="esquerda"
        cabecalho={<Texto variante="rotulo" cor="suave">Refeições e complementos</Texto>}
        trilho={(expandir) => (
          <TrilhoDoPainel rotulo="Lista de refeições recolhida">
            {expandir}
            <NumerosDoTrilho itens={numeros} />
          </TrilhoDoPainel>
        )}>
        {children}
      </PainelRecolhivel>
    </FixoAbaixoDaBarra>
  );
}

/** Chave do painel do total na preferência `paineisRecolhidos` (por aparelho). */
export const PAINEL_DO_TOTAL = 'editor:total-do-dia';

/**
 * A 3ª coluna da dieta (o "Total do dia", da faixa larga em diante), grudada abaixo da barra. Recolhe num trilho estreito
 * com o botão de expandir e o Σ, como o "Resumo da sessão" do treino (10/12); lembrado no aparelho. A refeição fica com o espaço.
 */
function ColunaDoTotal({ largura, children }: { largura: number | null; children: (recolher: ReactNode) => ReactNode }) {
  const { cores } = useTema();
  const painel = usePainelRecolhivel(PAINEL_DO_TOTAL, true);
  return (
    <FixoAbaixoDaBarra rola style={[estilos.colunaTotal, painel.recolhido ? null : { width: largura ?? undefined }]} testID="coluna-total-dieta">
      <PainelRecolhivel painel={painel} nome="total do dia" lado="direita"
        trilho={(expandir) => (
          <TrilhoDoPainel rotulo="Total do dia recolhido">
            {expandir}
            <View aria-hidden style={estilos.iconeDoTrilho}><Sigma size={20} color={cores.textoSuave} strokeWidth={2} /></View>
          </TrilhoDoPainel>
        )}>
        {children}
      </PainelRecolhivel>
    </FixoAbaixoDaBarra>
  );
}

/** Id (web) da coluna do editor em duas colunas: escolher no índice rola até ela ficar logo abaixo da barra. */
const ID_DO_INSPETOR = 'inspetor-da-dieta';

/**
 * "Adicionar refeição" e a rolagem até a refeição nova (C61): o cartão novo nasce abaixo do botão e o campo Nome ficava
 * cortado na borda de baixo. Um componente à parte porque o `useRolagem` só vale dentro da `TelaDoEditor`. Na web a barra
 * grudada fica dentro da rolagem (`mostrarAbaixoDaBarra`); no nativo o alvo é o cartão (`AlvoDeRolagem chave={uid}`).
 */
function BotaoAdicionarRefeicao({ aoAdicionar }: { aoAdicionar: () => string }) {
  const { rolarAte } = useRolagem();
  return (
    <BotaoDoBloco rotulo="Adicionar refeição" tipo="acao" Icone={Plus} aoTocar={() => {
      const uid = aoAdicionar();
      // Depois de o cartão abrir (o `rolarAte` já espera um pouco por conta própria).
      if (Platform.OS === 'web') setTimeout(() => mostrarAbaixoDaBarra(idDaRefeicao(uid), true), ESPERA_DA_SELECAO);
      else rolarAte([uid]);
    }} />
  );
}

/**
 * De onde saiu o que o "Desfazer" devolve: a refeição da opção removida ou a posição da refeição removida (na `variacao`
 * que estava aberta; `null` = dieta sem variação), ou a seção do editor.
 */
interface OndeDesfazer {
  refeicaoDaOpcao?: string;
  /** Na refeição da opção, foi um alimento que saiu: o aviso fica depois da lista, não acima da opção. */
  doAlimento?: boolean;
  indiceDaRefeicao?: number;
  /** Refeição removida que estava aberta: o "Desfazer" a abre de novo. */
  reabrir?: string[];
  variacao?: string | null;
  secao?: 'complementos';
}

/** O anel de foco do `global.css` (2 px a 2 px do controle), que a coluna que rola por dentro cortaria. */
const FOLGA_DO_FOCO = 4;

const estilos = StyleSheet.create({
  // Lista (mestre) estreita: o inspetor fica com o resto (a opção aberta, em abas desde 19/11, tem uns 668 px em 1280 com o menu aberto).
  // `stretch` (30/11, correções): o cartão da coluna do editor termina na linha da coluna mais alta (regra de mesma altura
  // dos cartões numa linha), em vez de deixar 300 a 950 px vazios embaixo dele e acabar antes do "Total do dia".
  // `flexGrow` (11/12, editor vazio até a base): com a dieta nova, a linha vai até a base da janela e a refeição ou o
  // complemento aberto estica até ela.
  colunas: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(2), flexGrow: 1 },
  // 248 px de base (20/11 era 260, antes 280: a tabela de alimentos aparece em 1280 com o menu aberto; 25/11, a coluna
  // "Fibras (g)" numa linha só pediu mais 14 px); quase não cresce: a sobra vai à refeição.
  // Não estica até a linha (precisa ser mais baixa que ela para grudar ao rolar). A folga de 4 px, com a margem negativa
  // (a coluna fica no mesmo lugar), deixa o anel de foco do `global.css` inteiro dentro da rolagem por dentro.
  lista: { flexGrow: 1, flexShrink: 0, flexBasis: 248 + 2 * FOLGA_DO_FOCO, maxWidth: 400 + 2 * FOLGA_DO_FOCO, gap: espaco(2), alignSelf: 'flex-start', padding: FOLGA_DO_FOCO, margin: -FOLGA_DO_FOCO },
  // Recolhida: só o trilho (44 px de alvo e a folga do foco), como a lista do treino; a refeição fica com o resto.
  listaRecolhida: { flexShrink: 0, alignSelf: 'flex-start', padding: FOLGA_DO_FOCO, margin: -FOLGA_DO_FOCO },
  listaDesktop: { gap: espaco(2) },
  itens: { gap: espaco(1) },
  // Os complementos são outro grupo do índice: o dobro do vão entre os itens acima deles.
  complementos: { gap: espaco(1), marginTop: espaco(1) },
  // A refeição fica com a sobra, sem teto (25/11: com o total ao lado, as três colunas preenchem a largura do conteúdo, sem
  // faixa vazia à direita); o peso 1000 deixa a lista quase parada nos 248.
  inspetor: { flexGrow: 1000, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  // Largura do total por faixa em `larguraDoTotalNaColuna` (400 na larga, 460 na ultralarga).
  // O total NÃO estica: precisa ser mais baixo que a linha para grudar 16 px abaixo da barra ao rolar (esticado até a
  // linha, o `sticky` não tinha para onde andar e o total rolava junto com a refeição).
  colunaTotal: { flexShrink: 0, alignSelf: 'flex-start' },
  cresce: { flexGrow: 1 },
  iconeDoTrilho: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' },
  tituloDasRefeicoes: { flexShrink: 1 },
  cabecalhoRefeicoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
});

/** A biblioteca a caminho ou com erro, para as folhas de escolher; com a lista na mão, nada. */
const semLista = (c: { dados?: unknown; erro?: unknown; recarregar: () => void }) => (c.dados ? null
  : c.erro ? <MensagemErro texto={textoDoErro(c.erro)} erro={c.erro} tentarDeNovo={c.recarregar} /> : <Carregando texto="Carregando a biblioteca…" />);
