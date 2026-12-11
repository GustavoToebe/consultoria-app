import { colunasPorCelula } from './colunasPorCelula';

/**
 * Grade de opções sem buraco (pedido de 11/12): todas as opções com a mesma largura, cada linha cheia. As colunas são o maior
 * divisor de `itens` que cabe na largura com células de pelo menos `minimo` px (`vao` entre elas), até `maximo`; nenhum
 * divisor maior que 1 cabendo, uma por linha. Por isso 5 e 7 opções só ficam numa linha ou uma embaixo da outra (3 + 2
 * deixaria buraco, e esticar a linha de baixo daria larguras diferentes entre as linhas). Largura ainda não medida: 1.
 */
export function colunasSemBuraco(itens: number, largura: number, minimo: number, vao: number, maximo = itens): number {
  return maiorDivisorAte(itens, colunasPorCelula(largura, minimo, vao, Math.max(1, maximo)));
}

/** O maior número de colunas até `teto` que deixa todas as linhas cheias com `itens` opções (1 se nenhum maior serve). */
export function maiorDivisorAte(itens: number, teto: number): number {
  for (let c = Math.min(itens, teto); c > 1; c--) if (itens % c === 0) return c;
  return 1;
}
