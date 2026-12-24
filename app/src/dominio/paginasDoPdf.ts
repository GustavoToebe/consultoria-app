/** Um pedaço que não se parte ao meio: título, parágrafo, bloco ou linha de tabela. */
export interface Pedaco {
  /** Do topo dele ao topo do próximo (já com as margens). */
  altura: number;
  /** Só ele, sem a margem até o próximo: no pé da página a margem some. */
  propria: number;
  /** Não pode ficar no pé da página sem o que vem depois (título, linha de grupo). */
  prende: boolean;
  /** Linha de tabela: a altura do cabeçalho que se repete quando ela abre uma página. */
  cabecalho: number;
}

/** Onde cada página começa (índices), como o navegador quebra ao imprimir. Pedaço maior que a página fica sozinho nela. */
export function quebrarEmPaginas(pedacos: readonly Pedaco[], limite: number): number[] {
  if (!pedacos.length) return [];
  const inicios = [0];
  let usado = 0;
  for (let i = 0; i < pedacos.length; i += 1) {
    const inicio = inicios[inicios.length - 1];
    if (i > inicio && usado + pedacos[i].propria > limite) {
      let corte = i;
      while (corte - 1 > inicio && pedacos[corte - 1].prende) corte -= 1;
      // Só pedaços presos desde o começo da página: não há onde cortar antes.
      if (pedacos[corte - 1].prende) corte = i;
      inicios.push(corte);
      usado = pedacos[corte].cabecalho + pedacos.slice(corte, i).reduce((n, p) => n + p.altura, 0);
    }
    usado += pedacos[i].altura;
  }
  return inicios;
}
