import { espaco } from '../tema/tokens';

/**
 * Colunas da aba Lembretes (11/12, pedido do Gustavo; vale na tela Financeiro e em Configurações), pela largura da área da
 * `Tela` (já medida quando os dados chegam: nada salta de uma coluna para várias), nunca pela janela; dentro de um cartão,
 * menos `FOLGA_DO_CARTAO`. A tela é uma pilha de linhas na largura da área:
 * 1. "Lembretes por e-mail": os três momentos (antes, no dia, depois), cada um com o interruptor, os dias e a prévia do
 *    e-mail daquele momento, em 3 colunas iguais quando cada uma tem ao menos `LARGURA_MINIMA_DO_MOMENTO`; abaixo disso, um
 *    embaixo do outro;
 * 2. "Atraso": os dois cartões (aviso e pausa) lado a lado, com a mesma altura, ou empilhados;
 * 3. "Quem recebe e por onde": os itens em 4 colunas, 2 ou 1.
 */
export const VAO_DAS_COLUNAS = espaco(3);
/** O recuo do cartão dos dois lados (20) e a borda reforçada (2): o que a área perde até o corpo do cartão. */
export const FOLGA_DO_CARTAO = 44;
/**
 * ~200 por momento (11/12): em Configurações a 1280 (corpo do cartão ~650) os três ainda cabem lado a lado, com o e-mail legível
 * (o assunto quebra em 3 linhas); abaixo disso (celular, tablet em pé), um embaixo do outro.
 */
export const LARGURA_MINIMA_DO_MOMENTO = 196;
export const LARGURA_MINIMA_DO_CARTAO_DE_ATRASO = 300;
export const LARGURA_MINIMA_DE_QUEM_RECEBE = 240;

const cabem = (largura: number, colunas: number, minima: number) => largura >= colunas * minima + (colunas - 1) * VAO_DAS_COLUNAS;

export const colunasDosMomentos = (largura: number): number => (cabem(largura, 3, LARGURA_MINIMA_DO_MOMENTO) ? 3 : 1);

export const colunasDoAtraso = (largura: number): number => (cabem(largura, 2, LARGURA_MINIMA_DO_CARTAO_DE_ATRASO) ? 2 : 1);

export function colunasDeQuemRecebe(largura: number): number {
  if (cabem(largura, 4, LARGURA_MINIMA_DE_QUEM_RECEBE)) return 4;
  return cabem(largura, 2, LARGURA_MINIMA_DE_QUEM_RECEBE) ? 2 : 1;
}
