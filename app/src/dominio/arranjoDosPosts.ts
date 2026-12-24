/** Medidas das telas de posts (24/12): quem cresce é sempre a prévia; as opções ficam de 400 a 480 px. Sem tela aqui. */

const VAO = 24;
const PAINEL = { minimo: 400, maximo: 480 } as const;
/** Prévia (com as miniaturas) mais o vão e as opções no mínimo: abaixo disto a prévia ficaria menor que as opções. */
const LADO_A_LADO = 960;
/** Com os três painéis no mínimo, a prévia ainda é o dobro de cada um. */
const TRES_PAINEIS = 2 * PAINEL.minimo + 3 * (PAINEL.minimo + VAO);

const entre = (minimo: number, valor: number, maximo: number) => Math.round(Math.max(minimo, Math.min(maximo, valor)));

/** `largura`: a da área de conteúdo. `painel`: a largura de cada painel de opções; o resto é da prévia. */
export function arranjoDoEditorDePost(largura: number): { aoLado: boolean; semAbas: boolean; painel: number } {
  if (largura >= TRES_PAINEIS) return { aoLado: true, semAbas: true, painel: entre(PAINEL.minimo, (largura * 0.55 - 3 * VAO) / 3, PAINEL.maximo) };
  return { aoLado: largura >= LADO_A_LADO, semAbas: false, painel: entre(PAINEL.minimo, largura * 0.3, PAINEL.maximo) };
}

/** Daqui para cima as vizinhas aparecem sempre; abaixo, só quando a página quase não encolhe por causa delas. */
const LARGURA_PARA_VIZINHAS = 760;
const FEED = 4 / 5;

/**
 * Tamanhos dentro da mesa da prévia: a página aberta e, à direita dela, uma coluna com duas vizinhas inteiras, uma sobre a outra,
 * que juntas têm a altura da página. `proporcao` é largura ÷ altura. `alturaFixa`: a do Feed em qualquer formato, para a troca de
 * formato não mexer no que está embaixo (celular). `sobra`: o que a altura da janela não deixa a página usar com as vizinhas à vista.
 */
export function paginasNaMesa({ largura, alturaMaxima, proporcao, alturaFixa }: { largura: number; alturaMaxima: number; proporcao: number; alturaFixa: boolean }): {
  altura: number; pagina: number; vizinha: number; sobra: number;
} {
  const base = alturaFixa ? FEED : proporcao;
  // O Quadrado é mais largo que o Feed da altura fixa: a conta da largura usa o maior dos dois.
  const folga = Math.max(base, proporcao);
  const sozinha = Math.min(alturaMaxima, largura / base);
  // Página + vão + vizinha com metade da altura (menos o vão entre as duas) = a largura toda.
  const acompanhada = Math.min(alturaMaxima, (largura - VAO + (VAO / 2) * folga) / (1.5 * folga));
  const comVizinhas = largura >= LARGURA_PARA_VIZINHAS || (!alturaFixa && acompanhada >= sozinha * 0.8);
  const altura = Math.floor(comVizinhas ? acompanhada : sozinha);
  const pagina = Math.floor(Math.min(largura, altura * proporcao));
  if (!comVizinhas) return { altura, pagina, vizinha: 0, sobra: 0 };
  const vizinha = Math.floor(((altura - VAO) / 2) * proporcao);
  return { altura, pagina, vizinha, sobra: largura - pagina - VAO - vizinha };
}

/** As outras duas do trio em volta da página aberta: a anterior e a próxima; nas pontas, as duas mais perto. */
export function vizinhasDaPagina(atual: number, total: number): number[] {
  const inicio = Math.max(0, Math.min(atual - 1, total - 3));
  return [inicio, inicio + 1, inicio + 2].filter((i) => i !== atual && i < total);
}

// ---- Lista ----

export const VAO_DAS_CAPAS = 16;
const CAPA_MINIMA = 208;
/** Na tela ultralarga a capa cresce em vez de a linha virar uma fita de miniaturas. */
const CAPAS_NO_MAXIMO = 12;

/** Capas por linha e a largura de cada uma: duas no celular; no resto, quantas couberem, de três a doze. */
export function capasPorLinha(largura: number): { colunas: number; capa: number } {
  const cabem = Math.floor((largura + VAO_DAS_CAPAS) / (CAPA_MINIMA + VAO_DAS_CAPAS));
  const colunas = largura < 480 ? 2 : Math.max(3, Math.min(CAPAS_NO_MAXIMO, cabem));
  return { colunas, capa: Math.floor((largura - (colunas - 1) * VAO_DAS_CAPAS) / colunas) };
}
/** Uma linha de sugestões; no celular, duas linhas de duas. */
export const sugestoesNaTela = (colunas: number): number => (colunas < 3 ? 4 : colunas);
