import { Download, Plus, Sparkles } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';

import { buscarPost, criarPost, enviarImagemDoPost, excluirPost, salvarPost, type AutorDoPost, type DadosDoPost, type DocumentoDoPost, type PaginaDoPost, type Post } from '../../api/posts';
import { anexarFoto } from '../../aluno/atualizacao/fotos/enviarFotoDoAparelho';
import { escolherFoto, FotoRecusada, prepararArquivosDeFoto, type FotoPronta } from '../../aluno/atualizacao/fotos/prepararFoto';
import { assistenteVisivel, NOME_DO_AGENTE } from '../../dominio/agente';
import { arranjoDoEditorDePost, paginasNaMesa, vizinhasDaPagina } from '../../dominio/arranjoDosPosts';
import { ALTURAS, LARGURA_DA_ARTE } from '../../dominio/arte';
import {
  comTextoGerado, duplicarPagina, hashtagsDemais, logoDaPagina, PAGINAS_MAXIMAS, LIMITES_DA_IMAGEM_DO_POST, LIMITES_DO_POST, moverPagina, NOME_DO_POST_NOVO, novaPagina, novoPost, problemasDaPagina, rascunhoDe,
  type PaginaEmEdicao, type PostEmEdicao,
} from '../../dominio/post';
import { postNoServidor, salvoHoje, situacaoDoPost } from '../../dominio/postNoServidor';
import { SUGESTOES } from '../../dominio/sugestoesDePost';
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
import { errosPorCampo, textoDoErro } from '../../ui/erros';
import { Flutuante } from '../../ui/Flutuante';
import { useGuardaDeSaida } from '../../ui/GuardaDeSaida';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { sobre } from '../../ui/sobre';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { LapisDoNome } from '../dieta/NomeDoModeloDeDieta';
import { ehConflito } from '../financeiro/comum';
import { IndicadorDeSalvamento } from '../plano/IndicadorDeSalvamento';
import { TelaDoEditor } from '../plano/TelaDoEditor';
import { AbaDaAparencia } from './AbaDaAparencia';
import { AbaDaLegenda } from './AbaDaLegenda';
import { AbaDaPagina } from './AbaDaPagina';
import { AcoesDaPagina } from './AcoesDaPagina';
import { apagarAoSair } from './descarte';
import { FolhaBaixarPost } from './FolhaBaixarPost';
import { FolhaEscreverComIa } from './FolhaEscreverComIa';
import { imagensDoPost } from './imagensDoPost';
import { PreviaDaPagina } from './PreviaDaPagina';
import { LARGURA_DA_COLUNA_DE_PAGINAS, TiraDePaginas } from './TiraDePaginas';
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

/** `sugestao`: por onde o post novo começa. `escrever`: já abre a folha do Over. `aoCriar`: o post novo foi salvo e tem endereço. */
interface Novo { sugestao?: string; escrever?: boolean; aoCriar: (id: string) => void }

export function TelaDoPost({ id, ...novo }: Novo & { id: string }) {
  const marca = useMarcaDoPost();
  const post = useCarregar(id === POST_NOVO ? null : id, buscarPost);
  if (id === POST_NOVO) {
    const base = novoPost(marca, SUGESTOES.find((s) => s.id === novo.sugestao) ?? { titulo: NOME_DO_POST_NOVO });
    return <EditorDoPost inicial={null} base={base} {...novo} />;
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
function EditorDoPost({ inicial, base: baseInicial, escrever = false, aoCriar }: { inicial: Post | null; base: DadosDoPost } & Partial<Novo>) {
  const { agenteHabilitado, pode } = useSessao();
  const { cores } = useTema();
  const { avisar } = useAviso();
  const marca = useMarcaDoPost();
  const janela = useWindowDimensions();
  const { largura, aoMedir } = useFaixaDeLargura();
  const [base] = useState(() => rascunhoDe(baseInicial));
  const [servidor] = useState(() => postNoServidor({ criar: criarPost, salvar: salvarPost, excluir: excluirPost }, inicial));
  const [imagens] = useState(() => imagensDoPost(() => servidor.atual()?.id ?? ''));
  const [salvo, setSalvo] = useState(inicial);
  const [guardado, setGuardado] = useState(inicial !== null);
  const [rascunho, setRascunho] = useState<PostEmEdicao>(base);
  const [escolhida, setEscolhida] = useState(0);
  const [aba, setAba] = useState<Aba>('pagina');
  const [editandoNome, setEditandoNome] = useState(false);
  const [alternativoAberto, setAlternativoAberto] = useState(false);
  const [tentouBaixar, setTentouBaixar] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [envio, setEnvio] = useState<{ alvo: Alvo; enviando: boolean; erro: string | null; pronta?: FotoPronta } | null>(null);
  const [baixando, setBaixando] = useState(false);
  const comOver = assistenteVisivel(agenteHabilitado, pode);
  const [escrevendo, setEscrevendo] = useState(escrever && comOver);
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
  const enviando = !!envio?.enviando;
  const { situacao, perdeAoSair } = situacaoDoPost({ rascunho, base, salvo, guardado });
  const problemas = paginas.map((p) => problemasDaPagina(documento, p, { nome: marca.nome, temLogo: !!logoDaPagina(documento, p, marca) }));
  // Página em branco não é erro: o alerta espera a pessoa mexer nela ou tentar baixar.
  const aVista = problemas.map((p, i) => (tentouBaixar || paginas[i].mexida ? p : []));
  const motivoParaNaoSalvar = enviando ? ESPERE_A_IMAGEM : !nome ? 'Dê um nome ao post para salvar.' : hashtagsDemais(documento.hashtags) ? `Deixe até ${LIMITES_DO_POST.hashtags} hashtags para salvar.` : null;

  const mudar = (mudanca: Partial<DadosDoPost>) => setRascunho((r) => ({ ...r, ...mudanca }));
  const mudarDocumento = (mudanca: Partial<PostEmEdicao['documento']>) => setRascunho((r) => ({ ...r, documento: { ...r.documento, ...mudanca } }));
  const mudarPagina = (i: number, mudanca: Partial<PaginaDoPost>) =>
    setRascunho((r) => ({ ...r, documento: { ...r.documento, paginas: r.documento.paginas.map((p, x) => (x === i ? { ...p, ...mudanca, mexida: true } : p)) } }));
  const mudarAutor = (mudanca: Partial<AutorDoPost>) =>
    setRascunho((r) => ({ ...r, documento: { ...r.documento, autor: { ...r.documento.autor, ...mudanca } } }));
  /** Troca a lista de páginas e abre uma; o aviso de erro da imagem é da posição antiga. */
  const trocarPaginas = (novas: PaginaEmEdicao[], abrir: number) => { setEnvio(null); mudarDocumento({ paginas: novas }); setEscolhida(abrir); };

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

  // ---- Servidor ----
  /** Imagem e texto com IA precisam do post lá; ele segue como não salvo até a pessoa salvar ou baixar. */
  const garantir = async (): Promise<string> => {
    const post = await servidor.garantir({ ...rascunho, titulo: nome || NOME_DO_POST_NOVO });
    setSalvo((s) => s ?? post);
    return post.id;
  };
  /** O id do post salvo, ou `null`. `versao`: a do servidor, quando a pessoa mantém a dela por cima do que outro aparelho salvou. */
  const salvar = async (versao?: number): Promise<string | null> => {
    if (motivoParaNaoSalvar) return null;
    setSalvando(true);
    setErro(null);
    try {
      const post = await servidor.salvar(rascunho, versao);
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
  const manterOMeu = async () => {
    try { await salvarEAvisar((await buscarPost(salvo!.id)).versao); } catch (e) { setErro(e); }
  };
  const abrirOOutro = async () => {
    try {
      const novo = await buscarPost(salvo!.id);
      servidor.trocar(novo);
      setSalvo(novo);
      setRascunho(rascunhoDe(novo));
      setErro(null);
    } catch (e) { setErro(e); }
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
  const idParaOEndereco = aoCriar && guardado && !perdeAoSair && !baixando && !escrevendo && !saindo ? salvo?.id : undefined;
  useEffect(() => {
    if (!idParaOEndereco) return;
    let vivo = true;
    depoisDeFecharAsFolhas(() => depoisDeFecharAsFolhas(() => { if (vivo) aoCriar?.(idParaOEndereco); }));
    return () => { vivo = false; };
  }, [idParaOEndereco, aoCriar]);

  // ---- Imagem própria ----
  const enviar = async (alvo: Alvo, pronta: FotoPronta) => {
    setEnvio({ alvo, enviando: true, erro: null });
    try {
      const dados = new FormData();
      await anexarFoto(dados, pronta);
      const { id: imagemId } = await enviarImagemDoPost(await garantir(), dados);
      if (pronta.arquivo) imagens.guardar(imagemId, pronta.arquivo);
      if (alvo === 'autor') mudarAutor({ imagemId });
      else mudarPagina(alvo, { fundo: 'IMAGEM', imagemId });
      setEnvio(null);
    } catch (e) {
      setEnvio({ alvo, enviando: false, erro: textoDoErro(e), pronta });
    }
  };
  const usar = async (alvo: Alvo, escolher: () => Promise<FotoPronta | null>) => {
    try {
      const pronta = await escolher();
      // Quem saiu enquanto a foto era preparada não ganha um post novo.
      if (pronta && montada.current) await enviar(alvo, pronta);
    } catch (e) {
      setEnvio({ alvo, enviando: false, erro: e instanceof FotoRecusada ? e.message : textoDoErro(e) });
    }
  };
  const escolherImagem = (alvo: Alvo) => void usar(alvo, () => escolherFoto('galeria', LIMITES_DA_IMAGEM_DO_POST));
  const soltarImagem = (alvo: Alvo, arquivo: File) => void usar(alvo, async () => {
    const { fotos, recusa } = await prepararArquivosDeFoto([arquivo], LIMITES_DA_IMAGEM_DO_POST);
    if (recusa) throw new FotoRecusada(recusa);
    return fotos[0] ?? null;
  });
  const envioDe = (alvo: Alvo) => {
    if (envio?.alvo !== alvo) return { enviando: false, erro: null };
    const { pronta } = envio;
    return { enviando: envio.enviando, erro: envio.erro, tentarDeNovo: pronta ? () => void enviar(alvo, pronta) : undefined };
  };

  // ---- Topo ----
  const noCelular = janela.width < LARGURA_MENU_LATERAL;
  const estado = (
    <IndicadorDeSalvamento situacao={salvando ? 'salvando' : erro && !ehConflito(erro) ? 'erro' : situacao} salvoAs={salvoHoje(salvo?.atualizadoEm)} />
  );
  const motivoDoSalvar = motivoParaNaoSalvar ?? (situacao === 'salvo' ? 'Já está salvo.' : null);
  const botaoSalvar = (
    <DicaDoBotao rotulo="Salvar rascunho" motivo={motivoDoSalvar ?? undefined}>
      {/* No celular o "Salvo às 12:28" ao lado já é o motivo. */}
      {(noBotao) => <Botao rotulo="Salvar" rotuloAcessivel="Salvar rascunho" tipo={noCelular ? 'primario' : 'secundario'} carregando={salvando} desabilitado={motivoDoSalvar !== null}
        motivo={motivoParaNaoSalvar ? noBotao : undefined} aoTocar={() => void salvarEAvisar()} />}
    </DicaDoBotao>
  );
  const nomeAberto = editandoNome || !nome;
  const acoes = (
    <LinhaDeAcoes>
      {comOver ? <Botao rotulo={`Escrever com o ${NOME_DO_AGENTE}`} Icone={Sparkles} tipo="secundario" aoTocar={() => setEscrevendo(true)} /> : null}
      {noCelular ? null : botaoSalvar}
      <DicaDoBotao rotulo="Baixar imagens" motivo={enviando ? ESPERE_A_IMAGEM : undefined}>
        {(noBotao) => <Botao rotulo="Baixar" rotuloAcessivel="Baixar imagens" Icone={Download} tipo={noCelular ? 'secundario' : 'primario'} desabilitado={enviando} motivo={noBotao}
          aoTocar={() => { setTentouBaixar(true); setBaixando(true); }} />}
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
  const moldura = 2 * RECUO + 2;
  const comMiniaturas = moldura + LARGURA_DA_COLUNA_DE_PAGINAS + RECUO;
  // Inteira na janela, com a fila de ações: empilhada, sobra lugar para a tira e o começo das opções.
  const alturaAoLado = Math.max(320, janela.height - EM_VOLTA_DA_PAGINA);
  const { aoLado, colunas, painel } = arranjoDoEditorDePost({ largura, alturaMaxima: alturaAoLado, moldura: comMiniaturas });
  const larguraDaMesa = aoLado ? largura - colunas * (painel + VAO) : largura;
  const centro = larguraDaMesa - (aoLado ? comMiniaturas : moldura);
  const alturaMaxima = aoLado ? alturaAoLado : Math.max(240, Math.min(420, janela.height * 0.42));
  const mesa = paginasNaMesa({ largura: centro, alturaMaxima, proporcao: LARGURA_DA_ARTE / ALTURAS[documento.formato], alturaFixa: !aoLado });
  const travada = enviando ? ESPERE_A_IMAGEM : null;
  const adicionar = () => { trocarPaginas([...paginas, novaPagina()], paginas.length); setAba('pagina'); };
  const tira = (
    <TiraDePaginas documento={documento} atual={atual} comProblema={aVista.map((p) => p.length > 0)} marca={marca} baixar={imagens.baixar} travada={travada} sobra={mesa.sobra}
      altura={aoLado ? mesa.altura + espaco(1) + ALVO_TOQUE : undefined} aoEscolher={setEscolhida}
      aoAdicionar={adicionar} />
  );
  const acoesDaPagina = (
    <AcoesDaPagina atual={atual} total={paginas.length} travada={travada}
      aoMover={(sentido) => trocarPaginas(moverPagina(paginas, atual, atual + sentido), atual + sentido)}
      aoDuplicar={() => trocarPaginas(duplicarPagina(paginas, atual), atual + 1)}
      aoApagar={apagar} />
  );
  const vizinhas = vizinhasDaPagina(atual, paginas.length);

  const paineis: Record<Aba, { titulo: string; conteudo: ReactNode }> = {
    pagina: {
      titulo: `Página ${atual + 1}`,
      conteudo: (
        <AbaDaPagina key={atual} documento={documento} indice={atual} problemas={aVista[atual]} baixar={imagens.baixar}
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
    legenda: { titulo: 'Legenda', conteudo: <AbaDaLegenda legenda={rascunho.legenda ?? ''} hashtags={documento.hashtags} linhas={colunas === 3 ? 22 : undefined} aoMudar={(legenda) => mudar({ legenda })} aoMudarHashtags={(hashtags) => mudarDocumento({ hashtags })} /> },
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
  ) : erro ? <MensagemErro texto={[textoDoErro(erro), ...camposComErro].join(' ')} erro={erro} /> : null;

  return (
    <TelaDoEditor cabecalho={cabecalho} barra={null} largura={LARGURA_EDITOR}
      rodape={noCelular ? <View style={estilos.rodape}>{falha}<View style={estilos.linhaDoRodape}><View style={estilos.estado}>{estado}</View>{botaoSalvar}</View></View> : undefined}>
      {noCelular ? null : falha}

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
                    <PreviaDaPagina documento={documento} pagina={paginas[atual]} marca={marca} largura={mesa.pagina - 2} nome={`Prévia da página ${atual + 1}`} baixar={imagens.baixar} />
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

      <FolhaBaixarPost visivel={baixando} post={rascunho} problemas={problemas} alterado={situacao !== 'salvo'} salvar={() => salvar()} aoFechar={() => setBaixando(false)} />
      {comOver ? (
        <FolhaEscreverComIa visivel={escrevendo} garantir={garantir} rascunho={rascunho} aoMudar={mudar} aoFechar={() => setEscrevendo(false)}
          aoUsar={(texto) => {
            const antes = rascunho;
            setRascunho((r) => {
              const novo: DocumentoDoPost = comTextoGerado(r.documento, texto);
              return { ...r, legenda: texto.legenda || r.legenda, documento: { ...novo, paginas: novo.paginas.map((p) => ({ ...p, mexida: true })) } };
            });
            setEnvio(null);
            setEscolhida(0);
            setAba('pagina');
            setEscrevendo(false);
            avisar('Texto colocado no post. Revise antes de salvar.', 'sucesso', { rotulo: 'Desfazer', aoTocar: () => setRascunho(antes) });
          }} />
      ) : null}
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
