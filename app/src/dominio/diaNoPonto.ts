/** O dia sob o ponteiro numa grade de semanas: colunas iguais e linhas de altura `linha`, embaixo do cabeçalho. Nulo fora dos dias. */
export function diaNoPonto(
  semanas: readonly (readonly ({ data: string } | null)[])[], ponto: { x: number; y: number }, grade: { largura: number; altura: number }, linha: number,
): string | null {
  if (!(grade.largura > 0)) return null;
  const semana = Math.floor((ponto.y - (grade.altura - semanas.length * linha)) / linha);
  return semanas[semana]?.[Math.floor((ponto.x / grade.largura) * 7)]?.data ?? null;
}
