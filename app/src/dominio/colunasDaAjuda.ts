import { colunasPorCelula } from './colunasPorCelula';

/** Cartão de assunto da página inicial da Ajuda: pelo menos 240 px; cabendo mais, entra outra coluna (sem teto). */
export const MINIMO_DO_ASSUNTO = 240;
/**
 * Coluna das Perguntas frequentes: entra com a ÁREA do conteúdo (o que sobra ao lado do menu) a partir de 1760 px
 * (Gustavo, 28/11: 1760 para aparecer também com a "Largura do conteúdo" Limitada, 1800; 1920 com o menu aberto, ~1665,
 * não tem; com o menu recolhido, ~1833, tem). Não é uma faixa global: as faixas da `Tela` não mudam.
 */
export const AREA_DAS_PERGUNTAS = 1760;
/** Largura da coluna das Perguntas frequentes: de 420 a 560 px. */
export const PERGUNTAS_MINIMO = 420;
export const PERGUNTAS_MAXIMO = 560;

/**
 * Grade "auto-fill" dos assuntos: quantas células de 240 px cabem na largura medida da coluna principal. Conta com 1 px a
 * menos, o mesmo que a `ui/Grade` desconta ao dividir a largura: sem isso, no limite exato a célula ficava com 239,9 px.
 */
export const colunasDosAssuntos = (largura: number, vao: number): number => colunasPorCelula(largura - 1, MINIMO_DO_ASSUNTO, vao, Number.POSITIVE_INFINITY);

/** Cartões de "Começar a usar" (tutorial, menu e, no treinador, Primeiros passos): todos numa linha a partir de 900 px, sem célula vazia. */
export const colunasDasAcoes = (largura: number, quantos: number): number => Math.max(1, Math.min(quantos, largura >= 900 ? 3 : largura >= 560 ? 2 : 1));

/**
 * A área sai da largura útil medida mais o recuo lateral da `Tela` dos dois lados (`respiroLateralDaTela`). Com a
 * "Largura do conteúdo" Limitada a útil para em 1800 e a coluna entra (índice, principal e perguntas no bloco de 1800).
 */
export const comColunaDasPerguntas = (larguraUtil: number, recuo: number): boolean => larguraUtil > 0 && larguraUtil + 2 * recuo >= AREA_DAS_PERGUNTAS;

/**
 * Largura da coluna das Perguntas frequentes pela largura útil do conjunto da Ajuda: cresce com a tela (18% dela) entre
 * 420 e 560 px, para a grade dos assuntos não ficar com toda a sobra (4.10: as colunas crescem até o máximo de cada uma).
 */
export const larguraDasPerguntas = (larguraUtil: number): number => Math.round(Math.min(PERGUNTAS_MAXIMO, Math.max(PERGUNTAS_MINIMO, larguraUtil * 0.18)));
