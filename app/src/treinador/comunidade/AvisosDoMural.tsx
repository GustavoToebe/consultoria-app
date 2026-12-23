import { ChevronDown, ChevronUp, Plus } from 'lucide-react-native';
import { type ReactNode, useContext, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import type { PostDoMural } from '../../api/comunidadeTipos';
import { Alfinete, BotaoDeAcoes, Interacoes, type PropsDaPublicacao, SelosDaPublicacao } from '../../comunidade/CartaoDaPublicacao';
import { FotosDaPublicacao } from '../../comunidade/FotosDaPublicacao';
import { TempoDaPublicacao } from '../../comunidade/TempoDaPublicacao';
import type { PaginasDoMural } from '../../comunidade/usePaginasDoMural';
import { VAO_DO_MURAL } from '../../dominio/arranjoDoMuralDaEquipe';
import { avisoLongo, LINHAS_DO_AVISO, rotuloDosAvisos, temMais } from '../../dominio/publicacoesDoMural';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { elementoDaWeb } from '../../ui/Balao';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { FolgaDoBalao } from '../../ui/Flutuante';
import { FOLGA_DO_BOTAO } from '../../ui/folgaDoBotao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/** `position: sticky` existe no react-native-web (CSS), mas não no tipo do React Native (o mesmo do `MuralComLateral`). */
const GRUDADA = (Platform.OS === 'web' ? { position: 'sticky', top: espaco(2) } : {}) as unknown as ViewStyle;
/** Espaço em volta da rolagem de dentro: sem ele o contorno do foco sairia cortado nas bordas. */
const SOBRA_DO_FOCO = 4;
const ROLA_POR_DENTRO = (Platform.OS === 'web' ? { overflowY: 'auto', margin: -SOBRA_DO_FOCO, padding: SOBRA_DO_FOCO } : {}) as unknown as ViewStyle;

interface Props {
  avisos: PaginasDoMural;
  /** Sem isso (quem não publica), o "Novo aviso" não aparece. */
  aoNovoAviso?: () => void;
  /** Há busca ou "Só denunciadas": o vazio é do filtro, não do mural. */
  filtrado: boolean;
  children: (aviso: PostDoMural) => ReactNode;
}

/** Os avisos da equipe à direita das publicações, cada um uma vez só, fixados primeiro. Gruda ao rolar e rola por dentro. */
export function ColunaDeAvisos({ largura, ...props }: Props & { largura: number }) {
  const janela = useWindowDimensions();
  // A coluna acaba acima do recuo do fim da página (o "↑" ou o balão): mais alta, o fim da rolagem a empurrava para fora do alto.
  const fimDaPagina = useContext(FolgaDoBalao) || FOLGA_DO_BOTAO;
  return (
    <View testID="coluna-dos-avisos" role="complementary" aria-label="Avisos"
      style={[estilos.coluna, { width: largura }, GRUDADA]}>
      <View style={[estilos.avisos, ROLA_POR_DENTRO, Platform.OS === 'web' && { maxHeight: janela.height - espaco(2) - fimDaPagina + 2 * SOBRA_DO_FOCO }]}>
        <View style={estilos.titulo}>
          <Texto variante="bloco" nivel={2}>Avisos</Texto>
          {props.aoNovoAviso ? <NovoAviso aoTocar={props.aoNovoAviso} /> : null}
        </View>
        <ListaDeAvisos {...props} />
      </View>
    </View>
  );
}

/** No celular os avisos ficam em cima, recolhidos numa linha ("2 avisos fixados"); sem nenhum, a linha já oferece criar um. */
export function AvisosRecolhidos(props: Props) {
  const { cores } = useTema();
  const [aberto, setAberto] = useState(false);
  const posts = props.avisos.posts;
  const vazio = !!posts && !posts.length;
  const Seta = aberto ? ChevronUp : ChevronDown;
  if (vazio) {
    return (
      <View testID="avisos-no-topo" role="region" aria-label="Avisos" style={estilos.titulo}>
        <Texto variante="suave">{textoSemAvisos(props.filtrado)}</Texto>
        {props.aoNovoAviso ? <NovoAviso aoTocar={props.aoNovoAviso} /> : null}
      </View>
    );
  }
  return (
    <View testID="avisos-no-topo" role="region" aria-label="Avisos" style={estilos.recolhidos}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberto }} aria-expanded={aberto} onPress={() => setAberto((a) => !a)}
        style={(e) => [estilos.abrir, { borderColor: cores.divisor, backgroundColor: sobre(e) ? cores.sobre : cores.superficie }]}>
        {posts?.some((p) => p.fixado) ? <Alfinete /> : null}
        <Texto style={estilos.rotuloDeAbrir}>{posts ? rotuloDosAvisos(props.avisos.total, posts.filter((p) => p.fixado).length) : 'Avisos'}</Texto>
        <Seta size={18} color={cores.textoSuave} aria-hidden />
      </Pressable>
      {aberto ? <>
        {props.aoNovoAviso ? <NovoAviso aoTocar={props.aoNovoAviso} /> : null}
        <ListaDeAvisos {...props} />
      </> : null}
    </View>
  );
}

const textoSemAvisos = (filtrado: boolean) => (filtrado ? 'Nenhum aviso encontrado com esse filtro.' : 'Nenhum aviso');
const NovoAviso = ({ aoTocar }: { aoTocar: () => void }) => <Botao rotulo="Novo aviso" tipo="acao" Icone={Plus} aoTocar={aoTocar} />;

function ListaDeAvisos({ avisos, filtrado, children }: Props) {
  const { posts, erro } = avisos;
  return (
    <>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={avisos.recarregar} />
        : !posts ? <Esqueleto cartoes={2} texto="Carregando os avisos" />
          : !posts.length ? <Texto variante="suave">{textoSemAvisos(filtrado)}</Texto> : posts.map(children)}
      {avisos.erroAoCarregarMais ? <MensagemErro texto={textoDoErro(avisos.erroAoCarregarMais)} erro={avisos.erroAoCarregarMais} tentarDeNovo={avisos.carregarMais} />
        : temMais(avisos.pagina) ? <Botao rotulo="Ver mais avisos" tipo="secundario" carregando={avisos.carregandoMais} aoTocar={avisos.carregarMais} /> : null}
    </>
  );
}

/** Um aviso, compacto: o texto (4 linhas e "Ver mais"), quem e quando, e as mesmas reações e comentários da publicação. */
export function CartaoDoAviso({ post, larguraDaColuna, baixarFoto, aoAbrirMenu, ...interacoes }: PropsDaPublicacao) {
  return (
    <Cartao>
      <View style={estilos.conteudo}>
        <TextoDoAviso texto={post.texto} />
        {aoAbrirMenu ? <BotaoDeAcoes post={post} aoTocar={aoAbrirMenu} /> : null}
      </View>
      <SelosDaPublicacao post={post} />
      <FotosDaPublicacao post={post} larguraDaColuna={larguraDaColuna} baixarFoto={baixarFoto} />
      <View style={estilos.meta}>
        {post.fixado ? <Alfinete /> : null}
        <Texto variante="pequeno">{`${post.autorNome} ·`}</Texto>
        <TempoDaPublicacao criadoEm={post.criadoEm} />
      </View>
      <Interacoes post={post} {...interacoes} />
    </Cartao>
  );
}

function TextoDoAviso({ texto }: { texto: string }) {
  const { cores } = useTema();
  const ref = useRef<View>(null);
  const [aberto, setAberto] = useState(false);
  // Na web o próprio texto cortado diz se sobrou linha; até ele dizer (e no celular), vale o palpite pelo tamanho do texto.
  const [sobrou, setSobrou] = useState<boolean | null>(null);
  const passa = sobrou ?? avisoLongo(texto);
  return (
    <View style={estilos.texto}>
      <View ref={ref} onLayout={() => {
        const cortado = elementoDaWeb(ref.current)?.firstElementChild;
        if (cortado && !aberto) setSobrou(cortado.scrollHeight > cortado.clientHeight + 1);
      }}>
        <Texto numberOfLines={aberto ? undefined : LINHAS_DO_AVISO}>{texto}</Texto>
      </View>
      {passa ? (
        <Pressable accessibilityRole="button" accessibilityLabel={aberto ? 'Ver menos do aviso' : 'Ver mais do aviso'} accessibilityState={{ expanded: aberto }}
          aria-expanded={aberto} onPress={() => setAberto((a) => !a)} style={(e) => [estilos.verMais, sobre(e) && { backgroundColor: cores.sobre }]}>
          <Texto style={estilos.verMaisTexto}>{aberto ? 'Ver menos' : 'Ver mais'}</Texto>
        </Pressable>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { flexShrink: 0, alignSelf: 'flex-start' },
  avisos: { gap: espaco(2) },
  titulo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  recolhidos: { gap: VAO_DO_MURAL / 2 },
  abrir: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(2), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  rotuloDeAbrir: { fontFamily: fontes.semi, flexGrow: 1, flexShrink: 1 },
  conteudo: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  texto: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  verMais: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1), marginLeft: -espaco(1), borderRadius: RAIO_CONTROLE },
  verMaisTexto: { fontFamily: fontes.semi },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(0.5) },
});
