/**
 * Alvenaria (colunas empilhadas, 24/11): cada item vai para a coluna mais baixa no momento, na ordem dada, pelo `peso`
 * estimado (no hub de Configurações, os itens do grupo + 1 do título); no empate, a mais à esquerda. Devolve o índice da
 * coluna de cada item. A escolha não depende da altura medida, então a tela não troca grupo de coluna depois de medir.
 */
export function colunasDaAlvenaria(pesos: readonly number[], colunas: number): number[] {
  const soma = Array<number>(Math.max(1, colunas)).fill(0);
  return pesos.map((peso) => {
    const menor = soma.indexOf(Math.min(...soma));
    soma[menor] += peso;
    return menor;
  });
}

/**
 * Topo de cada item na sua coluna, empilhando as alturas medidas com `vao` entre um e o de baixo (sem buraco além dele),
 * e a altura da coluna mais alta (a do contêiner).
 */
export function posicoesDaAlvenaria(coluna: readonly number[], alturas: readonly number[], colunas: number, vao: number): { topos: number[]; altura: number } {
  // Começa em `-vao`: o primeiro de cada coluna fica no topo, mesmo que o de cima ainda não tenha altura medida.
  const base = Array<number>(Math.max(1, colunas)).fill(-vao);
  const topos = coluna.map((c, i) => {
    const topo = base[c] + vao;
    base[c] = topo + alturas[i];
    return topo;
  });
  return { topos, altura: Math.max(0, ...base) };
}

/**
 * Onde cortar uma lista em duas colunas SEGUIDAS (16/12, a lista de compras): as primeiras `k` à esquerda, o resto à direita,
 * no `k` que deixa os pesos (itens do grupo + 1 do título) mais parecidos; no empate, a esquerda fica com o maior. Decidido
 * pelos dados, nunca pela altura medida, e a ordem de leitura e do Tab é a da lista (coluna da esquerda, depois a da direita),
 * a mesma de quando as colunas empilham. Com um peso só (ou nenhum), devolve o tamanho da lista: não corta.
 */
export function corteEmDuasColunas(pesos: readonly number[]): number {
  const total = pesos.reduce((s, p) => s + p, 0);
  let corte = pesos.length;
  let menor = Infinity;
  let esquerda = 0;
  for (let k = 1; k < pesos.length; k++) {
    esquerda += pesos[k - 1];
    const diferenca = Math.abs(2 * esquerda - total);
    if (diferenca <= menor) { menor = diferenca; corte = k; }
  }
  return corte;
}

/** Um grupo com mais de 60% do peso: nenhum corte entre grupos equilibra as duas colunas (um grupo só sempre domina). */
export const grupoDomina = (pesos: readonly number[]): boolean => Math.max(0, ...pesos) > 0.6 * pesos.reduce((s, p) => s + p, 0);
