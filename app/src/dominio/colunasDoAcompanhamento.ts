import { espaco } from '../tema/tokens';

/**
 * Colunas de Configurações › Padrões do acompanhamento (pedido do Gustavo, 28/11; tetos tirados em 30/11; correção de 30/11),
 * pela área do conteúdo (`useAreaDaTela().largura`: a largura útil da `Tela`, ao lado do menu e da coluna de Configurações,
 * não a janela; em "Largura do conteúdo" Limitada a própria `Tela` para em 1800, e esta área já vem medida dentro disso):
 * - `tres` (área ≥ 1520): Atualização e Peso (460) | Ciclo menstrual (o resto) | "Como a aluna vê" (440, a largura de um
 *   celular mais o recuo do cartão: os quatro chips das fases cabem numa linha; com 360 o "Lútea" descia sozinho). Sem teto:
 *   as colunas enchem a área, sem margem dos lados; o ciclo que fica largo põe as quatro fases numa linha só
 *   (`fasesPorLinha`), em vez de esticar cada caixa a mais de 900 px.
 * - `duas` (900 a 1519): a mesma esquerda e o ciclo no resto, com a prévia embaixo das fases.
 * - `uma` (abaixo de 900, e sempre sem o ciclo): tudo empilhado; só aqui o ciclo recolhe.
 */

export const VAO_DAS_COLUNAS = espaco(3);
export const LARGURA_DA_ESQUERDA = 460;
/** Coluna da prévia nas três: 400 de "celular" mais 20 de recuo do cartão de cada lado. */
export const LARGURA_DA_PREVIA = 440;
/** Menor ciclo das três colunas: a grade 2×2 das fases ainda cabe (520 de grade mais 2 × 20 de recuo, com folga). */
export const CICLO_MINIMO = 572;
/** A partir desta área, duas colunas; abaixo, uma (e o ciclo recolhível). */
export const AREA_DAS_DUAS_COLUNAS = 900;
/** A partir desta área, três colunas: 460 + 572 + 440 + 2 × 24. */
export const AREA_DAS_TRES_COLUNAS = LARGURA_DA_ESQUERDA + CICLO_MINIMO + LARGURA_DA_PREVIA + 2 * VAO_DAS_COLUNAS;

export type ColunasDoAcompanhamento =
  | { tipo: 'uma' }
  | { tipo: 'duas'; esquerda: number }
  | { tipo: 'tres'; esquerda: number; ciclo: number; previa: number };

export function colunasDoAcompanhamento(largura: number, comCiclo: boolean): ColunasDoAcompanhamento {
  if (!comCiclo || !(largura >= AREA_DAS_DUAS_COLUNAS)) return { tipo: 'uma' };
  if (largura < AREA_DAS_TRES_COLUNAS) return { tipo: 'duas', esquerda: LARGURA_DA_ESQUERDA };
  const ciclo = largura - LARGURA_DA_ESQUERDA - LARGURA_DA_PREVIA - 2 * VAO_DAS_COLUNAS;
  return { tipo: 'tres', esquerda: LARGURA_DA_ESQUERDA, ciclo, previa: LARGURA_DA_PREVIA };
}

/** Grade das fases lado a lado (2 por linha) a partir desta largura de grade; abaixo, uma por linha. */
export const GRADE_DE_DUAS_FASES = 520;
/** As quatro fases numa linha a partir desta largura de grade (cada caixa com ~250 ou mais). */
export const GRADE_DE_QUATRO_FASES = 1060;

/** Quantas fases por linha na grade do ciclo, pela largura medida da própria grade. */
export function fasesPorLinha(largura: number): 1 | 2 | 4 {
  if (largura >= GRADE_DE_QUATRO_FASES) return 4;
  return largura >= GRADE_DE_DUAS_FASES ? 2 : 1;
}

/** Prévia da fase com os chips ao lado da "tela" (e não em cima dela) a partir desta largura: 400 da tela + chips de ~360. */
export const PREVIA_DEITADA = 784;
