import { View } from 'react-native';
import Svg, { Circle, Polygon, Text as TextoSvg } from 'react-native-svg';

import type { PatenteDoAluno } from '../api/gamificacaoTipos';
import { nomeDaPatente, romano } from '../dominio/gamificacao';
import { COR_DA_PATENTE, fontes } from '../tema/tokens';

/**
 * Forma de cada posto, para não depender da cor: lados e, do Ouro em diante, pontas rasas, sempre em número crescente.
 * `[pontas, raio de dentro]`; sem raio de dentro é um polígono.
 */
const FORMAS: Record<string, [number, number?]> = {
  FERRO: [4], BRONZE: [5], PRATA: [6], OURO: [6, 40], PLATINA: [7, 40], DIAMANTE: [8, 39], MESTRE: [10, 40], LENDA: [14, 40],
};

export function pontosDaForma(pontas: number, raioDeDentro?: number): string {
  const total = raioDeDentro ? pontas * 2 : pontas;
  return Array.from({ length: total }, (_, i) => {
    const raio = raioDeDentro && i % 2 ? raioDeDentro : 48;
    const angulo = (i / total) * 2 * Math.PI - Math.PI / 2;
    return `${(50 + raio * Math.cos(angulo)).toFixed(1)},${(50 + raio * Math.sin(angulo)).toFixed(1)}`;
  }).join(' ');
}

/**
 * O desenho da patente, com a divisão em romano no meio. Sem `rotulo` é decorativo (o nome está escrito ao lado); com
 * `rotulado`, leva o nome para o leitor de tela.
 */
export function Patente({ patente, tamanho = 64, rotulado = false }: { patente: PatenteDoAluno; tamanho?: number; rotulado?: boolean }) {
  const [pontas, dentro] = FORMAS[patente.codigo] ?? FORMAS.FERRO;
  return (
    <View
      aria-hidden={!rotulado}
      accessible={rotulado}
      accessibilityRole={rotulado ? 'image' : undefined}
      accessibilityLabel={rotulado ? `Patente ${nomeDaPatente(patente)}` : undefined}
      style={{ width: tamanho, height: tamanho }}
    >
      <Svg width={tamanho} height={tamanho} viewBox="0 0 100 100">
        <Polygon points={pontosDaForma(pontas, dentro)} fill={COR_DA_PATENTE[patente.codigo] ?? COR_DA_PATENTE.FERRO} />
        {patente.divisao
          ? <TextoSvg x={50} y={61} textAnchor="middle" fontSize={32} fontFamily={fontes.semi} fill="#FFFFFF">{romano(patente.divisao)}</TextoSvg>
          : <Circle cx={50} cy={50} r={14} fill="#FFFFFF" />}
      </Svg>
    </View>
  );
}
