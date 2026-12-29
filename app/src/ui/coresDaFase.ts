import type { FaseDoIntervalado } from '../dominio/cardio';
import { superficiePintada, type SuperficiePintada } from './superficiePintada';
import type { Cores, VarianteDoTema } from '../tema/tokens';

export interface CoresDaFase {
  /** Nulo na fase neutra (aquecimento, desaquecimento) e com o timer pausado. */
  pintada: SuperficiePintada | null;
  contorno: string;
  /** Barra do que falta da fase e o número nos 3 últimos segundos. */
  destaque: string;
}

/**
 * A cor da fase, na tela cheia do intervalado e no desenho do treino (`ui/DesenhoDoTreino`): diz o ESFORÇO (tiro forte, recuperação leve), não situação. É a exceção da 4.5 de
 * `docs/design-e-front.md`: o vermelho aqui não é erro nem atraso, vale só nesses dois lugares e o texto sempre diz a fase. Os
 * pares são medidos em todas as paletas em `ui/contrasteDasPecas.test.ts`.
 */
export function coresDaFase(fase: FaseDoIntervalado | null, cores: Cores, variante: VarianteDoTema): CoresDaFase {
  const cor = fase === 'ESTIMULO' ? cores.perigo : fase === 'RECUPERACAO' ? cores.informacao : null;
  if (!cor) return { pintada: null, contorno: cores.bordaCampo, destaque: cores.texto };
  const pintada = superficiePintada(cor, cores.superficie, variante, cores);
  return { pintada, contorno: cor, destaque: pintada.texto };
}
