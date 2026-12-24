import { Download, Sparkles } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type TextInput, type ViewStyle } from 'react-native';

import { buscarPost, enviarImagemDoPost, salvarPost, type DadosDoPost, type DocumentoDoPost, type PaginaDoPost, type Post } from '../../api/posts';
import { anexarFoto } from '../../aluno/atualizacao/fotos/enviarFotoDoAparelho';
import { escolherFoto, FotoRecusada, prepararArquivosDeFoto, type FotoPronta } from '../../aluno/atualizacao/fotos/prepararFoto';
import { assistenteVisivel, NOME_DO_AGENTE } from '../../dominio/agente';
import { ALTURAS, LARGURA_DA_ARTE } from '../../dominio/arte';
import {
  comTextoGerado, dadosDoPost, duplicarPagina, LIMITES_DA_IMAGEM_DO_POST, moverPagina, novaPagina, postAlterado, problemasDaPagina, rascunhoDe,
} from '../../dominio/post';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_EDITOR, RAIO } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { errosPorCampo, textoDoErro } from '../../ui/erros';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Tela } from '../../ui/Tela';
import { useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { ehConflito } from '../financeiro/comum';
import { RodapeDeSalvar } from '../marca/RodapeDeSalvar';
import { AbaDaAparencia } from './AbaDaAparencia';
import { AbaDaLegenda } from './AbaDaLegenda';
import { AbaDaPagina } from './AbaDaPagina';
import { FolhaBaixarPost } from './FolhaBaixarPost';
import { FolhaEscreverComIa } from './FolhaEscreverComIa';
import { imagensDoPost } from './imagensDoPost';
import { PreviaDaPagina } from './PreviaDaPagina';
import { TiraDePaginas } from './TiraDePaginas';
import { useMarcaDoPost } from './useMarcaDoPost';

/** Daqui para cima a prévia fica ao lado das opções. */
const LADO_A_LADO = 800;
const VAO = espaco(3);
/** A coluna da prévia: no mínimo as ações da tira numa linha; as opções nunca ficam mais estreitas que isto. */
const PREVIA_MINIMA = 360;
const OPCOES_MINIMAS = 440;
const GRUDADA = (Platform.OS === 'web' ? { position: 'sticky', top: espaco(2) } : {}) as unknown as ViewStyle;
const ABAS = ['pagina', 'aparencia', 'legenda'] as const;
type Aba = (typeof ABAS)[number];

export function TelaDoPost({ id }: { id: string }) {
  const post = useCarregar(id, buscarPost);
  if (post.dados) return <EditorDoPost inicial={post.dados} />;
  return (
    <Tela largura={LARGURA_EDITOR}>
      <Cabecalho titulo="Post" voltar="/treinador/posts" trilha={[{ rotulo: 'Posts', href: '/treinador/posts' }, { rotulo: 'Post' }]} />
      {post.erro ? <MensagemErro texto={textoDoErro(post.erro)} erro={post.erro} tentarDeNovo={post.recarregar} /> : <Esqueleto texto="Carregando o post" />}
    </Tela>
  );
}

/** O rascunho mora aqui; `salvo` é o que está no servidor. Nada vai para o aparelho. */
function EditorDoPost({ inicial }: { inicial: Post }) {
  const { id } = inicial;
  const { agenteHabilitado, pode } = useSessao();
  const { cores } = useTema();
  const { avisar } = useAviso();
  const marca = useMarcaDoPost();
  const janela = useWindowDimensions();
  const { largura, aoMedir } = useFaixaDeLargura();
  const quadro = useFaixaDeLargura();
  const [salvo, setSalvo] = useState(inicial);
  const [rascunho, setRascunho] = useState<DadosDoPost>(() => rascunhoDe(inicial));
  const [imagens] = useState(() => imagensDoPost(id));
  const [escolhida, setEscolhida] = useState(0);
  const [aba, setAba] = useState<Aba>('pagina');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [envio, setEnvio] = useState<{ pagina: number; enviando: boolean; erro: string | null; pronta?: FotoPronta } | null>(null);
  const [baixando, setBaixando] = useState(false);
  const [escrevendo, setEscrevendo] = useState(false);
  const nome = useRef<TextInput>(null);

  const { documento } = rascunho;
  const { paginas } = documento;
  const atual = Math.min(escolhida, paginas.length - 1);
  const alterado = postAlterado(rascunho, salvo);
  const problemas = paginas.map((p) => problemasDaPagina(documento, p, { nome: marca.nome, temLogo: !!marca.logoUrl }));
  const semNome = rascunho.titulo.trim() ? null : 'Dê um nome ao post para salvar.';
  const enviando = !!envio?.enviando;

  const mudar = (mudanca: Partial<DadosDoPost>) => setRascunho((r) => ({ ...r, ...mudanca }));
  const mudarDocumento = (mudanca: Partial<DocumentoDoPost>) => setRascunho((r) => ({ ...r, documento: { ...r.documento, ...mudanca } }));
  const mudarPagina = (i: number, mudanca: Partial<PaginaDoPost>) =>
    setRascunho((r) => ({ ...r, documento: { ...r.documento, paginas: r.documento.paginas.map((p, x) => (x === i ? { ...p, ...mudanca } : p)) } }));
  /** Troca a lista de páginas e abre uma; o aviso de erro da imagem é da posição antiga. */
  const trocarPaginas = (novas: PaginaDoPost[], abrir: number) => { setEnvio(null); mudarDocumento({ paginas: novas }); setEscolhida(abrir); };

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

  // ---- Imagem própria ----
  const enviar = async (i: number, pronta: FotoPronta) => {
    setEnvio({ pagina: i, enviando: true, erro: null });
    try {
      const dados = new FormData();
      await anexarFoto(dados, pronta);
      const { id: imagemId } = await enviarImagemDoPost(id, dados);
      if (pronta.arquivo) imagens.guardar(imagemId, pronta.arquivo);
      mudarPagina(i, { fundo: 'IMAGEM', imagemId });
      setEnvio(null);
    } catch (e) {
      setEnvio({ pagina: i, enviando: false, erro: textoDoErro(e), pronta });
    }
  };
  const usar = async (escolher: () => Promise<FotoPronta | null>) => {
    try {
      const pronta = await escolher();
      if (pronta) await enviar(atual, pronta);
    } catch (e) {
      setEnvio({ pagina: atual, enviando: false, erro: e instanceof FotoRecusada ? e.message : textoDoErro(e) });
    }
  };
  const daPagina = envio?.pagina === atual ? envio : null;
  const { pronta: imagemPendente } = daPagina ?? {};

  // ---- Salvar ----
  /** `versao`: a do servidor, quando a pessoa decide manter a dela por cima do que outro aparelho salvou. */
  const salvar = async (versao = salvo.versao): Promise<boolean> => {
    if (semNome) {
      setAba('legenda');
      setTimeout(() => nome.current?.focus(), 0);
      return false;
    }
    setSalvando(true);
    setErro(null);
    try {
      setSalvo(await salvarPost(id, { ...dadosDoPost(rascunho), versao }));
      return true;
    } catch (e) {
      setErro(e);
      return false;
    } finally {
      setSalvando(false);
    }
  };
  const salvarEAvisar = async (versao?: number) => { if (await salvar(versao)) avisar('Rascunho salvo.', 'sucesso'); };
  const manterOMeu = async () => {
    try { await salvarEAvisar((await buscarPost(id)).versao); } catch (e) { setErro(e); }
  };
  const abrirOOutro = async () => {
    try {
      const novo = await buscarPost(id);
      setSalvo(novo);
      setRascunho(rascunhoDe(novo));
      setErro(null);
    } catch (e) { setErro(e); }
  };

  const aoLado = largura >= LADO_A_LADO;
  const proporcao = LARGURA_DA_ARTE / ALTURAS[documento.formato];
  // Inteira na janela: no celular sobra lugar para a tira; no PC, para o cabeçalho, a tira e a barra de salvar.
  const alturaMaxima = aoLado ? Math.max(320, janela.height - 420) : Math.min(420, janela.height * 0.5);
  // A coluna tem a largura do Feed em qualquer formato: trocar de formato não mexe nas opções. O resto da tela é delas.
  const colunaDaPrevia = Math.max(PREVIA_MINIMA, Math.min(Math.floor(alturaMaxima * LARGURA_DA_ARTE / ALTURAS.FEED), largura - VAO - OPCOES_MINIMAS));
  // Tela larga (2560 em diante): os três painéis lado a lado, sem abas.
  const semAbas = aoLado && largura - colunaDaPrevia - VAO >= 3 * OPCOES_MINIMAS + 2 * VAO;
  const larguraDaPrevia = Math.floor(Math.min(quadro.largura, alturaMaxima * proporcao));
  const comOver = assistenteVisivel(agenteHabilitado, pode);
  const paineis: Record<Aba, { titulo: string; conteudo: ReactNode }> = {
    pagina: {
      titulo: `Página ${atual + 1}`,
      conteudo: (
        <AbaDaPagina key={atual} documento={documento} indice={atual} problemas={problemas[atual]} baixar={imagens.baixar}
          envio={{ enviando: !!daPagina?.enviando, erro: daPagina?.erro ?? null, tentarDeNovo: imagemPendente ? () => void enviar(atual, imagemPendente) : undefined }}
          aoMudar={(mudanca) => mudarPagina(atual, mudanca)}
          aoEscolherImagem={() => void usar(() => escolherFoto('galeria', LIMITES_DA_IMAGEM_DO_POST))}
          aoSoltarImagem={(arquivo) => void usar(async () => {
            const { fotos, recusa } = await prepararArquivosDeFoto([arquivo], LIMITES_DA_IMAGEM_DO_POST);
            if (recusa) throw new FotoRecusada(recusa);
            return fotos[0] ?? null;
          })} />
      ),
    },
    aparencia: { titulo: 'Aparência', conteudo: <AbaDaAparencia documento={documento} indice={atual} marca={marca} baixar={imagens.baixar} aoMudar={mudarDocumento} /> },
    legenda: { titulo: 'Legenda', conteudo: <AbaDaLegenda rascunho={rascunho} erroNoNome={semNome} nomeRef={nome} aoMudar={mudar} /> },
  };
  const camposComErro = erro ? Object.values(errosPorCampo(erro)) : [];

  return (
    <Tela largura={LARGURA_EDITOR}>
      <Cabecalho titulo={rascunho.titulo.trim() || 'Post sem nome'} voltar="/treinador/posts" trilha={[{ rotulo: 'Posts', href: '/treinador/posts' }, { rotulo: rascunho.titulo.trim() || 'Post sem nome' }]}
        descricao="A prévia é igual à imagem que você baixa. O rascunho fica guardado na consultoria e abre em qualquer aparelho depois de salvar. Nada é publicado nas suas redes."
        acoes={(
          <LinhaDeAcoes>
            {comOver ? <Botao rotulo={`Escrever com o ${NOME_DO_AGENTE}`} Icone={Sparkles} tipo="secundario" aoTocar={() => setEscrevendo(true)} /> : null}
            <Botao rotulo="Baixar imagens" Icone={Download} aoTocar={() => setBaixando(true)} desabilitado={enviando} motivo="Aguarde a imagem terminar de enviar." />
          </LinhaDeAcoes>
        )} />
      {ehConflito(erro) ? (
        <Alerta tom="atencao" titulo="Este post mudou em outro aparelho" texto="O que você fez aqui ainda não foi salvo. Escolha qual versão fica.">
          <LinhaDeAcoes>
            <Botao rotulo="Manter a minha" tipo="secundario" carregando={salvando} aoTocar={() => void manterOMeu()} />
            <Botao rotulo="Abrir a outra" tipo="secundario" desabilitado={salvando} aoTocar={() => void abrirOOutro()} />
          </LinhaDeAcoes>
        </Alerta>
      ) : erro ? <MensagemErro texto={[textoDoErro(erro), ...camposComErro].join(' ')} erro={erro} /> : null}

      {/* `colunasLivres`: a prévia e as opções têm a altura do conteúdo; a diferença fica no fim da mais curta. */}
      <View onLayout={aoMedir} style={aoLado ? estilos.duasColunas : estilos.umaColuna} {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
        <View style={[estilos.colunaDaPrevia, aoLado ? [{ width: colunaDaPrevia }, GRUDADA] : null]}>
          <View onLayout={quadro.aoMedir} style={estilos.quadro}>
            {larguraDaPrevia > 0 ? (
              <View style={[estilos.moldura, { borderColor: cores.divisor }]}>
                <PreviaDaPagina documento={documento} pagina={paginas[atual]} marca={marca} largura={larguraDaPrevia} nome={`Prévia da página ${atual + 1}`} baixar={imagens.baixar} />
              </View>
            ) : null}
          </View>
          <TiraDePaginas documento={documento} atual={atual} comProblema={problemas.map((p) => p.length > 0)} marca={marca} baixar={imagens.baixar}
            travada={enviando ? 'Aguarde a imagem terminar de enviar.' : null} aoEscolher={setEscolhida}
            aoMover={(sentido) => trocarPaginas(moverPagina(paginas, atual, atual + sentido), atual + sentido)}
            aoDuplicar={() => trocarPaginas(duplicarPagina(paginas, atual), atual + 1)}
            aoApagar={apagar}
            aoAdicionar={() => { trocarPaginas([...paginas, novaPagina()], paginas.length); setAba('pagina'); }} />
        </View>
        {/* Sem medida ainda, nada: nascer com abas e virar painéis remontaria os campos. */}
        {largura === 0 ? null : semAbas ? (
          <View style={[estilos.cede, estilos.paineis]} {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
            {ABAS.map((a) => (
              <View key={a} style={estilos.cede}><Cartao titulo={paineis[a].titulo}>{paineis[a].conteudo}</Cartao></View>
            ))}
          </View>
        ) : (
          <View style={[estilos.opcoes, aoLado ? estilos.cede : null, { backgroundColor: cores.superficie, borderColor: cores.divisor, boxShadow: cores.sombra }]}>
            <Abas<Aba> ativa={aba} aoMudar={setAba} vao={espaco(2.5)} abas={[
              { valor: 'pagina', rotulo: paineis.pagina.titulo, problema: problemas[atual].length ? 'atencao' : undefined },
              { valor: 'aparencia', rotulo: paineis.aparencia.titulo },
              { valor: 'legenda', rotulo: paineis.legenda.titulo, problema: semNome ? 'perigo' : undefined },
            ]}>
              {paineis[aba].conteudo}
            </Abas>
          </View>
        )}
      </View>
      <RodapeDeSalvar alterado={alterado} rotulo="Salvar rascunho" salvando={salvando} aoSalvar={() => void salvarEAvisar()} motivo={enviando ? 'Aguarde a imagem terminar de enviar.' : semNome} />

      <FolhaBaixarPost visivel={baixando} post={rascunho} id={id} problemas={problemas} alterado={alterado} salvar={() => salvar()} aoFechar={() => setBaixando(false)} />
      {comOver ? (
        <FolhaEscreverComIa visivel={escrevendo} postId={id} rascunho={rascunho} aoFechar={() => setEscrevendo(false)}
          aoUsar={(texto) => {
            const antes = rascunho;
            setRascunho((r) => ({ ...r, legenda: texto.legenda || r.legenda, documento: comTextoGerado(r.documento, texto) }));
            setEnvio(null);
            setEscolhida(0);
            setAba('pagina');
            setEscrevendo(false);
            avisar('Texto colocado no post. Revise antes de salvar.', 'sucesso', { rotulo: 'Desfazer', aoTocar: () => setRascunho(antes) });
          }} />
      ) : null}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  umaColuna: { gap: VAO },
  duasColunas: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO },
  colunaDaPrevia: { gap: espaco(2) },
  quadro: { alignSelf: 'stretch', alignItems: 'center' },
  moldura: { borderWidth: 1 },
  opcoes: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2) },
  cede: { flex: 1, minWidth: 0 },
  paineis: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO },
});
