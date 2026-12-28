import { useSecaoVisivel } from '../ui/IndiceDosTermos';

/** Id no DOM (`nativeID`) do tópico do artigo: o "Nesta página" lê a posição dele. */
export const idDoTopicoNaPagina = (topico: string) => `ajuda-topico-${topico}`;

/**
 * Web: tópico ativo do "Nesta página", pela mesma leitura do índice dos termos (`useSecaoVisivel`, regra pura
 * `dominio/termos.secaoAtiva`): no topo da rolagem, o primeiro; depois, o último cujo título passou de 30% da altura da
 * janela (a linha desce até a base no fim da página, para o tópico curto do fim também acender). `marcar` (o clique) vale até a próxima rolagem à mão. `ativo` falso desliga a leitura.
 */
export function useTopicoVisivel(topicos: readonly string[], ativo: boolean) {
  return useSecaoVisivel(ativo ? topicos.map(idDoTopicoNaPagina) : []);
}
