/**
 * Colunas de Termos e privacidade (28/11, tela larga), medidas na largura útil da `Tela`:
 * - `tres`: índice "Nesta página" | texto (até 760) | coluna "Versão e aceite", "Baixar PDF" e as notas do advogado
 *   (360 a 420). Com sobra, o texto cresce primeiro até 760, depois a coluna até 420; o resto fica à direita (o bloco, título
 *   incluído, fica colado à esquerda: exceção "texto corrido de leitura" da regra "sem faixa vazia", 07/12).
 * - `indice`: índice | texto; a versão, o PDF e as notas ficam no topo, como antes.
 * - `texto`: só o texto (celular, coluna estreita de Configurações e o aluno, que tem 720 de tela).
 */
export const LARGURA_DO_INDICE_DOS_TERMOS = 260;
export const VAO_DOS_TERMOS = 24;
/** ~80 caracteres por linha: a regra do texto corrido da tela larga. */
export const TEXTO_MAXIMO = 760;
/** Mínimo do texto ao lado da coluna: deixa a janela de 1920 (menu aberto, lista de Configurações) com folga nas três colunas. */
export const TEXTO_MINIMO_COM_LATERAL = 600;
/** Mínimo do texto ao lado só do índice (o limiar de antes). */
export const TEXTO_MINIMO_COM_INDICE = 640;
export const LATERAL_MINIMA = 360;
export const LATERAL_MAXIMA = 420;

const FIXO = LARGURA_DO_INDICE_DOS_TERMOS + 2 * VAO_DOS_TERMOS;
export const LIMITE_DA_LATERAL = FIXO + TEXTO_MINIMO_COM_LATERAL + LATERAL_MINIMA;
export const LIMITE_DO_INDICE = LARGURA_DO_INDICE_DOS_TERMOS + VAO_DOS_TERMOS + TEXTO_MINIMO_COM_INDICE;
export const CONJUNTO_MAXIMO = FIXO + TEXTO_MAXIMO + LATERAL_MAXIMA;

export type ColunasDosTermos =
  | { arranjo: 'tres'; texto: number; lateral: number; conjunto: number }
  | { arranjo: 'indice' }
  | { arranjo: 'texto' };

export function colunasDosTermos(largura: number): ColunasDosTermos {
  if (largura >= LIMITE_DA_LATERAL) {
    const resto = Math.min(largura, CONJUNTO_MAXIMO) - FIXO;
    const texto = Math.min(TEXTO_MAXIMO, resto - LATERAL_MINIMA);
    const lateral = Math.min(LATERAL_MAXIMA, resto - texto);
    return { arranjo: 'tres', texto, lateral, conjunto: FIXO + texto + lateral };
  }
  return largura >= LIMITE_DO_INDICE ? { arranjo: 'indice' } : { arranjo: 'texto' };
}
