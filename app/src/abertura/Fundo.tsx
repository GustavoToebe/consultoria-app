import { StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { amostrar, fracaoDoLaco, PISCA } from './animacoes';
import { COR_QUE_FALTA } from './coresQueFaltam';
import { BLOCO, type BlocoDeCanto, blocosDeCanto, BRILHO, CANTO, COR, GRADE, posicoesDaGrade } from './medidas';

/**
 * Fundo das prévias na janela inteira: brilho vermelho no alto, grade de 96 px centrada, "+" nos cruzamentos, os quatro
 * cantos e os blocos presos às laterais, piscando. Decorativo: fora do leitor de tela e do toque.
 * `relogio` nulo = blocos parados (movimento reduzido).
 */
export function Fundo({ largura, altura, relogio }: { largura: number; altura: number; relogio: SharedValue<number> | null }) {
  const { xs, ys } = posicoesDaGrade(largura, altura);
  // Cada linha da grade é uma faixa de 1 px em [p, p+1), como o `linear-gradient` de 1 px da prévia.
  const linhas = [
    ...xs.map((x) => `M${x} 0h1v${altura}h-1z`),
    ...ys.map((y) => `M0 ${y}h${largura}v1h-${largura}z`),
  ].join('');
  const meia = GRADE.cruz / 2;
  const cruzes = xs.flatMap((x) => ys.map((y) => `M${x + 0.5} ${y + 0.5 - meia}v${GRADE.cruz}M${x + 0.5 - meia} ${y + 0.5}h${GRADE.cruz}`)).join('');
  const m = CANTO.margem + 0.5;
  const t = CANTO.tamanho - 0.5;
  const cantos = [
    `M${m} ${m + t}V${m}H${m + t}`,
    `M${largura - m - t} ${m}H${largura - m}V${m + t}`,
    `M${m} ${altura - m - t}V${altura - m}H${m + t}`,
    `M${largura - m - t} ${altura - m}H${largura - m}V${altura - m - t}`,
  ].join('');
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={largura} height={altura}>
        <Defs>
          <RadialGradient
            id="brilho-da-abertura"
            gradientUnits="userSpaceOnUse"
            cx={largura / 2}
            cy={0}
            fx={largura / 2}
            fy={0}
            rx={BRILHO.raioX * largura}
            ry={BRILHO.raioY * altura}
          >
            <Stop offset={0} stopColor={BRILHO.cor} />
            <Stop offset={BRILHO.fimEm} stopColor={BRILHO.cor} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Path d={linhas} fill={GRADE.linha} />
        <Rect x={0} y={0} width={largura} height={altura} fill="url(#brilho-da-abertura)" />
        <Path d={cruzes} stroke={GRADE.cruzCor} strokeWidth={1} fill="none" />
      </Svg>
      {blocosDeCanto(largura, altura).map((bloco, i) => (
        <BlocoQuePisca key={i} bloco={bloco} relogio={relogio} />
      ))}
      <Svg width={largura} height={altura} style={StyleSheet.absoluteFill}>
        <Path d={cantos} stroke={COR.canto} strokeWidth={1} fill="none" />
      </Svg>
    </View>
  );
}

function BlocoQuePisca({ bloco, relogio }: { bloco: BlocoDeCanto; relogio: SharedValue<number> | null }) {
  const pisca = useAnimatedStyle(() => ({
    opacity: relogio ? amostrar(PISCA.opacidade, fracaoDoLaco(relogio.get(), PISCA.cicloMs, bloco.atraso)) : 1,
  }));
  const vermelho = bloco.tom === 'vermelho';
  return (
    <Animated.View
      style={[
        estilos.bloco,
        {
          left: bloco.x,
          top: bloco.y,
          backgroundColor: vermelho ? COR_QUE_FALTA.blocoVermelho : COR_QUE_FALTA.blocoCinza,
          borderColor: vermelho ? COR_QUE_FALTA.blocoVermelhoBorda : COR_QUE_FALTA.blocoCinzaBorda,
        },
        pisca,
      ]}
    />
  );
}

const estilos = StyleSheet.create({
  bloco: { position: 'absolute', width: BLOCO.largura, height: BLOCO.altura, borderRadius: BLOCO.raio, borderWidth: 1 },
});
