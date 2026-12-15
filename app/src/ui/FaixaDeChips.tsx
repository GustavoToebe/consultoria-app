import { type ReactNode, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native';

import { ladosEscondidos } from '../dominio/rolagemHorizontal';
import { espaco, LARGURA_MENU_LATERAL } from '../tema/tokens';
import { useFundoDaArea } from './fundoDaArea';

interface Props {
  children: ReactNode;
  /** Cor do fundo atrás da faixa (fundo da tela ou superfície do cartão), para o esmaecido casar. */
  fundo?: string;
  contentContainerStyle?: StyleProp<ViewStyle>;
  accessibilityRole?: 'tablist' | 'radiogroup';
  accessibilityLabel?: string;
  /**
   * No PC (janela ≥ 768 px) os chips quebram linha em vez de rolar: com mouse a rolagem horizontal é escondida e
   * a faixa parece cortada. No celular continua rolando. Só para faixas curtas (sessões, tipos), não para datas.
   */
  quebrar?: boolean;
}

/** Largura do esmaecido em cada borda (as `Abas` também a usam como folga ao rolar a aba ativa para a vista). */
export const LARGURA_ESMAECIDO = 28;

/**
 * Chips em linha única com rolagem horizontal e, quando há mais do que cabe, um esmaecido na borda que indica que
 * continua (sem isso a faixa parecia cortada). Quatro faixas do fundo com opacidades crescentes fazem as vezes do
 * gradiente, sem biblioteca.
 */
export function FaixaDeChips({ children, fundo, contentContainerStyle, accessibilityRole, accessibilityLabel, quebrar }: Props) {
  const daArea = useFundoDaArea();
  const { width } = useWindowDimensions();
  const cor = fundo ?? daArea;
  const { direita, esquerda, medidas } = useEsmaecimento();
  if (quebrar && width >= LARGURA_MENU_LATERAL) {
    return (
      <View accessibilityRole={accessibilityRole} accessibilityLabel={accessibilityLabel} style={[estilos.chips, estilos.quebrada, contentContainerStyle]}>
        {children}
      </View>
    );
  }
  return (
    <View style={estilos.area}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        {...medidas}
        contentContainerStyle={[estilos.chips, contentContainerStyle]}>
        {children}
      </ScrollView>
      {direita ? <Esmaecido cor={cor} lado="direita" /> : null}
      {esquerda ? <Esmaecido cor={cor} lado="esquerda" /> : null}
    </View>
  );
}

/**
 * Mede uma rolagem horizontal e diz de que lado sobra conteúdo; `medidas` vai direto no `ScrollView`. Também usado
 * pela `FaixaRolavel` (abas e atalhos), que rola do mesmo jeito.
 */
export function useEsmaecimento() {
  const [visivel, setVisivel] = useState(0);
  const [total, setTotal] = useState(0);
  const [posicao, setPosicao] = useState(0);
  return {
    ...ladosEscondidos(posicao, visivel, total),
    medidas: {
      onLayout: (e: LayoutChangeEvent) => setVisivel(e.nativeEvent.layout.width),
      onContentSizeChange: (w: number) => setTotal(w),
      scrollEventThrottle: 50,
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => setPosicao(e.nativeEvent.contentOffset.x),
    },
  };
}

/** Faixa que esmaece a borda de uma rolagem horizontal, indicando que há mais conteúdo daquele lado. */
export function Esmaecido({ cor, lado }: { cor: string; lado: 'esquerda' | 'direita' }) {
  const faixas = lado === 'direita' ? [0.25, 0.5, 0.75, 1] : [1, 0.75, 0.5, 0.25];
  return (
    <View pointerEvents="none" testID={`esmaecido-${lado}`} style={[estilos.esmaecido, lado === 'direita' ? estilos.direita : estilos.esquerda]}>
      {faixas.map((opacidade, i) => (
        <View key={i} style={[estilos.faixa, { backgroundColor: cor, opacity: opacidade }]} />
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  area: { position: 'relative', maxWidth: '100%' },
  // 8 px entre chips, a grade do protótipo de 30/10.
  chips: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingRight: espaco(1) },
  quebrada: { flexWrap: 'wrap', paddingRight: 0 },
  esmaecido: { position: 'absolute', top: 0, bottom: 0, width: LARGURA_ESMAECIDO, flexDirection: 'row' },
  direita: { right: 0 },
  esquerda: { left: 0 },
  faixa: { flex: 1 },
});
