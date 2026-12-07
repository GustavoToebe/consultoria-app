/**
 * Colunas de Termos e privacidade (28/11, tela larga; regra "sem faixa vazia" de 07/12), medidas na largura útil da `Tela`:
 * - `tres`: índice "Nesta página" | texto | coluna "Versão e aceite", "Baixar PDF" e as notas do advogado. O que resta
 *   depois do índice e dos vãos se divide por proporção, 2,2 para o texto e 1 para a lateral (que não fica abaixo de 360);
 *   o bloco, título incluído, é a largura toda, sem teto nem margem.
 * - `indice`: índice | texto; a versão, o PDF e as notas ficam no topo, como antes.
 * - `texto`: só o texto (celular, coluna estreita de Configurações e o aluno, que tem 720 de tela).
 */
export const LARGURA_DO_INDICE_DOS_TERMOS = 260;
export const VAO_DOS_TERMOS = 24;
/** Mínimo do texto ao lado da coluna: deixa a janela de 1920 (menu aberto, lista de Configurações) com folga nas três colunas. */
export const TEXTO_MINIMO_COM_LATERAL = 600;
/** Mínimo do texto ao lado só do índice (o limiar de antes). */
export const TEXTO_MINIMO_COM_INDICE = 640;
export const LATERAL_MINIMA = 360;
/** Texto e lateral: 2,2 para 1 do que resta. */
export const PROPORCAO_DO_TEXTO = 2.2;

const FIXO = LARGURA_DO_INDICE_DOS_TERMOS + 2 * VAO_DOS_TERMOS;
export const LIMITE_DA_LATERAL = FIXO + TEXTO_MINIMO_COM_LATERAL + LATERAL_MINIMA;
export const LIMITE_DO_INDICE = LARGURA_DO_INDICE_DOS_TERMOS + VAO_DOS_TERMOS + TEXTO_MINIMO_COM_INDICE;

export type ColunasDosTermos =
  | { arranjo: 'tres'; texto: number; lateral: number; conjunto: number }
  | { arranjo: 'indice' }
  | { arranjo: 'texto' };

export function colunasDosTermos(largura: number): ColunasDosTermos {
  if (largura >= LIMITE_DA_LATERAL) {
    const resto = Math.floor(largura) - FIXO;
    const lateral = Math.max(LATERAL_MINIMA, Math.floor(resto / (PROPORCAO_DO_TEXTO + 1)));
    return { arranjo: 'tres', texto: resto - lateral, lateral, conjunto: FIXO + resto };
  }
  return largura >= LIMITE_DO_INDICE ? { arranjo: 'indice' } : { arranjo: 'texto' };
}
