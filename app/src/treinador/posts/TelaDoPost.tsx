import { Download, Plus, Sparkles } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';

import {
  buscarPost, criarPost, enviarImagemDoPost, excluirPost, gerarPost, refazerPagina, salvarPost,
  type AutorDoPost, type DadosDoPost, type PaginaDoPost, type Post,
} from '../../api/posts';
import type { ForcaDoOver } from '../../api/tipos';
import { anexarFoto } from '../../aluno/atualizacao/fotos/enviarFotoDoAparelho';
import { escolherFoto, FotoRecusada, prepararArquivosDeFoto, type FotoPronta } from '../../aluno/atualizacao/fotos/prepararFoto';
import { assistenteVisivel, NOME_DO_AGENTE } from '../../dominio/agente';
import { arranjoDoEditorDePost, paginasNaMesa, vizinhasDaPagina } from '../../dominio/arranjoDosPosts';
import { ALTURAS, LARGURA_DA_ARTE } from '../../dominio/arte';
import {
  duplicarPagina, escritoNaPagina, hashtagsDemais, logoDaPagina, PAGINAS_MAXIMAS, LIMITES_DA_IMAGEM_DO_POST, LIMITES_DO_POST, moverPagina, NOME_DO_POST_NOVO, novaPagina, novoPost, problemasDaPagina, rascunhoDe,
  type PaginaEmEdicao, type PostEmEdicao,
} from '../../dominio/post';
import { comOQueChegou, escrevendo, nomeDaIdeia, numerosSemFonte, textoDoNumero, textoDoPronto } from '../../dominio/geracaoDoPost';
import { moverPara } from '../../dominio/reordenar';
import { postNoServidor, salvoHoje, situacaoDoPost } from '../../dominio/postNoServidor';
import { SUGESTOES } from '../../dominio/sugestoesDePost';
import { postDoTema } from '../../dominio/temasDeHoje';
import {
  esquecerFeedbacks, feedbacksGuardados, paginasDeFeedbacks, SEM_AUTORIZACAO_DO_ALUNO, SEM_CONFERIR_O_TRECHO, semTextoDeAluno, temTextoDeAluno, textoEscondido,
} from '../../dominio/feedbackEmPost';
import { novoUid } from '../../dominio/uid';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_EDITOR, LARGURA_MENU_LATERAL, RAIO } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { codigoApi, errosPorCampo, textoDoErro } from '../../ui/erros';
import { Flutuante } from '../../ui/Flutuante';
import { useGuardaDeSaida } from '../../ui/GuardaDeSaida';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { sobre } from '../../ui/sobre';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { useAgente } from '../agente/agente';
import { LapisDoNome } from '../dieta/NomeDoModeloDeDieta';
import { ehConflito } from '../financeiro/comum';
import { IndicadorDeSalvamento } from '../plano/IndicadorDeSalvamento';
import { TelaDoEditor } from '../plano/TelaDoEditor';
import { AbaDaAparencia } from './AbaDaAparencia';
import { AbaDaLegenda } from './AbaDaLegenda';
import { AbaDaPagina } from './AbaDaPagina';
import { AcoesDaPagina } from './AcoesDaPagina';
import { AvisoDaFalha, AvisoDeConferir } from './AvisosDoOver';
import { AvisoDeConferirOTrecho, AvisoDeTextoEscondido, AvisoSemAutorizacao, ehDoFeedback } from './AvisosDoFeedback';
import { apagarAoSair } from './descarte';
import { FolhaBaixarPost } from './FolhaBaixarPost';
import { FolhaCriarComOver, type PedidoDaFolha } from './FolhaCriarComOver';
import { FolhaTextoPronto, type LugarDaFoto, type PostDoTexto } from './FolhaTextoPronto';
import { imagensDoPost } from './imagensDoPost';
import { LugarDaPagina } from './LugarDaPagina';
import { PaginasSendoEscritas } from './PaginasSendoEscritas';
import { PainelRefazer } from './PainelRefazer';
import { PreviaDaPagina } from './PreviaDaPagina';
import { LARGURA_DA_COLUNA_DE_PAGINAS, TiraDePaginas } from './TiraDePaginas';
import { naoExisteMais, useAcompanharGeracao } from './useAcompanharGeracao';
import { useMarcaDoPost } from './useMarcaDoPost';

const VAO = espaco(3);
/** O recuo da mesa da prévia. */
const RECUO = espaco(2);
/** Em volta da página, na janela do PC: o topo da tela, o recuo da mesa e a fila de ações. */
const EM_VOLTA_DA_PAGINA = 232;
const GRUDADA = (Platform.OS === 'web' ? { position: 'sticky', top: espaco(2) } : {}) as unknown as ViewStyle;
type Aba = 'pagina' | 'aparencia' | 'legenda';
/** Sem abas: cada item é uma coluna de cartões. */
const EM_TRES: readonly Aba[][] = [['pagina'], ['aparencia'], ['legenda']];
const EM_DUAS: readonly Aba[][] = [['pagina'], ['aparencia', 'legenda']];
/** O endereço do post que ainda não existe no servidor: `/treinador/posts/novo`. */
export const POST_NOVO = 'novo';
/** Para onde vai a imagem que sobe: a página ou quem assina o "Post de texto". */
type Alvo = number | 'autor';
const ESPERE_A_IMAGEM = 'Aguarde a imagem terminar de enviar.';

/**
 * `sugestao`: por onde o post novo começa. `escrever`: já abre a folha do Over. `ideia`: o tema que vai preenchido nela; sem
 * `escrever`, a primeira linha vira o título da primeira página. `colar`: já abre "Já tenho o texto". `comFeedbacks`: começa com o que foi juntado nas atualizações. `aoCriar`: o post novo foi salvo e tem endereço.
 */
interface Novo { sugestao?: string; ideia?: string; escrever?: boolean; colar?: boolean; comFeedbacks?: boolean; aoCriar: (id: string) => void }

export function TelaDoPost({ id, ...novo }: Novo & { id: string }) {
  const marca = useMarcaDoPost();
  const { usuario } = useSessao();
  const [feedbacks] = useState(() => (novo.comFeedbacks && usuario ? feedbacksGuardados(usuario.id) : []));
  // Já está no editor: o próximo post não começa com os mesmos.
  useEffect(() => { if (feedbacks.length) esquecerFeedbacks(); }, [feedbacks]);
  const post = useCarregar(id === POST_NOVO ? null : id, buscarPost);
  if (id === POST_NOVO) {
    const base = novoPost(marca, SUGESTOES.find((s) => s.id === novo.sugestao) ?? (novo.ideia && !novo.escrever ? postDoTema(novo.ideia) : { titulo: NOME_DO_POST_NOVO }));
    // O que veio dos alunos entra como mudança, não como base: sair sem salvar pergunta antes.
    const comeco = feedbacks.length ? novoPost(marca, { titulo: 'Feedbacks', paginas: paginasDeFeedbacks(feedbacks) }) : undefined;
    return <EditorDoPost inicial={null} base={base} comeco={comeco} {...novo} />;
  }
  if (post.dados) return <EditorDoPost inicial={post.dados} base={post.dados} />;
  return (
    <Tela largura={LARGURA_EDITOR}>
      <Cabecalho titulo="Post" voltar="/treinador/posts" trilha={[{ rotulo: 'Posts', href: '/treinador/posts' }, { rotulo: 'Post' }]} />
      {post.erro ? <MensagemErro texto={textoDoErro(post.erro)} erro={post.erro} tentarDeNovo={post.recarregar} /> : <Esqueleto texto="Carregando o post" />}
    </Tela>
  );
}

/** O rascunho mora aqui; `salvo` é o que está no servidor, onde o post novo só entra quando precisa (`postNoServidor`). */
function EditorDoPost({ inicial, base: baseInicial, comeco, ideia, escrever = false, colar = false, aoCriar }: { inicial: Post | null; base: DadosDoPost; comeco?: DadosDoPost } & Partial<Novo>) {
  const { agenteHabilitado, pode, suporte, soAlunosProprios } = useSessao();
  const relerSaldo = useAgente()?.relerSaldo;
  const { cores } = useTema();
  const { avisar } = useAviso();
  const marca = useMarcaDoPost();
  const janela = useWindowDimensions();
  const { largura, aoMedir } = useFaixaDeLargura();
  const [base] = useState(() => rascunhoDe(baseInicial));
  const [servidor] = useState(() => postNoServidor({ criar: criarPost, salvar: salvarPost, excluir: excluirPost }, inicial, comeco !== undefined));
  const [imagens] = useState(() => imagensDoPost(() => servidor.atual()?.id ?? ''));
  const [salvo, setSalvo] = useState(inicial);
  const [guardado, setGuardado] = useState(inicial !== null);
  const [rascunho, setRascunho] = useState<PostEmEdicao>(() => (comeco ? rascunhoDe(comeco) : base));
  const [escolhida, setEscolhida] = useState(0);
  const [aba, setAba] = useState<Aba>('pagina');
  const [editandoNome, setEditandoNome] = useState(false);
  const [alternativoAberto, setAlternativoAberto] = useState(false);
  const [tentouBaixar, setTentouBaixar] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  // Um estado por lugar: o envio que dá certo não apaga a falha de outra página.
  const [envios, setEnvios] = useState<Partial<Record<Alvo, { enviando: boolean; erro: string | null; pronta?: FotoPronta }>>>({});
  const [baixando, setBaixando] = useState(false);
  // A sessão de suporte não escreve pela consultoria.
  const comOver = assistenteVisivel(agenteHabilitado, pode) && !suporte;
  const [pedindoPost, setPedindoPost] = useState(escrever && comOver);
  const [colando, setColando] = useState(colar);
  /** O nome que saiu da ideia: uma ideia nova pode trocá-lo; o que a pessoa escreveu, não. */
  const [nomeDoOver, setNomeDoOver] = useState<string | null>(null);
  const [refazer, setRefazer] = useState<{ aberto: boolean; pedindo: boolean; erro: unknown }>({ aberto: false, pedindo: false, erro: null });
  /** O pedido da página que ainda não deu certo, para repetir sem cobrar de novo, e a página como estava, para o Desfazer. */
  const pedidoDaPagina = useRef<{ para: string; chave: string; antes: PaginaEmEdicao } | null>(null);
  const [falhaVista, setFalhaVista] = useState<string | null>(null);
  /** A altura dos avisos em cima da mesa: a prévia encolhe para a página e as ações dela continuarem à vista. */
  const [avisos, setAvisos] = useState(0);
  const montada = useRef(false);
  useEffect(() => {
    montada.current = true;
    return () => { montada.current = false; };
  }, []);

  const { documento } = rascunho;
  const { paginas } = documento;
  const atual = Math.min(escolhida, paginas.length - 1);
  const nome = rascunho.titulo.trim();
  const titulo = nome || 'Post sem nome';
  const enviando = Object.values(envios).some((e) => e?.enviando);
  const { situacao, perdeAoSair } = situacaoDoPost({ rascunho, base, salvo, guardado });
  const problemas = paginas.map((p) => problemasDaPagina(documento, p, { nome: marca.nome, temLogo: !!logoDaPagina(documento, p, marca) }));
  // ---- Over ----
  const geracao = salvo?.geracao ?? null;
  const emCurso = escrevendo(geracao) ? geracao : null;
  const refazendo = emCurso?.pagina ?? null;
  const espereOOver = refazendo === null ? null : `Espere o ${NOME_DO_AGENTE} terminar a página ${refazendo + 1}.`;
  const numeros = salvo ? numerosSemFonte(rascunho, salvo) : [];
  const faltaConferir = !!salvo?.escritoPorIa && (!salvo.revisadoEm || numeros.length > 0);
  const falhou = geracao && (geracao.situacao === 'FALHOU' || geracao.situacao === 'RECUSADA') && geracao.chave !== falhaVista ? geracao : null;

  // ---- Texto de aluno ----
  // Sem como ler as respostas, a página chega em branco e a API recusa salvar e baixar; para os outros, em branco é só em branco.
  const leOsAlunos = !suporte && !soAlunosProprios && pode('ATUALIZACAO_LER') && pode('ALUNO_SENSIVEL_LER');
  const escondidas = leOsAlunos || !salvo ? [] : salvo.documento.paginas.flatMap((p, i) => (textoEscondido(p) ? [i + 1] : []));
  const recusado = codigoApi(erro) === SEM_AUTORIZACAO_DO_ALUNO;
  const semAutorizacao = !escondidas.length && (recusado || !!salvo?.feedbackSemAutorizacao) && paginas.some(temTextoDeAluno);
  const travaDoAluno = escondidas.length ? 'Este post tem texto de aluno que você não pode ver.' : semAutorizacao ? 'Apague antes as páginas com texto de aluno.' : null;

  // Página em branco não é erro: o alerta espera a pessoa mexer nela ou tentar baixar. O texto da IA já vem escrito.
  const aVista = problemas.map((p, i) => (tentouBaixar || salvo?.escritoPorIa || paginas[i].mexida ? p : []));
  const numerosDaPagina = (i: number) => numeros.filter((n) => n.pagina === i).map(textoDoNumero);
  const motivoParaNaoSalvar = escondidas.length ? travaDoAluno : enviando ? ESPERE_A_IMAGEM : !nome ? 'Dê um nome ao post para salvar.' : hashtagsDemais(documento.hashtags) ? `Deixe até ${LIMITES_DO_POST.hashtags} hashtags para salvar.` : null;

  const mudar = (mudanca: Partial<DadosDoPost>) => setRascunho((r) => ({ ...r, ...mudanca }));
  const mudarDocumento = (mudanca: Partial<PostEmEdicao['documento']>) => setRascunho((r) => ({ ...r, documento: { ...r.documento, ...mudanca } }));
  const mudarPagina = (i: number, mudanca: Partial<PaginaDoPost>) =>
    setRascunho((r) => ({ ...r, documento: { ...r.documento, paginas: r.documento.paginas.map((p, x) => (x === i ? { ...p, ...mudanca, mexida: true } : p)) } }));
  const mudarAutor = (mudanca: Partial<AutorDoPost>) =>
    setRascunho((r) => ({ ...r, documento: { ...r.documento, autor: { ...r.documento.autor, ...mudanca } } }));
  /** Troca a lista de páginas e abre uma; o aviso de erro da imagem é da posição antiga. */
  const trocarPaginas = (novas: PaginaEmEdicao[], abrir: number) => { setEnvios({}); mudarDocumento({ paginas: novas }); setEscolhida(abrir); };

  const apagar = () => {
    const pagina = paginas[atual];
    trocarPaginas(paginas.filter((_, i) => i !== atual), Math.max(0, atual - 1));
    avisar(`Página ${atual + 1} apagada.`, 'neutro', {
      rotulo: 'Desfazer',
      aoTocar: () => {
        setRascunho((r) => ({ ...r, documento: { ...r.documento, paginas: [...r.documento.paginas.slice(0, atual), pagina, ...r.documento.paginas.slice(atual)] } }));
        setEscolhida(atual);
      },
    });
  };

  const apagarTextoDeAluno = () => {
    const quantas = paginas.filter(temTextoDeAluno).length;
    setErro(null);
    trocarPaginas(semTextoDeAluno(paginas), 0);
    avisar(`${quantas === 1 ? '1 página apagada' : `${quantas} páginas apagadas`}. Confira se a legenda não repete o texto.`, 'neutro', {
      rotulo: 'Desfazer', aoTocar: () => trocarPaginas(paginas, atual),
    });
  };

  // ---- Servidor ----
  /** O post como o servidor o devolveu vira a base do que se salva depois. */
  const receber = (post: Post) => { servidor.trocar(post); setSalvo(post); };
  const adotar = (post: Post) => { receber(post); setRascunho(rascunhoDe(post)); };
  /** A imagem precisa do post lá; ele segue como não salvo até a pessoa salvar ou baixar. */
  const garantir = async (): Promise<string> => {
    const post = await servidor.garantir({ ...rascunho, titulo: nome || NOME_DO_POST_NOVO });
    setSalvo((s) => s ?? post);
    return post.id;
  };
  /** A versão por cima da qual a pessoa aceitou gravar, até o post ser salvo: conferir o trecho não a faz decidir de novo. */
  const versaoAceita = useRef<number | undefined>(undefined);
  /** O id do post salvo, ou `null`. `versao`: a do servidor, quando a pessoa mantém a dela por cima do que outro aparelho salvou. */
  const salvar = async (versao?: number): Promise<string | null> => {
    if (motivoParaNaoSalvar) return null;
    setSalvando(true);
    setErro(null);
    versaoAceita.current = versao;
    try {
      const post = await servidor.salvar(rascunho, versao);
      versaoAceita.current = undefined;
      setSalvo(post);
      setGuardado(true);
      return post.id;
    } catch (e) {
      setErro(e);
      return null;
    } finally {
      setSalvando(false);
    }
  };
  const salvarEAvisar = async (versao?: number) => { if (await salvar(versao)) avisar('Rascunho salvo.', 'sucesso'); };
  const conferiOTrecho = () => { servidor.conferir(); void salvarEAvisar(versaoAceita.current); };
  const manterOMeu = async () => {
    try { await salvarEAvisar((await buscarPost(salvo!.id)).versao); } catch (e) { setErro(e); }
  };
  const abrirOOutro = async () => {
    try {
      adotar(await buscarPost(salvo!.id));
      setErro(null);
    } catch (e) { setErro(e); }
  };

  // ---- Pedidos ao Over ----
  const chegou = (post: Post) => {
    receber(post);
    setRascunho((r) => comOQueChegou(r, post));
    const g = post.geracao;
    if (!g || g.situacao === 'GERANDO') return;
    setErro(null);
    relerSaldo?.();
    if (g.situacao !== 'CONCLUIDA') return;
    const antes = pedidoDaPagina.current?.antes;
    const { pagina } = g;
    pedidoDaPagina.current = null;
    avisar(textoDoPronto(g), 'sucesso', pagina !== null && antes ? { rotulo: 'Desfazer', aoTocar: () => mudarPagina(pagina, antes) } : undefined);
  };
  /** Aceito, o post está guardado: sair não pergunta e ele continua sendo escrito. */
  const aceito = (post: Post) => { setGuardado(true); setErro(null); setEnvios({}); setTentouBaixar(false); chegou(post); };
  /** O que se resolve na tela, e não na folha do pedido: outro aparelho salvou ou já pediu, ou o texto é de aluno. */
  const daTela = (e: unknown) => ehConflito(e) || ehDoFeedback(e) || codigoApi(e) === 'POST_GERACAO_EM_ANDAMENTO';
  const semContato = useAcompanharGeracao(emCurso ? salvo!.id : null, chegou);

  const gerar = async ({ chave, ...pedido }: PedidoDaFolha) => {
    const automatico = !nome || nome === NOME_DO_POST_NOVO || nome === nomeDoOver;
    const novoNome = automatico ? nomeDaIdeia(pedido.ideia) || NOME_DO_POST_NOVO : nome;
    try {
      const post = await servidor.salvar({ ...rascunho, titulo: novoNome });
      setSalvo(post);
      mudar({ titulo: novoNome });
      if (automatico) setNomeDoOver(novoNome);
      aceito(await gerarPost(post.id, { ...pedido, chave, versao: post.versao }));
      setEditandoNome(false);
      setEscolhida(0);
      setAba('pagina');
    } catch (e) {
      if (!daTela(e)) throw e;
      setErro(e);
    }
    setPedindoPost(false);
  };
  const refazerEsta = async (forca?: ForcaDoOver) => {
    setRefazer({ aberto: true, pedindo: true, erro: null });
    try {
      const post = await servidor.salvar(rascunho);
      setSalvo(post);
      const para = `${atual}-${post.versao}-${forca ?? ''}`;
      const chave = pedidoDaPagina.current?.para === para ? pedidoDaPagina.current.chave : novoUid();
      pedidoDaPagina.current = { para, chave, antes: paginas[atual] };
      aceito(await refazerPagina(post.id, atual, { chave, versao: post.versao, ...(forca && { forca }) }));
    } catch (e) {
      if (!daTela(e)) { setRefazer({ aberto: true, pedindo: false, erro: e }); return; }
      setErro(e);
    }
    setRefazer({ aberto: false, pedindo: false, erro: null });
  };
  const tentarDeNovo = () => {
    if (falhou?.pagina == null) { setPedindoPost(true); return; }
    setEscolhida(falhou.pagina);
    setRefazer({ aberto: true, pedindo: false, erro: null });
  };
  /** Com texto da IA por conferir, a folha mostra o que está no servidor: o que falta salvar vai antes. */
  const abrirBaixar = async () => {
    setTentouBaixar(true);
    if (faltaConferir && situacao !== 'salvo' && !(await salvar())) return;
    setBaixando(true);
  };
  const editarNoEditor = (pagina: number | null) => {
    setBaixando(false);
    if (pagina === null) { setAba('legenda'); return; }
    setEscolhida(pagina);
    setAba('pagina');
    if (salvo?.alertas.some((a) => a.pagina === pagina && a.campo === 'textoAlternativo')) setAlternativoAberto(true);
  };

  useGuardaDeSaida(perdeAoSair || enviando, async () => {
    setSaindo(true);
    const id = await salvar();
    if (!id) setSaindo(false);
    return id !== null;
  }, { nome: titulo, rotuloDoSalvar: 'Salvar rascunho' }, {
    descartar: guardado ? undefined : () => apagarAoSair(servidor.descartar(),
      () => avisar('O post que você não salvou ficou na lista. Exclua por lá.', 'perigo')),
  });
  // Salvo pela primeira vez, o endereço passa a ser o do post (recarregar e copiar o link funcionam). Espera a pergunta de saída
  // e a folha devolverem as entradas delas no histórico; saindo, quem navega é a guarda. Duas vezes porque ao baixar são duas
  // voltas (a da guarda e a da folha), e a segunda só é pedida depois que a primeira chega.
  const idParaOEndereco = aoCriar && guardado && !perdeAoSair && !baixando && !pedindoPost && !colando && !refazer.aberto && !saindo ? salvo?.id : undefined;
  useEffect(() => {
    if (!idParaOEndereco) return;
    let vivo = true;
    depoisDeFecharAsFolhas(() => depoisDeFecharAsFolhas(() => { if (vivo) aoCriar?.(idParaOEndereco); }));
    return () => { vivo = false; };
  }, [idParaOEndereco, aoCriar]);

  // ---- Imagem própria ----
  const marcarEnvio = (alvo: Alvo, envio?: { enviando: boolean; erro: string | null; pronta?: FotoPronta }) => setEnvios((t) => ({ ...t, [alvo]: envio }));
  const enviar = async (alvo: Alvo, pronta: FotoPronta): Promise<boolean> => {
    marcarEnvio(alvo, { enviando: true, erro: null });
    try {
      const dados = new FormData();
      await anexarFoto(dados, pronta);
      const { id: imagemId } = await enviarImagemDoPost(await garantir(), dados);
      if (pronta.arquivo) imagens.guardar(imagemId, pronta.arquivo);
      if (alvo === 'autor') mudarAutor({ imagemId });
      else mudarPagina(alvo, { fundo: 'IMAGEM', imagemId });
      marcarEnvio(alvo);
      return true;
    } catch (e) {
      marcarEnvio(alvo, { enviando: false, erro: textoDoErro(e), pronta });
      return false;
    }
  };
  /** O texto colado vira o post, e as imagens sobem uma por uma. A que falhar fica na página dela, com Tentar de novo. */
  const usarTexto = async ({ fotos, ...mudanca }: PostDoTexto) => {
    setColando(false);
    setRascunho((r) => ({ ...r, ...mudanca }));
    setEscolhida(0);
    const falharam: LugarDaFoto[] = [];
    for (const f of fotos) if (montada.current && !(await enviar(f.pagina, f.foto))) falharam.push(f);
    if (!montada.current || !falharam.length) return;
    setEscolhida(falharam[0].pagina);
    setAba('pagina');
    const onde = falharam.map((f) => f.pagina + 1).sort((a, b) => a - b).join(', ');
    avisar(falharam.length === 1 ? `A imagem da página ${onde} não subiu. Tente de novo na página.`
      : `${falharam.length} imagens não subiram. Tente de novo nas páginas ${onde}.`, 'perigo');
  };
  const usar = async (alvo: Alvo, escolher: () => Promise<FotoPronta | null>) => {
    try {
      const pronta = await escolher();
      // Quem saiu enquanto a foto era preparada não ganha um post novo.
      if (pronta && montada.current) await enviar(alvo, pronta);
    } catch (e) {
      marcarEnvio(alvo, { enviando: false, erro: e instanceof FotoRecusada ? e.message : textoDoErro(e) });
    }
  };
  const escolherImagem = (alvo: Alvo) => void usar(alvo, () => escolherFoto('galeria', LIMITES_DA_IMAGEM_DO_POST));
  const soltarImagem = (alvo: Alvo, arquivo: File) => void usar(alvo, async () => {
    const { fotos, recusa } = await prepararArquivosDeFoto([arquivo], LIMITES_DA_IMAGEM_DO_POST);
    if (recusa) throw new FotoRecusada(recusa);
    return fotos[0] ?? null;
  });
  const envioDe = (alvo: Alvo) => {
    const envio = envios[alvo];
    const pronta = envio?.pronta;
    return { enviando: !!envio?.enviando, erro: envio?.erro ?? null, tentarDeNovo: pronta ? () => void enviar(alvo, pronta) : undefined };
  };

  // ---- Topo ----
  const travada = enviando ? ESPERE_A_IMAGEM : espereOOver;
  const noCelular = janela.width < LARGURA_MENU_LATERAL;
  const estado = (
    <IndicadorDeSalvamento situacao={salvando ? 'salvando' : erro && !ehConflito(erro) && !ehDoFeedback(erro) ? 'erro' : situacao} salvoAs={salvoHoje(salvo?.atualizadoEm)} />
  );
  const motivoDoSalvar = motivoParaNaoSalvar ?? espereOOver ?? (situacao === 'salvo' ? 'Já está salvo.' : null);
  const botaoSalvar = (
    <DicaDoBotao rotulo="Salvar rascunho" motivo={motivoDoSalvar ?? undefined}>
      {/* No celular o "Salvo às 12:28" ao lado já é o motivo. */}
      {(noBotao) => <Botao rotulo="Salvar" rotuloAcessivel="Salvar rascunho" tipo={noCelular ? 'primario' : 'secundario'} carregando={salvando} desabilitado={motivoDoSalvar !== null}
        motivo={motivoParaNaoSalvar ?? espereOOver ? noBotao : undefined} aoTocar={() => void salvarEAvisar()} />}
    </DicaDoBotao>
  );
  const motivoDoOver = espereOOver ?? (escondidas.length ? travaDoAluno : null);
  const nomeAberto = editandoNome || !nome;
  // No celular o motivo de esperar o Over (no Salvar) e o do texto de aluno (no aviso) já estão na tela; aqui vão no nome lido.
  const motivoDoBaixar = travada ?? travaDoAluno;
  const acoes = (
    <LinhaDeAcoes>
      {comOver ? (
        <DicaDoBotao rotulo={`Criar com o ${NOME_DO_AGENTE}`} motivo={motivoDoOver ?? undefined}>
          {(noBotao) => <Botao rotulo={`Criar com o ${NOME_DO_AGENTE}`} rotuloAcessivel={noBotao ? `Criar com o ${NOME_DO_AGENTE}. ${noBotao}` : undefined} Icone={Sparkles} tipo="secundario" desabilitado={motivoDoOver !== null} aoTocar={() => setPedindoPost(true)} />}
        </DicaDoBotao>
      ) : null}
      {noCelular ? null : botaoSalvar}
      <DicaDoBotao rotulo="Baixar imagens" motivo={motivoDoBaixar ?? undefined}>
        {(noBotao) => <Botao rotulo="Baixar" rotuloAcessivel={noBotao && !enviando ? `Baixar imagens. ${noBotao}` : 'Baixar imagens'} Icone={Download} tipo={noCelular ? 'secundario' : 'primario'} desabilitado={motivoDoBaixar !== null} motivo={enviando ? noBotao : undefined}
          aoTocar={() => void abrirBaixar()} />}
      </DicaDoBotao>
    </LinhaDeAcoes>
  );
  const cabecalho = (
    <View style={estilos.topo}>
      {/* Sem o ⓘ com o nome aberto: o título encurta ao digitar, o ⓘ passa sob o ponteiro e o balão cobriria o campo. */}
      <Cabecalho titulo={titulo} voltar="/treinador/posts" setaNaTrilha acoesNaLinha trilha={[{ rotulo: 'Posts', href: '/treinador/posts' }, { rotulo: titulo }]}
        descricao={nomeAberto ? undefined : 'A prévia é igual à imagem que você baixa. O post só é guardado quando você salva, e então abre em qualquer aparelho. Nada é publicado nas suas redes.'}
        aoLadoDoTitulo={<LapisDoNome aoTocar={() => setEditandoNome(true)} />}
        depoisDaAjuda={noCelular ? undefined : estado}
        acoes={noCelular ? undefined : acoes} />
      {/* No celular, numa fila só: dentro do cabeçalho o sino tiraria a largura delas. */}
      {noCelular ? acoes : null}
      {nomeAberto ? (
        <View style={estilos.nome}>
          <View style={estilos.campoDoNome}>
            <Campo rotulo="Nome do post" valor={rascunho.titulo} aoMudar={(novo) => mudar({ titulo: novo })} maxLength={LIMITES_DO_POST.titulo} autoFocus selectTextOnFocus
              onFocus={() => setEditandoNome(true)} onSubmitEditing={() => { if (nome) setEditandoNome(false); }} erro={nome ? null : 'Dê um nome ao post para salvar.'} />
          </View>
          {nome ? <Botao rotulo="Concluir" tipo="secundario" aoTocar={() => setEditandoNome(false)} /> : null}
        </View>
      ) : null}
    </View>
  );

  // ---- Prévia ----
  const semContatoDito = naoExisteMais(semContato) ? 'Este post foi excluído em outro aparelho.' : semContato ? 'Sem contato com o servidor. O post continua sendo escrito, e esta tela volta a acompanhar sozinha.' : null;
  const moldura = 2 * RECUO + 2;
  const comMiniaturas = moldura + LARGURA_DA_COLUNA_DE_PAGINAS + RECUO;
  // Inteira na janela, com a fila de ações: empilhada, sobra lugar para a tira e o começo das opções.
  // Um problema por vez: sem poder usar o texto do aluno, conferir o do Over não libera nada.
  const pedeConferir = faltaConferir && !emCurso && !travaDoAluno;
  const avisoDoAluno = escondidas.length ? <AvisoDeTextoEscondido paginas={escondidas} /> : semAutorizacao && !recusado ? <AvisoSemAutorizacao aoApagar={apagarTextoDeAluno} /> : null;
  const comAvisos = !!semContatoDito || !!falhou || pedeConferir || !!avisoDoAluno;
  const alturaAoLado = Math.max(320, janela.height - EM_VOLTA_DA_PAGINA - (comAvisos ? avisos : 0));
  const { aoLado, colunas, painel } = arranjoDoEditorDePost({ largura, alturaMaxima: alturaAoLado, moldura: comMiniaturas });
  const larguraDaMesa = aoLado ? largura - colunas * (painel + VAO) : largura;
  const centro = larguraDaMesa - (aoLado ? comMiniaturas : moldura);
  const alturaMaxima = aoLado ? alturaAoLado : Math.max(240, Math.min(420, janela.height * 0.42));
  const mesa = paginasNaMesa({ largura: centro, alturaMaxima, proporcao: LARGURA_DA_ARTE / ALTURAS[documento.formato], alturaFixa: !aoLado });
  const adicionar = () => { trocarPaginas([...paginas, novaPagina()], paginas.length); setAba('pagina'); };
  // A página aberta continua aberta, esteja ela na que andou ou numa das que deram lugar.
  const levarPagina = (de: number, para: number) => trocarPaginas(moverPara(paginas, de, para), moverPara(paginas.map((_, i) => i), de, para).indexOf(atual));
  const tira = (
    <TiraDePaginas documento={documento} atual={atual} comProblema={aVista.map((p, i) => p.length > 0 || numerosDaPagina(i).length > 0)} marca={marca} baixar={imagens.baixar} travada={travada} sobra={mesa.sobra}
      altura={aoLado ? mesa.altura + espaco(1) + ALVO_TOQUE : undefined} aoEscolher={setEscolhida} aoMover={levarPagina}
      aoAdicionar={adicionar} />
  );
  const acoesDaPagina = (
    <AcoesDaPagina atual={atual} total={paginas.length} travada={travada} estreita={noCelular}
      aoMover={(sentido) => trocarPaginas(moverPagina(paginas, atual, atual + sentido), atual + sentido)}
      aoDuplicar={() => trocarPaginas(duplicarPagina(paginas, atual), atual + 1)}
      aoApagar={apagar}
      refazer={comOver && paginas[atual].tipo !== 'FEEDBACKS' && !temTextoDeAluno(paginas[atual]) ? { motivo: travada ?? motivoParaNaoSalvar ?? (escritoNaPagina(paginas[atual]) ? null : 'Escreva algo na página primeiro.'), aoTocar: () => setRefazer({ aberto: true, pedindo: false, erro: null }) } : undefined} />
  );
  const vizinhas = vizinhasDaPagina(atual, paginas.length);

  const paineis: Record<Aba, { titulo: string; conteudo: ReactNode }> = {
    pagina: {
      titulo: `Página ${atual + 1}`,
      conteudo: refazendo === atual ? <Texto variante="suave">{`O ${NOME_DO_AGENTE} está refazendo esta página. As outras continuam abertas para editar.`}</Texto> : escondidas.length && textoEscondido(paginas[atual]) ? <Texto variante="suave">O texto desta página é de um aluno, e você não pode ver.</Texto> : (
        <AbaDaPagina key={atual} documento={documento} indice={atual} problemas={aVista[atual]} numeros={numerosDaPagina(atual)} baixar={imagens.baixar}
          envio={envioDe(atual)}
          alternativoAberto={alternativoAberto} aoAbrirAlternativo={setAlternativoAberto}
          aoMudar={(mudanca) => mudarPagina(atual, mudanca)}
          aoEscolherImagem={() => escolherImagem(atual)} aoSoltarImagem={(arquivo) => soltarImagem(atual, arquivo)} />
      ),
    },
    aparencia: {
      titulo: 'Aparência',
      conteudo: (
        <AbaDaAparencia documento={documento} indice={atual} marca={marca} baixar={imagens.baixar} aoMudar={mudarDocumento}
          envio={envioDe('autor')} aoMudarAutor={mudarAutor} aoEscolherFoto={() => escolherImagem('autor')} aoSoltarFoto={(arquivo) => soltarImagem('autor', arquivo)} />
      ),
    },
    legenda: { titulo: 'Legenda', conteudo: <AbaDaLegenda legenda={rascunho.legenda ?? ''} hashtags={documento.hashtags} linhas={colunas === 3 ? 22 : undefined} numeros={numeros.filter((n) => n.pagina === null).map(textoDoNumero)}
      motivoParaNaoCopiar={travaDoAluno ?? (faltaConferir ? `Confira o texto do ${NOME_DO_AGENTE} para copiar.` : null)} aoMudar={(legenda) => mudar({ legenda })} aoMudarHashtags={(hashtags) => mudarDocumento({ hashtags })} /> },
  };
  const camposComErro = erro ? Object.values(errosPorCampo(erro)) : [];

  // No celular ela fica na barra de baixo, junto do Salvar: quem rolou até as opções não veria o topo.
  const falha = ehConflito(erro) ? (
    <Alerta tom="atencao" titulo="Este post mudou em outro aparelho" texto="O que você fez aqui ainda não foi salvo. Escolha qual versão fica.">
      <LinhaDeAcoes>
        <Botao rotulo="Manter a minha" tipo="secundario" carregando={salvando} aoTocar={() => void manterOMeu()} />
        <Botao rotulo="Abrir a outra" tipo="secundario" desabilitado={salvando} aoTocar={() => void abrirOOutro()} />
      </LinhaDeAcoes>
    </Alerta>
  ) : codigoApi(erro) === 'POST_GERACAO_EM_ANDAMENTO' && !emCurso ? (
    <Alerta tom="atencao" titulo={`O ${NOME_DO_AGENTE} já está escrevendo este post`} texto="O pedido veio de outra aba ou aparelho. Acompanhar troca o que está nesta tela pelo que ele escrever.">
      <LinhaDeAcoes><Botao rotulo="Acompanhar" tipo="secundario" aoTocar={() => void abrirOOutro()} /></LinhaDeAcoes>
    </Alerta>
  ) : recusado ? (semAutorizacao ? <AvisoSemAutorizacao aoApagar={apagarTextoDeAluno} /> : null)
    : codigoApi(erro) === SEM_CONFERIR_O_TRECHO ? <AvisoDeConferirOTrecho carregando={salvando} aoConferir={conferiOTrecho} />
    : erro ? <MensagemErro texto={[textoDoErro(erro), ...camposComErro].join(' ')} erro={erro} /> : null;

  // A `key` mantém a folha montada quando o editor dá lugar ao andamento: depois de uma falha, a ideia digitada continua nela.
  const folhaDoOver = comOver ? (
    <FolhaCriarComOver key="over" visivel={pedindoPost} ideiaInicial={ideia} rascunho={rascunho} marca={marca} baixar={imagens.baixar} bloqueio={nome ? motivoParaNaoSalvar : enviando ? ESPERE_A_IMAGEM : null}
      aoMudar={mudar} aoMudarDocumento={mudarDocumento} aoGerar={gerar} aoFechar={() => setPedindoPost(false)} />
  ) : null;

  const folhaDoTexto = colando ? (
    <FolhaTextoPronto documento={documento} marca={marca} comOver={comOver} aoUsar={(p) => void usarTexto(p)} aoFechar={() => setColando(false)} />
  ) : null;

  if (emCurso && emCurso.pagina === null) {
    return (
      <TelaDoEditor barra={null} largura={LARGURA_EDITOR}
        cabecalho={<Cabecalho titulo={titulo} voltar="/treinador/posts" setaNaTrilha trilha={[{ rotulo: 'Posts', href: '/treinador/posts' }, { rotulo: titulo }]} />}>
        <PaginasSendoEscritas documento={documento} geracao={emCurso} marca={marca} semContato={semContatoDito} baixar={imagens.baixar} />
        {folhaDoOver}
      </TelaDoEditor>
    );
  }

  return (
    <TelaDoEditor cabecalho={cabecalho} barra={null} largura={LARGURA_EDITOR}
      rodape={noCelular ? <View style={estilos.rodape}>{falha}<View style={estilos.linhaDoRodape}><View style={estilos.estado}>{estado}</View>{botaoSalvar}</View></View> : undefined}>
      {noCelular ? null : falha}
      {comAvisos ? (
        <View style={estilos.empilhado} onLayout={(e) => setAvisos(e.nativeEvent.layout.height + VAO)}>
          {semContatoDito ? <Alerta tom="atencao" texto={semContatoDito} /> : null}
          {falhou ? <AvisoDaFalha geracao={falhou} aoTentar={comOver ? tentarDeNovo : undefined} aoDispensar={() => setFalhaVista(falhou.chave)} /> : null}
          {avisoDoAluno}
          {pedeConferir ? <AvisoDeConferir numeros={numeros.length} carregando={salvando} aoConferir={() => void abrirBaixar()} /> : null}
        </View>
      ) : null}

      {/* `colunasLivres`: a prévia e as opções têm a altura do conteúdo; a diferença fica no fim da mais curta. */}
      <View onLayout={aoMedir} style={aoLado ? estilos.colunas : estilos.empilhado} {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
        {/* Sem medida ainda, nada: nascer empilhado e virar colunas remontaria os campos. */}
        {largura === 0 ? null : (
          <>
            <View style={[estilos.mesa, { backgroundColor: cores.superficie2, borderColor: cores.divisor }, aoLado ? [estilos.mesaAoLado, { width: larguraDaMesa }, GRUDADA] : null]}>
              {aoLado ? tira : null}
              <View style={estilos.palco}>
                <View style={[estilos.paginas, { height: mesa.altura }]}>
                  <View style={[estilos.moldura, { borderColor: cores.divisor }]}>
                    {refazendo === atual ? <LugarDaPagina largura={mesa.pagina - 2} altura={mesa.altura - 2} texto="Refazendo a página" />
                      : <PreviaDaPagina documento={documento} pagina={paginas[atual]} marca={marca} largura={mesa.pagina - 2} nome={`Prévia da página ${atual + 1}`} baixar={imagens.baixar} />}
                  </View>
                  {mesa.vizinha > 0 ? (
                    <View style={[estilos.vizinhas, { width: mesa.vizinha }]}>
                      {vizinhas.map((i) => (
                        <Atalho key={i} aoTocar={() => setEscolhida(i)}>
                          <PreviaDaPagina documento={documento} pagina={paginas[i]} marca={marca} largura={mesa.vizinha} nome={`Página ${i + 1}`} baixar={imagens.baixar} />
                        </Atalho>
                      ))}
                      {vizinhas.length < 2 ? (
                        <Atalho aoTocar={adicionar} desabilitado={travada !== null} style={[estilos.maisUma, { borderColor: cores.bordaCampo }]}>
                          <Plus size={24} color={cores.acao} strokeWidth={2} />
                          <Texto variante="bloco" style={estilos.centro}>Adicionar página</Texto>
                          {vizinhas.length === 0 ? <Texto variante="suave" style={estilos.centro}>{`Com mais de uma página, o post vira carrossel. São até ${PAGINAS_MAXIMAS}.`}</Texto> : null}
                        </Atalho>
                      ) : null}
                    </View>
                  ) : null}
                </View>
                {/* No celular o balão do Over desvia da tira e das ações: na primeira vista elas ficam bem no canto dele. */}
                {aoLado ? acoesDaPagina : <Flutuante style={estilos.embaixo}>{tira}{acoesDaPagina}</Flutuante>}
              </View>
            </View>
            {colunas > 1 ? (colunas === 3 ? EM_TRES : EM_DUAS).map((abas) => (
              <View key={abas[0]} style={[estilos.empilhado, { width: painel }]}>
                {abas.map((a) => <Cartao key={a} titulo={paineis[a].titulo}>{paineis[a].conteudo}</Cartao>)}
              </View>
            )) : (
              <View style={[estilos.opcoes, aoLado ? { width: painel } : null, { backgroundColor: cores.superficie, borderColor: cores.divisor, boxShadow: cores.sombra }]}>
                <Abas<Aba> ativa={aba} aoMudar={setAba} vao={espaco(2.5)} abas={[
                  { valor: 'pagina', rotulo: paineis.pagina.titulo, problema: aVista[atual].length ? 'atencao' : undefined },
                  { valor: 'aparencia', rotulo: paineis.aparencia.titulo },
                  { valor: 'legenda', rotulo: paineis.legenda.titulo },
                ]}>
                  {paineis[aba].conteudo}
                </Abas>
              </View>
            )}
          </>
        )}
      </View>

      <FolhaBaixarPost visivel={baixando} post={rascunho} problemas={problemas} alterado={situacao !== 'salvo'} salvar={() => salvar()} aoFechar={() => setBaixando(false)}
        conferir={faltaConferir ? salvo : null} semPoderConferir={suporte ? 'Só a equipe da consultoria confere o texto.' : null} aoReceber={adotar} aoFalhar={setErro} aoEditar={editarNoEditor} />
      <PainelRefazer visivel={refazer.aberto} numero={atual + 1} pedindo={refazer.pedindo} erro={refazer.erro} forcaDoPost={geracao?.forca} aoConfirmar={(forca) => void refazerEsta(forca)} aoCancelar={() => setRefazer({ aberto: false, pedindo: false, erro: null })} />
      {folhaDoOver}
      {folhaDoTexto}
    </TelaDoEditor>
  );
}

/** A vizinha ou a página a mais, ao lado da aberta: só orienta e serve de atalho para o mouse; quem usa teclado ou leitor de tela tem as miniaturas. */
function Atalho({ aoTocar, desabilitado, style, children }: { aoTocar: () => void; desabilitado?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <Pressable aria-hidden focusable={false} tabIndex={-1} importantForAccessibility="no-hide-descendants" onPress={aoTocar} disabled={desabilitado}
      style={(estado) => [style, { opacity: desabilitado ? 0.4 : style ? 1 : sobre(estado) ? 0.85 : 0.55 }]}>
      {children}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  topo: { gap: espaco(1.5) },
  nome: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: espaco(1), maxWidth: 640 },
  campoDoNome: { flexGrow: 1, flexShrink: 1, flexBasis: 240, minWidth: 0 },
  rodape: { flexGrow: 1, flexShrink: 1, minWidth: 0, gap: espaco(1) },
  linhaDoRodape: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(2) },
  estado: { flexShrink: 1, minWidth: 120 },
  empilhado: { gap: VAO },
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO },
  mesa: { borderWidth: 1, borderRadius: RAIO, padding: RECUO },
  vizinhas: { alignSelf: 'stretch', gap: VAO },
  maisUma: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: espaco(1), padding: espaco(2), borderWidth: 1, borderStyle: 'dashed', borderRadius: RAIO },
  centro: { textAlign: 'center' },
  mesaAoLado: { flexDirection: 'row', gap: RECUO },
  palco: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, alignItems: 'center', gap: espaco(1) },
  paginas: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', gap: VAO },
  embaixo: { alignSelf: 'stretch', alignItems: 'center', gap: espaco(1) },
  moldura: { borderWidth: 1 },
  opcoes: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2) },
});
