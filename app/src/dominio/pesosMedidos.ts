/**
 * Em colunas flex (grade das Novidades, 15/12), a peça de cada coluna que estica até a base da
 * linha: a última com conteúdo (peso > 0). Peça vazia nunca estica.
 */
export function pecasQueEsticam(coluna: readonly number[], pesos: readonly number[]): ReadonlySet<number> {
  const ultima = new Map<number, number>();
  coluna.forEach((c, i) => { if ((pesos[i] ?? 0) > 0) ultima.set(c, i); });
  return new Set(ultima.values());
}
