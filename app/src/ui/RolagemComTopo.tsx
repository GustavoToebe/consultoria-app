import { ArrowUp } from 'lucide-react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Keyboard, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View, type HostInstance, type StyleProp, type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useTema } from '../tema/TemaProvider';
import { BARRA_VISIVEL, proximaBarra, TOPO_DA_BARRA } from '../dominio/barraAoRolar';
import { ALVO_TOQUE, espaco, LARGURA_MENU_LATERAL, RAIO } from '../tema/tokens';
import { useBarraAoRolar, useDonaDaBarra } from './BarraAoRolar';
import { Flutuante, FolgaDoBalao } from './Flutuante';
import { FOLGA_DO_BOTAO } from './folgaDoBotao';
import { usePortalDaFolha } from './portalDaFolha';
import { useMovimentoReduzido } from './useMovimentoReduzido';

/** Quem está dentro de uma rolagem registra pontos (`AlvoDeRolagem`) e pede para rolar até eles. */
export interface Rolagem {
  registrar: (chave: string, vista: View | null) => void;
  /** Rola até o primeiro da lista que estiver na tela (depois de um instante, para a tela redesenhar antes). */
  rolarAte: (chaves: readonly string[]) => void;
  /** Volta ao início sem animação (a moldura dos editores, que não desmonta, ao trocar de plano). */
  rolarAoInicio: () => void;
  /** Onde a rolagem está agora (px) e ir para uma posição sem animação: cada aba da ficha volta onde estava (15/12). */
  posicao: () => number;
  rolarPara: (y: number) => void;
}

const RolagemContexto = createContext<Rolagem | null>(null);

/** Sem rolagem por perto (teste, tela sem `Tela`), `rolarAte` não faz nada. */
export function useRolagem(): Rolagem {
  return useContext(RolagemContexto) ?? SEM_ROLAGEM;
}
const SEM_ROLAGEM: Rolagem = { registrar: () => undefined, rolarAte: () => undefined, rolarAoInicio: () => undefined, posicao: () => 0, rolarPara: () => undefined };

/** Rolagem (px) a partir da qual aparece o botão de voltar ao início. */
const LIMITE_TOPO = 400;
/** O maior recuo de baixo que uma tela usa no conteúdo da rolagem. */
const MARGEM_DA_FOLGA = espaco(6);
/** Movimento mínimo (px) para contar como rolar para cima ou para baixo (ignora o tremor do dedo). */
const DIFERENCA_MINIMA = 4;

/**
 * Web: reserva a faixa da barra de rolagem mesmo quando ela não aparece (`scrollbar-gutter: stable`). Sem isto, perto do limite de
 * altura a barra surge e tira ~15 px de largura; o que tem altura proporcional à largura (a capa 16:9 do vídeo, medida por `onLayout`
 * na `Grade`) fica mais baixo, o conteúdo passa a caber, a barra some, a largura volta e o ciclo recomeça: a tela piscava. Com a faixa
 * fixa a largura útil não depende de a barra existir. Barra overlay (celular, macOS) não ocupa espaço e não muda nada.
 * Só nas telas (`preencher`; numa folha a faixa vazia deixaria 32 px à direita contra 16 à esquerda do conteúdo) e a partir de
 * `LARGURA_MENU_LATERAL`: abaixo disso o aparelho é de toque (barra sobreposta) e 15 px a menos quebrariam as barras de 390 px.
 * Numa folha (16/12, a lista de compras piscava), só com `reservarBarra` e nos dois lados (`both-edges`), para o recuo do
 * conteúdo ficar igual à esquerda e à direita.
 * shortcut: folha sem `reservarBarra` não reserva a faixa; uma que decida colunas pela largura medida e esconda o conteúdo
 * enquanto mede ainda pode piscar perto da altura máxima; ligar `reservarBarra` nela quando aparecer.
 */
const FAIXA_DA_BARRA: StyleProp<ViewStyle> = Platform.OS === 'web' ? ({ scrollbarGutter: 'stable' } as ViewStyle) : undefined;
const FAIXA_DOS_DOIS_LADOS: StyleProp<ViewStyle> = Platform.OS === 'web' ? ({ scrollbarGutter: 'stable both-edges' } as ViewStyle) : undefined;

/**
 * Para onde rolar (px) a fim de o campo focado ficar inteiro na janela, com `folga` de ar; `null` se já está visível. Campo mais
 * alto que a janela fica com o topo à mostra. Existe porque, com o teclado aberto, a janela da rolagem encolhe depois de o
 * foco já ter entrado e nada rola o campo de volta para cima do teclado.
 */
export function deslocamentoParaMostrar(campo: { topo: number; altura: number }, deslocamento: number, janela: number, folga: number): number | null {
  if (janela <= 0) return null;
  const fim = campo.topo + campo.altura + folga;
  if (fim > deslocamento + janela) return Math.max(0, Math.min(fim - janela, campo.topo - folga));
  if (campo.topo - folga < deslocamento) return Math.max(0, campo.topo - folga);
  return null;
}

interface Props {
  children: ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  /** Ocupa a altura toda do pai (telas); sem isto encolhe junto com o conteúdo (folhas com altura máxima). */
  preencher?: boolean;
  /** Reserva a faixa da barra dos dois lados também fora das telas (a `Folha` com `reservarBarra`). */
  reservarBarra?: boolean;
  /**
   * O "Voltar ao início" só aparece quando cabe na margem ao lado do conteúdo, que tem esta largura: num formulário de opções na
   * largura toda ele ficaria por cima de um campo ou de uma opção (inscrição pública, 23/12).
   */
  topoSoAoLadoDe?: number;
}

/**
 * ScrollView com o botão flutuante "Voltar ao início da página", usado nas telas e nas folhas. O botão só aparece
 * depois de 400 px e enquanto a pessoa rola para cima (quem rola para baixo está lendo ou marcando séries, e o botão
 * parado no canto cobria o ✓ da série e a seta do último item).
 */
export function RolagemComTopo({ children, contentContainerStyle, preencher, reservarBarra, topoSoAoLadoDe }: Props) {
  const { cores } = useTema();
  // Barra de baixo do aluno no celular (`ui/BarraAoRolar`): só a rolagem da tela publica a direção; dentro de outra
  // rolagem (folha aberta pela tela) não. Fora do layout do aluno, nada muda.
  const aninhada = useContext(RolagemContexto) !== null;
  const barra = useBarraAoRolar();
  const dona = useDonaDaBarra(!!preencher && !aninhada);
  const folgaDaBarra = dona && barra ? barra.altura : 0;
  const estadoDaBarra = useRef(BARRA_VISIVEL);
  const progresso = barra?.progresso;
  // O "Voltar ao início" fica acima da barra e desce junto quando ela sai.
  const subirComABarra = useAnimatedStyle(() => ({ transform: [{ translateY: (progresso ? progresso.get() : 0) * folgaDaBarra }] }));
  const { width } = useWindowDimensions();
  // O botão (44) com 16 de cada lado, nas duas margens de um conteúdo centralizado.
  const cabeOTopo = topoSoAoLadoDe === undefined || width >= topoSoAoLadoDe + 2 * (ALVO_TOQUE + espaco(4));
  const reduzido = useMovimentoReduzido();
  const rolagem = useRef<ScrollView>(null);
  const [longe, setLonge] = useState(false);
  const area = useRef<View>(null);
  const deslocamento = useRef(0);
  const alvos = useRef(new Map<string, View>());
  // A folga só existe quando o botão pode aparecer (dá para rolar mais de `LIMITE_TOPO`). Antes valia sempre: numa folha
  // ou tela curta sobravam 68 px vazios embaixo do último item, acima do rodapé (evidência 05 do guia de 10/11).
  // `conteudo` é a altura sem a folga, para a decisão não oscilar ao pôr ou tirar a folga; `total` é a altura medida inteira.
  // Com o balão do assistente na tela (`FolgaDoBalao`), a página que rola reserva a altura dele, mesmo rolando pouco.
  const doBalao = useContext(FolgaDoBalao);
  const naFolha = usePortalDaFolha() !== null;
  const folgaDoBalao = preencher && !aninhada && !naFolha ? doBalao : 0;
  const medidas = useRef({ conteudo: 0, total: 0, janela: 0, folga: 0 });
  const [folga, setFolga] = useState(0);
  const conferirFolga = useCallback(() => {
    const m = medidas.current;
    // Na web o conteúdo pode ser medido antes da janela: decidir com janela 0 liga a folga, a margem abaixo a segura ligada
    // (o recuo não dispara nova medida) e ela só sai depois, puxando a tela 52 px debaixo do toque.
    if (!m.janela) return;
    // Tela que (já) não rola: a barra de baixo volta.
    if (m.total - m.janela <= TOPO_DA_BARRA) {
      estadoDaBarra.current = BARRA_VISIVEL;
      if (dona) barra?.publicar(false);
    }
    // A folga toma o lugar do recuo do conteúdo, então a conta cai um pouco ao entrar: a margem evita ligar e desligar sem fim.
    const limite = (folgaDoBalao ? 0 : LIMITE_TOPO) - (m.folga ? MARGEM_DA_FOLGA : 0);
    const nova = m.conteudo - m.janela > limite ? folgaDoBalao || FOLGA_DO_BOTAO : 0;
    if (nova === m.folga) return;
    m.folga = nova;
    setFolga(nova);
  }, [dona, barra, folgaDoBalao]);
  useEffect(conferirFolga, [conferirFolga]);
  const registrar = useCallback((chave: string, vista: View | null) => {
    if (vista) alvos.current.set(chave, vista);
    else alvos.current.delete(chave);
  }, []);
  const rolarAte = useCallback((chaves: readonly string[]) => {
    setTimeout(() => {
      const alvo = chaves.map((c) => alvos.current.get(c)).find((v) => v !== undefined);
      // Medida dentro do conteúdo, que não depende de onde a tela está rolada: o deslocamento guardado no último evento fica velho
      // quando o conteúdo novo é mais curto e o navegador encolhe a posição sozinho (a lista parava além do começo).
      const conteudo = conteudoDaRolagem(rolagem.current);
      if (alvo && conteudo) alvo.measureLayout(conteudo, (_x, topo) => rolagem.current?.scrollTo({ y: Math.max(0, topo - espaco(2)), animated: !reduzido }), () => undefined);
    }, 80);
  }, [reduzido]);
  const rolarAoInicio = useCallback(() => rolagem.current?.scrollTo({ y: 0, animated: false }), []);
  const posicao = useCallback(() => deslocamento.current, []);
  const rolarPara = useCallback((y: number) => rolagem.current?.scrollTo({ y: Math.max(0, y), animated: false }), []);
  const contexto = useMemo(() => ({ registrar, rolarAte, rolarAoInicio, posicao, rolarPara }), [registrar, rolarAte, rolarAoInicio, posicao, rolarPara]);
  // Com o teclado aberto a janela encolhe (KeyboardAvoidingView da `Tela` e da `Folha`): traz o campo focado de volta à vista.
  // Antes media contra `getInnerViewNode()` (um número): no Fabric o `measureLayout` saía calado e nada rolava (01/12, o rodapé
  // da folha cobria o campo). Fora desta rolagem (campo de uma folha por cima da tela) a medida falha ou cai fora do
  // conteúdo, e nada acontece.
  const mostrarCampoFocado = useCallback(() => {
    const campo = TextInput.State.currentlyFocusedInput();
    const conteudo = conteudoDaRolagem(rolagem.current);
    if (!campo || !conteudo) return;
    campo.measureLayout(conteudo, (_x, topo, _largura, altura) => {
      if (topo < 0 || topo > medidas.current.total) return;
      const destino = deslocamentoParaMostrar({ topo, altura }, deslocamento.current, medidas.current.janela, espaco(2));
      if (destino !== null) rolagem.current?.scrollTo({ y: destino, animated: !reduzido });
    }, () => undefined);
  }, [reduzido]);
  // Web: a janela da rolagem encolhe (teclado do celular pela `visualViewport` na `Folha`, janela menor, rodapé que cresce) e
  // o navegador só rola o campo à vista ao focar. Mede pelo DOM, no `onLayout` (que na web vem do ResizeObserver).
  const mostrarCampoFocadoNaWeb = useCallback(() => {
    const no: unknown = rolagem.current?.getScrollableNode();
    const campo = document.activeElement;
    if (!(no instanceof HTMLElement) || !(campo instanceof HTMLElement) || !no.contains(campo) || !campo.matches('input, textarea')) return;
    const caixa = campo.getBoundingClientRect();
    const topo = caixa.top - no.getBoundingClientRect().top + no.scrollTop;
    const destino = deslocamentoParaMostrar({ topo, altura: caixa.height }, no.scrollTop, no.clientHeight, espaco(2));
    // Pelo `scrollTo` da ScrollView: o react-native-web troca o `scrollTo` do próprio nó pelo dele (`{ x, y, animated }`), e
    // o `{ top }` do DOM viraria rolar ao topo.
    if (destino !== null) rolagem.current?.scrollTo({ y: destino, animated: !reduzido });
  }, [reduzido]);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let espera: ReturnType<typeof setTimeout> | undefined;
    // Se a janela não encolher (ou encolher antes do evento), o `onLayout` não basta: confere de novo depois do ajuste.
    const inscricao = Keyboard.addListener('keyboardDidShow', () => {
      clearTimeout(espera);
      espera = setTimeout(mostrarCampoFocado, 120);
    });
    return () => { clearTimeout(espera); inscricao.remove(); };
  }, [mostrarCampoFocado]);
  return (
    <RolagemContexto.Provider value={contexto}>
    <View ref={area} style={[estilos.area, preencher && estilos.preencher]}>
      <ScrollView
        ref={rolagem}
        style={reservarBarra ? FAIXA_DOS_DOIS_LADOS : preencher && width >= LARGURA_MENU_LATERAL ? FAIXA_DA_BARRA : undefined}
        contentContainerStyle={[contentContainerStyle, folga ? { paddingBottom: folga } : null]}
        keyboardShouldPersistTaps="handled"
        onLayout={(e) => {
          medidas.current.janela = e.nativeEvent.layout.height;
          conferirFolga();
          if (Platform.OS === 'web') mostrarCampoFocadoNaWeb();
          else if (Keyboard.isVisible()) mostrarCampoFocado();
        }}
        onContentSizeChange={(_largura, altura) => {
          medidas.current.total = altura;
          medidas.current.conteudo = altura - medidas.current.folga - folgaDaBarra;
          conferirFolga();
        }}
        scrollEventThrottle={100}
        onScroll={(e) => {
          const y = e.nativeEvent.contentOffset.y;
          const anterior = deslocamento.current;
          deslocamento.current = y;
          if (dona) {
            // O máximo vem do próprio evento: o `onContentSizeChange` chega depois quando a tela cresce ao carregar (web).
            const maximo = e.nativeEvent.contentSize.height - e.nativeEvent.layoutMeasurement.height;
            estadoDaBarra.current = proximaBarra({ anterior, atual: y, maximo, estado: estadoDaBarra.current });
            barra?.publicar(estadoDaBarra.current.escondida);
          }
          if (y <= LIMITE_TOPO) setLonge(false);
          else if (y < anterior - DIFERENCA_MINIMA) setLonge(true);
          else if (y > anterior + DIFERENCA_MINIMA) setLonge(false);
        }}>
        {children}
        {/* O fim da tela nunca fica atrás do bloco de baixo visível (selo, descanso e barra), que passa por cima. */}
        {folgaDaBarra > 0 ? <View aria-hidden style={{ height: folgaDaBarra }} /> : null}
      </ScrollView>
      {longe && cabeOTopo ? (
        <Animated.View style={[estilos.botao, { bottom: espaco(2) + folgaDaBarra }, subirComABarra]}>
          <Flutuante>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Voltar ao início da página"
            onPress={() => rolagem.current?.scrollTo({ y: 0, animated: !reduzido })}
            style={({ pressed }) => [estilos.botaoDesenho, { backgroundColor: cores.superficie, borderColor: cores.bordaCampo, opacity: pressed ? 0.7 : 1 }]}>
            <ArrowUp size={20} color={cores.texto} />
          </Pressable>
          </Flutuante>
        </Animated.View>
      ) : null}
    </View>
    </RolagemContexto.Provider>
  );
}

/**
 * O conteúdo da rolagem como elemento, para o `measureLayout` (no Fabric ele só aceita o elemento; o número do
 * `getInnerViewNode` faz a medida sair calada). O `getInnerViewRef` existe no React Native 0.86, mas não nos tipos.
 */
function conteudoDaRolagem(rolagem: ScrollView | null): HostInstance | null {
  return rolagem && 'getInnerViewRef' in rolagem && typeof rolagem.getInnerViewRef === 'function' ? rolagem.getInnerViewRef() : null;
}

const estilos = StyleSheet.create({
  area: { flexShrink: 1, minHeight: 0 },
  preencher: { flex: 1 },
  botao: { position: 'absolute', right: espaco(2), bottom: espaco(2) },
  botaoDesenho: { width: ALVO_TOQUE, height: ALVO_TOQUE, borderRadius: RAIO, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
