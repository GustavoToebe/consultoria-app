import { useContext } from 'react';
import { useWindowDimensions } from 'react-native';

import { espaco } from '../tema/tokens';
import { FolgaDoBalao } from './Flutuante';
import { FOLGA_DO_BOTAO } from './folgaDoBotao';

/**
 * Altura máxima da coluna que gruda a 16 px do alto (`top: espaco(2)`) ao lado de uma lista: acaba acima do recuo do fim da
 * página (o do "↑" ou o do balão do assistente, `RolagemComTopo`). Mais alta que isso, o fim da rolagem a empurra para cima
 * e corta o topo dela.
 */
export function useAlturaDaColunaGrudada(): number {
  const { height } = useWindowDimensions();
  return height - espaco(2) - (useContext(FolgaDoBalao) || FOLGA_DO_BOTAO);
}
