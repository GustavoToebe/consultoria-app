import { ALVO_TOQUE, espaco } from '../tema/tokens';

/**
 * As medidas da grade dos substitutos do item da dieta (`treinador/dieta/ListaDeSubstitutos`, 19/12): quantas colunas (1 ou
 * 2), o arranjo de cada cartão e a altura comum, pela largura medida do próprio bloco. Sem `react-native`: o e2e importa daqui.
 *
 * Três arranjos do cartão, do mais largo ao mais estreito, escolhidos para nunca sobrar mais de ~120 px vazios entre duas
 * peças do cartão (o conteúdo é quase fixo: nome com o selo e os chips P, C e G ~200 px, quantidade 96, kcal ~110, ✕ 44):
 * - `umaLinha`: alça, bloco do nome, quantidade, kcal e ✕ numa linha; o que sobra vai em parte ao nome e em dobro à kcal
 *   (onde a kcal e a diferença ficam lado a lado).
 * - `valoresAoLado`: alça, bloco do nome, a coluna dos valores (quantidade e, embaixo, a kcal com a diferença) e ✕.
 * - `duasLinhas`: alça, bloco do nome e ✕ em cima; quantidade e kcal embaixo (celular e coluna estreita).
 */

/** Largura da alça ⋮⋮ do cartão (a mesma `LARGURA_DA_ALCA` das listas arrastáveis). */
export const ALCA = 24;
/** A quantidade: cabe "1.000" e o "g" dentro. */
export const QUANTIDADE = 96;
/** A kcal na linha só (mínimo; cresce) e a coluna dos valores do `valoresAoLado` (cabe "≈ mesmas calorias"). */
export const KCAL = 120;
export const VALORES = 112;
/** O vão entre as peças dentro do cartão. */
export const VAO = espaco(1);
/** O vão da grade, entre os cartões. */
export const VAO_DA_GRADE = espaco(1.5);
/** Respiro de dentro do cartão (dos lados e em cima e embaixo). */
export const RESPIRO = espaco(0.75);
/** Borda (1) e respiro dos dois lados do cartão. */
export const CROMO = 2 * (1 + RESPIRO);
/** O bloco do nome: o nome com o selo e os chips P, C e G (~205 px numa linha; mais estreito, eles descem inteiros). */
export const NOME_MINIMO = 200;

/** Cartão mais estreito com os chips numa linha (`duasLinhas`): duas colunas quando a célula cabe este. */
export const CARTAO_MINIMO = CROMO + ALCA + VAO + NOME_MINIMO + VAO + ALVO_TOQUE;
/** A partir desta célula, a coluna dos valores ao lado do nome (`valoresAoLado`). */
export const LARGURA_VALORES_AO_LADO = CROMO + ALCA + VAO + NOME_MINIMO + VAO + VALORES + VAO + ALVO_TOQUE;
/** A partir desta célula, uma linha só (`umaLinha`). */
export const LARGURA_UMA_LINHA = CROMO + ALCA + VAO + NOME_MINIMO + VAO + QUANTIDADE + VAO + KCAL + VAO + ALVO_TOQUE;
/**
 * A coluna "Substitutos" ao lado de "Quanto" no editor do alimento (`LinhaDoAlimento`) a partir desta largura: a de antes da
 * grade (18/12). Com ela a célula de duas colunas não passa de ~770 px, onde o cartão de uma linha ainda não abre vão.
 */
export const LARGURA_AO_LADO = 588;

/**
 * Altura mínima do bloco do nome, a mesma em todos os cartões: o pior caso medido (nome de 1 linha com o selo, o aviso e os
 * chips descidos em 2 linhas: 22 + 4 + 16 + 4 + 40). Com menos, os cartões da grade ficavam de alturas diferentes.
 */
export const ALTURA_DO_NOME = 88;
/** A coluna dos valores: o campo (44), o vão e a kcal com a diferença em até 2 linhas (57, medido). */
const COLUNA_DOS_VALORES = ALVO_TOQUE + espaco(0.5) + 57;
const LINHA_DE_BAIXO = 48;

export type ArranjoDoCartao = 'umaLinha' | 'valoresAoLado' | 'duasLinhas';

export interface ArranjoDosSubstitutos {
  colunas: 1 | 2;
  /** Largura de cada célula, como a `ui/Grade` a calcula (com o `- 1` dela). */
  celula: number;
  cartao: ArranjoDoCartao;
  /** Altura mínima comum dos cartões e do "Adicionar" (mesma altura em todas as células). */
  altura: number;
}

const celulaCom = (largura: number, colunas: 1 | 2) => (colunas === 1 ? largura : (largura - 1 - VAO_DA_GRADE) / 2);

/** O arranjo pela largura do bloco: 2 colunas quando a célula cabe o `CARTAO_MINIMO`; a célula decide o cartão. */
export function arranjoDosSubstitutos(largura: number): ArranjoDosSubstitutos {
  const colunas = celulaCom(largura, 2) >= CARTAO_MINIMO ? 2 : 1;
  const celula = celulaCom(largura, colunas);
  const cartao: ArranjoDoCartao = celula >= LARGURA_UMA_LINHA ? 'umaLinha' : celula >= LARGURA_VALORES_AO_LADO ? 'valoresAoLado' : 'duasLinhas';
  const miolo = cartao === 'umaLinha' ? ALTURA_DO_NOME
    : cartao === 'valoresAoLado' ? Math.max(ALTURA_DO_NOME, COLUNA_DOS_VALORES)
      : ALTURA_DO_NOME + espaco(0.5) + LINHA_DE_BAIXO;
  return { colunas, celula, cartao, altura: miolo + CROMO };
}
