import type { Cores } from '../tema/tokens';
import type { TipoDaNovidade } from './leitura';

type CorDaCategoria = { cor: string; fundo: string };

/**
 * O tipo é categoria, sempre com o nome escrito: Novidade azul, Melhoria roxa (violeta) e Correção verde. Azul e violeta são
 * da identificação do tema; o verde é o `sucesso` com o fundo `sucessoSuave` (a paleta de identificação não tem verde), então
 * os três mudam junto com o tema claro, escuro e areia.
 */
export function categoriaDoTipo(tipo: TipoDaNovidade, cores: Pick<Cores, 'sucesso' | 'sucessoSuave'>, identificacao: { AZUL: CorDaCategoria; VIOLETA: CorDaCategoria }): CorDaCategoria {
  if (tipo === 'novidade') return identificacao.AZUL;
  if (tipo === 'melhoria') return identificacao.VIOLETA;
  return { cor: cores.sucesso, fundo: cores.sucessoSuave };
}
