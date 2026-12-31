import * as Font from 'expo-font';

import type { ArteDoElo } from '../../../ui/artesDoElo';
import { ARTES, FONTES, lerLetras, type EstiloCarregado, type Imagem, type PedidoDoEstilo } from './artes';

/** Celular: as imagens vão dentro do app; só as fontes precisam ser registradas. Rejeita se algo faltar (a tela oferece tentar de novo). */
export async function carregarEstilo({ artes, familias, letras }: PedidoDoEstilo): Promise<EstiloCarregado> {
  const [alfabeto] = await Promise.all([letras ? lerLetras() : null, Font.loadAsync(Object.fromEntries(familias.map((f) => [f, FONTES[f]])))]);
  return { imagens: Object.fromEntries(artes.map((a) => [a, ARTES[a]])), letras: alfabeto };
}

/** A arte do elo para um `SvgImagem`: aqui, o próprio módulo. */
export const carregarArteDoElo = async ({ modulo }: ArteDoElo): Promise<Imagem> => modulo;
