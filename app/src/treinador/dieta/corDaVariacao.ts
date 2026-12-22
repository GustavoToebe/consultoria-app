import { corDaRefeicao } from '../../dominio/corDaSerie';
import { useTema } from '../../tema/TemaProvider';
import type { CorDeIdentificacao } from '../../tema/tokens';

/**
 * A cor de cada variação pela posição (22/12): a mesma no número da aba, nos dias e no resumo da semana. São as cinco cores de
 * identificação em ciclo (a 6ª repete a 1ª; o número e o nome estão sempre escritos, então a cor nunca fala sozinha).
 */
export function useCorDaVariacao(): (indice: number) => CorDeIdentificacao | undefined {
  const { identificacao } = useTema();
  return (indice) => identificacao?.[corDaRefeicao(indice)];
}
