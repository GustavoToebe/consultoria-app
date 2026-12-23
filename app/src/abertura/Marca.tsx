import type { ReactNode } from 'react';
import { Platform, type StyleProp, StyleSheet, type TextStyle, View, type ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';

import { Chapeu, medidasDoChapeu } from '../ui/EnfeitesDaFesta';
import { BARRAS, COR, NOME } from './medidas';
import { useVisual } from './visual';

type EstiloDeVista = StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
type EstiloDeTexto = StyleProp<AnimatedStyle<StyleProp<TextStyle>>>;

/** Símbolo (126×106) com as três barras; cada barra aceita o próprio estilo animado e um conteúdo por cima (a luz). */
export function Simbolo({
  estilo,
  estilosDasBarras,
  origemDasBarras = 'centro',
  dentroDaBarra,
  comChapeu = false,
  estiloDoChapeu,
}: {
  estilo?: EstiloDeVista;
  estilosDasBarras?: readonly [EstiloDeVista, EstiloDeVista, EstiloDeVista];
  origemDasBarras?: 'centro' | 'esquerda';
  dentroDaBarra?: ReactNode;
  /** Gorro ou chapéu da festa. As barras da abertura nativa não têm: ele entra só depois delas. */
  comChapeu?: boolean;
  estiloDoChapeu?: EstiloDeVista;
}) {
  const { festa, modo } = useVisual();
  return (
    <Animated.View style={[estilos.simbolo, estilo]} pointerEvents="none">
      {[0, 1, 2].map((i) => (
        <Animated.View
          key={i}
          style={[
            estilos.barra,
            { top: i * (BARRAS.altura + BARRAS.espaco) },
            origemDasBarras === 'esquerda' && estilos.origemNaEsquerda,
            estilosDasBarras?.[i],
          ]}
        >
          {dentroDaBarra}
        </Animated.View>
      ))}
      {comChapeu && festa ? (
        <Animated.View style={[estilos.chapeu, medidasDoChapeu(BARRAS.largura), estiloDoChapeu]}>
          <Chapeu festa={festa} modo={modo} simbolo={BARRAS.largura} />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

/** "OV" + três barras no lugar do "E" + "RTRAINING" (22 px, peso 600, `letter-spacing` 0,28em). */
export function NomeDoProduto({ estilo, estiloDoTexto }: { estilo?: EstiloDeVista; estiloDoTexto?: EstiloDeTexto }) {
  const { cores } = useVisual();
  const letras = [estilos.letras, { color: cores.texto }, estiloDoTexto];
  return (
    <Animated.View style={[estilos.nome, estilo]} pointerEvents="none">
      <Animated.Text style={letras} allowFontScaling={false}>
        OV
      </Animated.Text>
      <View style={estilos.barrasDoNome}>
        <View style={estilos.barraDoNome} />
        <View style={estilos.barraDoNome} />
        <View style={estilos.barraDoNome} />
      </View>
      <Animated.Text style={letras} allowFontScaling={false}>
        RTRAINING
      </Animated.Text>
    </Animated.View>
  );
}

/** O símbolo e o nome são uma imagem só para o leitor de tela ("Overtraining"); as peças ficam escondidas dentro dela. */
export function ConjuntoDaMarca({ children }: { children: ReactNode }) {
  return (
    <View
      style={StyleSheet.absoluteFill}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Overtraining"
      pointerEvents="none"
    >
      {children}
    </View>
  );
}

export const ESPACAMENTO_DO_NOME = NOME.espacamentoEm * NOME.tamanho;

const estilos = StyleSheet.create({
  simbolo: { width: BARRAS.largura, height: BARRAS.altura * 3 + BARRAS.espaco * 2 },
  barra: {
    position: 'absolute',
    left: 0,
    width: BARRAS.largura,
    height: BARRAS.altura,
    borderRadius: BARRAS.raio,
    backgroundColor: COR.marca,
    overflow: 'hidden',
  },
  chapeu: { position: 'absolute' },
  origemNaEsquerda: { transformOrigin: 'left center' },
  nome: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: NOME.tamanho },
  letras: {
    fontSize: NOME.tamanho,
    lineHeight: NOME.tamanho,
    fontWeight: '600',
    letterSpacing: ESPACAMENTO_DO_NOME,
    fontFamily: Platform.select({ android: 'sans-serif', ios: 'System' }),
    includeFontPadding: false,
  },
  barrasDoNome: { flexDirection: 'column', gap: NOME.barraEspaco, marginRight: ESPACAMENTO_DO_NOME },
  barraDoNome: { width: NOME.barraLargura, height: NOME.barraAltura, backgroundColor: COR.marca },
});
