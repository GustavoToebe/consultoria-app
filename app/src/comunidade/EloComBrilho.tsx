import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import type { EstiloDoElo, Rank } from '../api/gamificacaoTipos';
import { useTema } from '../tema/TemaProvider';
import { PatenteComEnfeites, tonsDaPatente } from '../ui/EnfeitesDaPatente';
import { useIdDaTinta } from '../ui/Patente';

/** O elo grande do topo do perfil: os enfeites dele sobre um brilho parado na cor da pedra. Decorativo: o nome está escrito ao lado. */
export function EloComBrilho({ elo, estilo, tamanho }: { elo: Rank; estilo?: EstiloDoElo; tamanho: number }) {
  const { modo } = useTema();
  const id = useIdDaTinta();
  const { luz } = tonsDaPatente(elo.codigo, modo);
  return (
    <View testID="elo-em-destaque" aria-hidden style={{ width: tamanho, height: tamanho }}>
      <Svg width={tamanho} height={tamanho} viewBox="-100 -100 200 200" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={100} fx={0} fy={0}>
            <Stop offset={0} stopColor={luz} stopOpacity={0.45} />
            <Stop offset={1} stopColor={luz} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle r={100} fill={`url(#${id})`} />
      </Svg>
      <PatenteComEnfeites patente={elo} estilo={estilo} tamanho={tamanho} />
    </View>
  );
}
