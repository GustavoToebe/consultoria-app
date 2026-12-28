import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';

import { useTema } from '../../tema/TemaProvider';

const LADO = 10;

/** O quadriculado de "aqui não há fundo", atrás da prévia do cartão transparente. É só da tela: nunca entra no `<svg>` exportado. */
export function Quadriculado() {
  const { cores } = useTema();
  return (
    <View style={StyleSheet.absoluteFill} aria-hidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="quadriculado" width={2 * LADO} height={2 * LADO} patternUnits="userSpaceOnUse">
            <Rect width={2 * LADO} height={2 * LADO} fill={cores.superficie} />
            <Path d={`M0 0h${LADO}v${LADO}H0zM${LADO} ${LADO}h${LADO}v${LADO}H${LADO}z`} fill={cores.divisor} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#quadriculado)" />
      </Svg>
    </View>
  );
}
