import { espaco } from '../tema/tokens';

/**
 * Colunas de Configurações › Padrões do acompanhamento (pedido do Gustavo, 28/11; tetos tirados em 30/11), pela área do
 * conteúdo (`useAreaDaTela().largura`: a largura útil da `Tela`, ao lado do menu e da coluna de Configurações, não a janela;
 * em "Largura do conteúdo" Limitada a própria `Tela` para em 1800, e esta área já vem medida dentro disso):
 * - `tres` (área ≥ 1440): Atualização e Peso (460) | Ciclo menstrual (o resto, a grade 2×2) | "Como a aluna vê" (um quarto
 *   do resto, de 360 a 440). Sem teto: as colunas enchem a área, sem margem dos lados.
 * - `duas` (900 a 1439): a mesma esquerda e o ciclo no resto, com a prévia embaixo das fases.
 * - `uma` (abaixo de 900, e sempre sem o ciclo): tudo empilhado; só aqui o ciclo recolhe.
 */

export const VAO_DAS_COLUNAS = espaco(3);
export const LARGURA_DA_ESQUERDA = 460;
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

export function colunasDoAcompanhamento(largura: number, comCiclo: boolean): ColunasDoAcompanhamento {
  if (!comCiclo || !(largura >= AREA_DAS_DUAS_COLUNAS)) return { tipo: 'uma' };
  if (largura < AREA_DAS_TRES_COLUNAS) return { tipo: 'duas', esquerda: LARGURA_DA_ESQUERDA };
  const resto = largura - LARGURA_DA_ESQUERDA - 2 * VAO_DAS_COLUNAS;
  const previa = Math.min(PREVIA_MAXIMA, Math.max(PREVIA_MINIMA, Math.round(resto / 4)));
  return { tipo: 'tres', esquerda: LARGURA_DA_ESQUERDA, ciclo: resto - previa, previa };
}
