import { espaco, LARGURA_FORMULARIO } from '../tema/tokens';

/**
 * Colunas de Configurações › Padrões do acompanhamento (pedido do Gustavo, 28/11; limites revistos no mesmo dia, só para
 * esta tela, sem mexer nas faixas globais), pela área do conteúdo (`useAreaDaTela().largura`: a largura útil da `Tela`, ao
 * lado do menu e da coluna de Configurações, não a janela):
 * - `tres` (área ≥ 1440): Atualização e Peso (460) | Ciclo menstrual (flexível, a grade 2×2) | "Como a aluna vê" (360 a
 *   440, fixa ao rolar). O ciclo cresce primeiro, até `CICLO_MAXIMO`; depois a prévia, até 440. O que ainda sobrar vira
 *   margem igual dos dois lados (`larguraDoBloco`, bloco centralizado com o cabeçalho junto).
 * - `duas` (900 a 1439): a mesma esquerda e o ciclo no resto, com a prévia embaixo das fases.
 * - `uma` (abaixo de 900, e sempre sem o ciclo): tudo empilhado; só aqui o ciclo recolhe.
 */

export const VAO_DAS_COLUNAS = espaco(3);
export const LARGURA_DA_ESQUERDA = 460;
/** O ciclo não passa disto: dois campos de ~640 lado a lado (cerca de 80 caracteres por linha) com o recuo do cartão. */
export const CICLO_MAXIMO = 1320;
export const PREVIA_MINIMA = 360;
export const PREVIA_MAXIMA = 440;
/** A partir desta área, duas colunas; abaixo, uma (e o ciclo recolhível). */
export const AREA_DAS_DUAS_COLUNAS = 900;
/** A partir desta área, três colunas (o ciclo nasce com 1440 − 460 − 360 − 2 × 24 = 572). */
export const AREA_DAS_TRES_COLUNAS = 1440;

export type ColunasDoAcompanhamento =
  | { tipo: 'uma' }
  | { tipo: 'duas'; esquerda: number }
  | { tipo: 'tres'; esquerda: number; ciclo: number; previa: number };

/** Teto do bloco (cabeçalho, colunas e o rodapé de salvar): sem o ciclo, o formulário curto de sempre. */
export function larguraDoBloco(comCiclo: boolean): number {
  return comCiclo ? LARGURA_DA_ESQUERDA + CICLO_MAXIMO + PREVIA_MAXIMA + 2 * VAO_DAS_COLUNAS : LARGURA_FORMULARIO;
}

export function colunasDoAcompanhamento(largura: number, comCiclo: boolean): ColunasDoAcompanhamento {
  if (!comCiclo || !(largura >= AREA_DAS_DUAS_COLUNAS)) return { tipo: 'uma' };
  if (largura < AREA_DAS_TRES_COLUNAS) return { tipo: 'duas', esquerda: LARGURA_DA_ESQUERDA };
  const resto = Math.min(largura, larguraDoBloco(true)) - LARGURA_DA_ESQUERDA - 2 * VAO_DAS_COLUNAS;
  const ciclo = Math.min(CICLO_MAXIMO, resto - PREVIA_MINIMA);
  return { tipo: 'tres', esquerda: LARGURA_DA_ESQUERDA, ciclo, previa: resto - ciclo };
}
