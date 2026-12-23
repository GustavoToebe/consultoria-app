/** Largura de que cada miniatura se aproxima: várias por linha no PC, duas ou três no celular. */
export const MINIATURA_ALVO = 120;

/**
 * Quantas miniaturas por linha e o tamanho de cada uma para a linha fechar na largura medida (sem sobra à direita): o
 * número de colunas mais perto do alvo, nunca menos de uma. Sem largura ainda, nulo (a grade espera a medida).
 */
export function gradeDasMiniaturas(largura: number, vao: number, alvo = MINIATURA_ALVO): { colunas: number; tamanho: number } | null {
  if (!(largura > 0)) return null;
  const colunas = Math.max(1, Math.round((largura + vao) / (alvo + vao)));
  return { colunas, tamanho: Math.floor((largura - vao * (colunas - 1)) / colunas) };
}
