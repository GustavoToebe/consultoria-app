/**
 * Disposição das opções de uma pergunta do formulário público de inscrição (23/12): textos longos viram uma lista (um
 * quadro por opção, na largura toda); curtos, uma grade de colunas iguais.
 */

/**
 * Com alguma opção acima disto, a pergunta inteira vira lista. O pedido fala em "~28 letras", mas também quer "Influenciador(a) ou
 * atleta do time" (34) numa linha própria da grade: 34 atende os dois, e as listas longas do formulário começam em 38.
 */
export const LETRAS_PARA_LISTA = 34;
/** Largura da caixa das opções a partir da qual a grade tem 3 colunas (abaixo, 2: qualquer celular em pé). */
export const LARGURA_PARA_TRES_COLUNAS = 480;
export const VAO_DAS_OPCOES = 8;
/** O que não é texto dentro da opção: contorno, recuo dos lados, o ✓ (ou a caixinha) e o vão dele. */
const FORA_DO_TEXTO = 44;
/** Largura média de uma letra da Geist semi em 14 px. */
const LARGURA_DA_LETRA = 6.9;

export type DisposicaoDasOpcoes =
  | { forma: 'lista' }
  /** `inteiras[i]`: a opção `i` não cabe numa coluna e ocupa a linha toda. */
  | { forma: 'grade'; larguraDaColuna: number; inteiras: boolean[] };

/**
 * Lista ou grade, pela largura medida da caixa. `fatorTexto` é o tamanho de texto da pessoa: com letra maior, menos opções cabem na
 * coluna. Duas opções (Sim e Não) ficam em duas colunas também na tela larga, sem buraco à direita.
 * shortcut: a largura do texto é estimada pela quantidade de letras; se passar, o texto quebra a linha dentro do quadro (nunca corta).
 */
export function disposicaoDasOpcoes(rotulos: readonly string[], largura: number, fatorTexto = 1): DisposicaoDasOpcoes {
  if (rotulos.some((r) => r.trim().length > LETRAS_PARA_LISTA)) return { forma: 'lista' };
  const colunas = largura >= LARGURA_PARA_TRES_COLUNAS && rotulos.length > 2 ? 3 : 2;
  const larguraDaColuna = Math.max(0, Math.floor((largura - VAO_DAS_OPCOES * (colunas - 1)) / colunas));
  const cabe = (r: string) => r.trim().length * LARGURA_DA_LETRA * fatorTexto <= larguraDaColuna - FORA_DO_TEXTO;
  return { forma: 'grade', larguraDaColuna, inteiras: rotulos.map((r) => !cabe(r)) };
}

/** Título de uma pergunta do formulário público: a opcional diz "(opcional)" (sem repetir, se quem escreveu já disse). */
export function rotuloOpcionalDaPergunta(rotulo: string): string {
  return /\(opcional\)/i.test(rotulo) ? rotulo : `${rotulo} (opcional)`;
}
