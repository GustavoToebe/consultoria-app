import { Image } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, Path } from 'react-native-svg';

import type { EstiloDoElo } from '../../../api/gamificacaoTipos';
import type { FaceDaPatente } from '../../../dominio/comemoracaoDaPatente';
import { caminho, entrando, parte, pedacos, pontosDaPatente, rachaduras, type Pedaco } from '../../../dominio/desenhoDaPatente';
import { BRANCO_DA_LUZ, LUZ_DA_PATENTE, PEDRA_DA_PATENTE } from '../../../tema/tokens';
import { DesenhoDaPatente, useArteDoElo, useIdDaTinta } from '../../../ui/Patente';
import { caixa, cheio, type Palco } from './pecas';
import { LADO_DA_ARTE } from './SimboloNovo';

const DESENHO = '-50 -50 100 100';

/** O símbolo antigo treme cada vez mais, racha em linhas de luz e fica branco, até o estouro. Noutro estilo do elo, a arte só treme: as rachaduras seguem o recorte da pedra. */
export function SimboloAntigo({ palco: { x, y, u, cena, tempos }, patente, estiloDoElo, escala }: {
  palco: Palco; patente: FaceDaPatente; estiloDoElo?: EstiloDoElo; escala: number;
}) {
  const { arte, aoFalhar } = useArteDoElo(estiloDoElo, patente);
  const { carrega: [de, ate], estoura } = tempos;
  const lado = 100 * escala;
  const estilo = useAnimatedStyle(() => {
    const t = cena.get();
    const q = entrando(parte(t, de, ate - de));
    return {
      opacity: t < estoura ? 1 : 0,
      transform: [{ translateX: Math.sin(t * 120) * 4 * q * u }, { translateY: Math.cos(t * 101) * 3.4 * q * u }, { scale: 1 - 0.13 * q }],
    };
  });
  const branco = useAnimatedStyle(() => ({ opacity: 0.75 * entrando(parte(cena.get(), ate - 0.35, 0.35)) }));
  if (arte) {
    const daArte = LADO_DA_ARTE * escala;
    return (
      <Animated.View testID="simbolo-antigo" style={[caixa(x, y, daArte), estilo]}>
        <Image source={arte} onError={aoFalhar} accessible={false} style={{ width: daArte, height: daArte }} />
      </Animated.View>
    );
  }
  return (
    <Animated.View testID="simbolo-antigo" style={[caixa(x, y, lado), estilo]}>
      <Svg width={lado} height={lado} viewBox={DESENHO}><DesenhoDaPatente patente={patente} /></Svg>
      {rachaduras().map((d, k) => <Rachadura key={k} d={d} patente={patente} lado={lado} inicio={de + 0.1 + k * 0.12} cena={cena} />)}
      <Animated.View style={[cheio, branco]}>
        <Svg width={lado} height={lado} viewBox={DESENHO}><Path d={caminho(pontosDaPatente(patente.codigo))} fill={BRANCO_DA_LUZ} /></Svg>
      </Animated.View>
    </Animated.View>
  );
}

function Rachadura({ d, patente, lado, inicio, cena }: { d: string; patente: FaceDaPatente; lado: number; inicio: number; cena: Palco['cena'] }) {
  const id = useIdDaTinta();
  const estilo = useAnimatedStyle(() => {
    const q = parte(cena.get(), inicio, 0.3);
    return { opacity: q > 0 ? 0.95 : 0, transform: [{ scale: Math.max(0.01, q) }] };
  });
  return (
    <Animated.View style={[cheio, estilo]}>
      <Svg width={lado} height={lado} viewBox={DESENHO}>
        <Defs><ClipPath id={id}><Path d={caminho(pontosDaPatente(patente.codigo))} /></ClipPath></Defs>
        <G clipPath={`url(#${id})`}><Path d={d} fill="none" stroke={BRANCO_DA_LUZ} strokeWidth={2} /></G>
      </Svg>
    </Animated.View>
  );
}

/** Os pedaços dele voam para fora, caem e somem em 1 segundo. */
export function Pedacos({ palco, patente, escala }: { palco: Palco; patente: FaceDaPatente; escala: number }) {
  return pedacos(patente.codigo).map((p, k) => <PedacoVoando key={k} palco={palco} pedaco={p} patente={patente} escala={escala} />);
}
function PedacoVoando({ palco: { x, y, u, cena, tempos: { pedacos: [de, ate] } }, pedaco, patente, escala }: {
  palco: Palco; pedaco: Pedaco; patente: FaceDaPatente; escala: number;
}) {
  const { angulo, velocidade, giro, claro, d } = pedaco;
  const lado = 100 * escala;
  const estilo = useAnimatedStyle(() => {
    const q = cena.get() - de;
    return {
      opacity: q < 0 ? 0 : 1 - parte(q, 0.45, ate - de - 0.45),
      transform: [
        { translateX: Math.cos(angulo) * velocidade * q * u }, { translateY: (Math.sin(angulo) * velocidade * q + 430 * q * q) * u },
        { rotate: `${q * giro}rad` },
      ],
    };
  });
  return (
    <Animated.View style={[caixa(x, y, lado), estilo]}>
      <Svg width={lado} height={lado} viewBox={DESENHO}><Path d={d} fill={(claro ? LUZ_DA_PATENTE : PEDRA_DA_PATENTE)[patente.codigo]} /></Svg>
    </Animated.View>
  );
}
