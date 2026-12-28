import { espaco } from '../tema/tokens';

/**
 * Colunas de Configurações › Padrões do acompanhamento (pedido do Gustavo, 28/11; tetos tirados em 30/11; correção de 30/11),
 * pela área do conteúdo (`useAreaDaTela().largura`: a largura útil da `Tela`, ao lado do menu e da coluna de Configurações,
 * não a janela; em "Largura do conteúdo" Limitada a própria `Tela` para em 1800, e esta área já vem medida dentro disso):
 * - `tres` (área ≥ 1308; era 1520 até 07/12, quando o Gustavo pediu a prévia ao lado sempre que couber): Atualização e Peso
 *   (460) | Ciclo menstrual (o resto) | "Como a aluna vê" (440, a largura de um celular mais o recuo do cartão: os quatro chips
 *   das fases cabem numa linha; com 360 o "Lútea" descia sozinho). Sem teto: as colunas enchem a área, sem margem dos lados;
 *   o ciclo estreito põe uma fase por linha e o largo, as quatro numa linha só (`fasesPorLinha`), em vez de esticar cada caixa
 *   a mais de 900 px. 1920 de janela ao lado do menu e da lista de Configurações mede ~1348: ciclo de 400.
 * - `duas` (900 a 1307): a mesma esquerda e o ciclo no resto, com a prévia embaixo das fases.
 * - `duas` estreitas (680 a 899; 1280 de janela mede 708): colunas iguais (342 em 708) e a prévia num cartão no fim da
 *   esquerda, senão a direita, já com uma fase por linha, fica muito mais alta que a outra (`previaNaEsquerda`).
 * - `uma` (abaixo de 680, e sempre sem o ciclo): tudo empilhado; só aqui o ciclo recolhe.
 */

export const VAO_DAS_COLUNAS = espaco(3);
export const LARGURA_DA_ESQUERDA = 460;
/** Coluna da prévia nas três: 400 de "celular" mais 20 de recuo do cartão de cada lado. */
export const LARGURA_DA_PREVIA = 440;
/** Menor ciclo das três colunas: uma fase por linha numa caixa de 320 (a de um celular pequeno) mais 2 × 20 de recuo. */
export const CICLO_MINIMO = 360;
/** A partir desta área, duas colunas; abaixo, uma (e o ciclo recolhível). Folga sob os 708 de 1280 para a barra de rolagem. */
export const AREA_DAS_DUAS_COLUNAS = 680;
/** A partir desta área, a esquerda das duas colunas tem os 460; abaixo, as duas são iguais. */
export const AREA_DA_ESQUERDA_CHEIA = 900;
/** A partir desta área, três colunas: 460 + 360 + 440 + 2 × 24 = 1308. */
export const AREA_DAS_TRES_COLUNAS = LARGURA_DA_ESQUERDA + CICLO_MINIMO + LARGURA_DA_PREVIA + 2 * VAO_DAS_COLUNAS;

export type ColunasDoAcompanhamento =
  | { tipo: 'uma' }
  | { tipo: 'duas'; esquerda: number }
  | { tipo: 'tres'; esquerda: number; ciclo: number; previa: number };

export function colunasDoAcompanhamento(largura: number, comCiclo: boolean): ColunasDoAcompanhamento {
  if (!comCiclo || !(largura >= AREA_DAS_DUAS_COLUNAS)) return { tipo: 'uma' };
  if (largura < AREA_DAS_TRES_COLUNAS) {
    return { tipo: 'duas', esquerda: largura >= AREA_DA_ESQUERDA_CHEIA ? LARGURA_DA_ESQUERDA : Math.floor((largura - VAO_DAS_COLUNAS) / 2) };
  }
  const ciclo = largura - LARGURA_DA_ESQUERDA - LARGURA_DA_PREVIA - 2 * VAO_DAS_COLUNAS;
  return { tipo: 'tres', esquerda: LARGURA_DA_ESQUERDA, ciclo, previa: LARGURA_DA_PREVIA };
}

/** Nas duas colunas estreitas a prévia vai para o fim da esquerda (a direita fica só com as quatro caixas). */
export function previaNaEsquerda(colunas: ColunasDoAcompanhamento): boolean {
  return colunas.tipo === 'duas' && colunas.esquerda < LARGURA_DA_ESQUERDA;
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

/** O que o cartão do ciclo tira da coluna antes da grade das fases: 20 de recuo e até 2 de contorno de cada lado. */
export const RECUO_DO_CARTAO_DO_CICLO = 2 * espaco(2.5) + 2 * 2;

/**
 * Nas três colunas com o ciclo estreito (uma fase por linha: 1920 de janela dentro de Configurações), o cartão do ciclo é
 * alto (as quatro caixas empilhadas) e a prévia de uma fase só deixava a coluna "Como a aluna vê" vazia do meio para baixo
 * (regra "sem faixa vazia" por dentro, 08/12). Ali a prévia mostra as quatro fases, uma embaixo da outra, cada uma ao lado da
 * caixa em que é escrita; com o ciclo largo (2 × 2 ou as quatro numa linha) o cartão é baixo e a prévia volta a ser uma
 * fase por vez, escolhida nos chips.
 */
export function previaDeTodasAsFases(colunas: ColunasDoAcompanhamento): boolean {
  return colunas.tipo === 'tres' && fasesPorLinha(colunas.ciclo - RECUO_DO_CARTAO_DO_CICLO) === 1;
}

/** Prévia da fase com os chips ao lado da "tela" (e não em cima dela) a partir desta largura: 400 da tela + chips de ~360. */
export const PREVIA_DEITADA = 784;
