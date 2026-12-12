/**
 * Arranjo de Termos e privacidade (pedido de 11/12: um documento por vez, numa coluna de leitura, nunca em várias colunas),
 * medido na largura útil da `Tela`. O conjunto fica centralizado e para em 1400:
 * - `notas`: índice "Nesta página" (260) | texto (680 a 720, ~70 caracteres) | notas do advogado (300 a 356). Só para a
 *   equipe e só com notas.
 * - `indice`: índice | texto (640 a 720). As notas da equipe, se houver, ficam acima das abas.
 * - `texto`: só o texto (até 720); o índice vira o "Ir para seção" recolhível no topo do documento.
 */
export const LARGURA_DO_INDICE_DOS_TERMOS = 260;
export const VAO_DOS_TERMOS = 32;
/** A coluna de leitura (corpo de 16 px: ~70 a 80 caracteres por linha). */
export const TEXTO_MAXIMO = 720;
export const TEXTO_MINIMO_COM_NOTAS = 680;
/** Ao lado só do índice o texto pode ser um pouco mais curto antes de o índice ir para o topo. */
export const TEXTO_MINIMO_COM_INDICE = 640;
export const NOTAS_MINIMA = 300;
export const CONJUNTO_MAXIMO = 1400;
const NOTAS_MAXIMA = CONJUNTO_MAXIMO - LARGURA_DO_INDICE_DOS_TERMOS - TEXTO_MAXIMO - 2 * VAO_DOS_TERMOS;

export type ColunasDosTermos =
  | { arranjo: 'notas'; texto: number; notas: number; conjunto: number }
  | { arranjo: 'indice' | 'texto'; texto: number; conjunto: number };

/** `indice`: o documento tem seções; `notas`: a equipe tem notas para o advogado. */
export function colunasDosTermos(largura: number, { indice, notas }: { indice: boolean; notas: boolean }): ColunasDosTermos {
  const util = Math.max(0, Math.floor(largura));
  const aoLadoDoIndice = util - LARGURA_DO_INDICE_DOS_TERMOS - VAO_DOS_TERMOS;
  if (indice && notas && aoLadoDoIndice - VAO_DOS_TERMOS - NOTAS_MINIMA >= TEXTO_MINIMO_COM_NOTAS) {
    // O texto cresce primeiro até 720; o que sobra vai para as notas, até o conjunto chegar a 1400.
    const texto = Math.min(TEXTO_MAXIMO, aoLadoDoIndice - VAO_DOS_TERMOS - NOTAS_MINIMA);
    const larguraDasNotas = Math.min(NOTAS_MAXIMA, aoLadoDoIndice - VAO_DOS_TERMOS - texto);
    return { arranjo: 'notas', texto, notas: larguraDasNotas, conjunto: LARGURA_DO_INDICE_DOS_TERMOS + 2 * VAO_DOS_TERMOS + texto + larguraDasNotas };
  }
  if (indice && aoLadoDoIndice >= TEXTO_MINIMO_COM_INDICE) {
    const texto = Math.min(TEXTO_MAXIMO, aoLadoDoIndice);
    return { arranjo: 'indice', texto, conjunto: LARGURA_DO_INDICE_DOS_TERMOS + VAO_DOS_TERMOS + texto };
  }
  const texto = Math.min(TEXTO_MAXIMO, util);
  return { arranjo: 'texto', texto, conjunto: texto };
}
