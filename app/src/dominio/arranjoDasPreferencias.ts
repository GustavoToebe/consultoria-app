import { colunasPorCelula } from './colunasPorCelula';

/**
 * Aparência e preferências do treinador (`ui/PreferenciasDoApp`, correção de 30/11). Pura: decide pela largura medida da
 * alvenaria das seções, nunca pela janela.
 */

/** Coluna mais estreita que isto não entra: o segmento ainda cabe ao lado de um nome curto. */
export const CELULA_MINIMA = 360;
/**
 * Coluna mais larga que isto pede mais uma: em 2560 as duas colunas de ~1100 punham o rótulo a 700-1000 px do controle; três
 * de ~740 o trazem para perto. 1920 continua com duas (~800).
 */
export const CELULA_IDEAL = 800;
/**
 * Largura a partir da qual uma opção do Tamanho do texto fica deitada ("Grande" a 20 px com o ✓ e o respiro do cartão cabe numa
 * linha); mais estreita (as cinco numa linha em 1280 e 1366, 11/12), o ✓ vai para cima do nome (`OpcaoCartao` em coluna).
 */
export const CELULA_DO_TAMANHO = 132;

/**
 * Colunas das seções: as que deixam cada uma com até `CELULA_IDEAL` (sem passar do `teto` da faixa da `Tela` nem do número
 * de peças) e nunca abaixo de `CELULA_MINIMA`.
 */
export function colunasDasSecoes(largura: number, vao: number, teto: number, pecas: number): number {
  return Math.min(teto, pecas, colunasPorCelula(largura, CELULA_MINIMA, vao), Math.max(1, Math.ceil((largura + vao) / (CELULA_IDEAL + vao))));
}
