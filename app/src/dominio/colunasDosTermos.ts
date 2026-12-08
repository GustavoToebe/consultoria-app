/**
 * Colunas de Termos e privacidade (28/11, tela larga; 08/12, os dois documentos lado a lado), medidas na largura útil da `Tela`:
 * - `lado`: sem abas, os dois documentos à vista em colunas de leitura. Índices (um cartão por documento) | Termo de uso |
 *   Aviso de privacidade em 1 a 3 colunas; a versão, o PDF e as notas ficam no topo, como no `indice` (08/12, regra "sem
 *   faixa vazia": numa coluna à direita, curta ao lado dos textos, deixavam o vazio da altura da tela embaixo dela em 3440).
 *   Cada coluna de texto tem de 540 a 760 px (no máximo ~80 caracteres por linha): cabendo mais uma coluna de 540, o aviso
 *   (o documento longo) ganha outra coluna em vez de a sobra ficar à direita; com as colunas no teto, a sobra vai para a
 *   coluna dos índices (de 260 a 400), que lê melhor os títulos longos. Começa onde o `tres` para de crescer.
 * - `tres`: índice "Nesta página" | texto (até 760) | coluna "Versão e aceite", "Baixar PDF" e as notas do advogado
 *   (de 360 em diante). O texto cresce primeiro até 760, depois a coluna, até 600 (antes parava em 420 e a sobra ficava à
 *   direita em 1920).
 * - `indice`: índice | texto; a versão, o PDF e as notas ficam no topo, como antes.
 * - `texto`: só o texto (celular, coluna estreita de Configurações e o aluno, que tem 720 de tela).
 */
export const LARGURA_DO_INDICE_DOS_TERMOS = 260;
export const VAO_DOS_TERMOS = 24;
/** ~80 caracteres por linha: a regra do texto corrido da tela larga. */
export const TEXTO_MAXIMO = 760;
/** Mínimo do texto ao lado da coluna e de cada coluna lado a lado (~57 caracteres por linha): abaixo disso a linha fica curta demais. */
export const TEXTO_MINIMO_COM_LATERAL = 540;
/** Mínimo do texto ao lado só do índice (o limiar de antes). */
export const TEXTO_MINIMO_COM_INDICE = 640;
export const LATERAL_MINIMA = 360;
/** Com o texto já em 760, a coluna "Versão e aceite" (cartão e notas, texto curto) fica com a sobra até aqui. */
export const LATERAL_MAXIMA = 600;
/** Colunas de leitura lado a lado: o termo (uma) e o aviso (até três). */
export const COLUNAS_DE_TEXTO_MINIMAS = 2;
export const COLUNAS_DE_TEXTO_MAXIMAS = 4;
/** Coluna dos índices lado a lado quando as colunas de texto já estão no teto. */
export const INDICE_MAXIMO_LADO_A_LADO = 400;

const FIXO = LARGURA_DO_INDICE_DOS_TERMOS + 2 * VAO_DOS_TERMOS;
export const LIMITE_DA_LATERAL = FIXO + TEXTO_MINIMO_COM_LATERAL + LATERAL_MINIMA;
export const LIMITE_DO_INDICE = LARGURA_DO_INDICE_DOS_TERMOS + VAO_DOS_TERMOS + TEXTO_MINIMO_COM_INDICE;
export const CONJUNTO_MAXIMO = FIXO + TEXTO_MAXIMO + LATERAL_MAXIMA;

/** Largura mínima do arranjo `lado` com `colunas` de texto: o índice, as colunas no mínimo e um vão antes de cada uma. */
export const larguraMinimaDoLado = (colunas: number): number =>
  LARGURA_DO_INDICE_DOS_TERMOS + colunas * (TEXTO_MINIMO_COM_LATERAL + VAO_DOS_TERMOS);
/** O `lado` começa onde o `tres` chega ao teto (texto 760 e coluna 600): daí em diante nenhuma largura deixa sobra. */
export const LIMITE_DO_LADO = CONJUNTO_MAXIMO;

export type ColunasDosTermos =
  | { arranjo: 'lado'; colunasDeTexto: number; texto: number; indice: number; conjunto: number }
  | { arranjo: 'tres'; texto: number; lateral: number; conjunto: number }
  | { arranjo: 'indice' }
  | { arranjo: 'texto' };

export function colunasDosTermos(largura: number): ColunasDosTermos {
  if (largura >= LIMITE_DO_LADO) {
    let colunasDeTexto = COLUNAS_DE_TEXTO_MINIMAS;
    while (colunasDeTexto < COLUNAS_DE_TEXTO_MAXIMAS && largura >= larguraMinimaDoLado(colunasDeTexto + 1)) colunasDeTexto += 1;
    const colunas = (texto: number) => colunasDeTexto * (texto + VAO_DOS_TERMOS);
    const texto = Math.min(TEXTO_MAXIMO, Math.floor((Math.floor(largura) - colunas(0) - LARGURA_DO_INDICE_DOS_TERMOS) / colunasDeTexto));
    const indice = Math.min(INDICE_MAXIMO_LADO_A_LADO, Math.floor(largura) - colunas(texto));
    return { arranjo: 'lado', colunasDeTexto, texto, indice, conjunto: indice + colunas(texto) };
  }
  if (largura >= LIMITE_DA_LATERAL) {
    const resto = Math.min(largura, CONJUNTO_MAXIMO) - FIXO;
    const texto = Math.min(TEXTO_MAXIMO, resto - LATERAL_MINIMA);
    const lateral = Math.min(LATERAL_MAXIMA, resto - texto);
    return { arranjo: 'tres', texto, lateral, conjunto: FIXO + texto + lateral };
  }
  return largura >= LIMITE_DO_INDICE ? { arranjo: 'indice' } : { arranjo: 'texto' };
}
