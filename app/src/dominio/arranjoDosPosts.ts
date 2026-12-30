/** Medidas das telas de posts (24/12): quem cresce é sempre a prévia; as opções ficam de 400 a 480 px. Sem tela aqui. */

const VAO = 24;
const FEED = 4 / 5;
const PAINEL = { minimo: 400, maximo: 480 } as const;
/** Prévia (com as miniaturas) mais o vão e as opções no mínimo: abaixo disto a prévia ficaria menor que as opções. */
const LADO_A_LADO = 960;
/** Com os três painéis no mínimo, a prévia ainda é o dobro de cada um. */
const TRES_PAINEIS = 2 * PAINEL.minimo + 3 * (PAINEL.minimo + VAO);

const entre = (minimo: number, valor: number, maximo: number) => Math.round(Math.max(minimo, Math.min(maximo, valor)));

/** A altura em que a página, o vão e uma vizinha com metade dela (menos o vão entre as duas) somam `largura`; e o caminho de volta. */
const alturaPelaLargura = (largura: number, proporcao: number) => (largura - VAO + (VAO / 2) * proporcao) / (1.5 * proporcao);
const larguraPelaAltura = (altura: number, proporcao: number) => 1.5 * proporcao * altura + VAO - (VAO / 2) * proporcao;
/** Abaixo desta fração da altura da janela, três painéis deixariam a página pequena com a tela vazia embaixo dela. */
const PAGINA_ALTA = 0.8;

/**
 * `largura`: a da área de conteúdo; `alturaMaxima`: a que a janela deixa para a página; `moldura`: o que a mesa gasta fora das
 * páginas (recuo e miniaturas). `colunas` de opções: 1 (com abas; embaixo da prévia sem `aoLado`), 2 (Legenda embaixo de
 * Aparência) ou 3. `painel`: a largura de cada coluna; o resto é da prévia. A conta usa sempre o Feed: trocar o formato não
 * muda os painéis de lugar.
 */
export function arranjoDoEditorDePost({ largura, alturaMaxima, moldura }: { largura: number; alturaMaxima: number; moldura: number }): { aoLado: boolean; colunas: 1 | 2 | 3; painel: number } {
  if (largura < TRES_PAINEIS) return { aoLado: largura >= LADO_A_LADO, colunas: 1, painel: entre(PAINEL.minimo, largura * 0.3, PAINEL.maximo) };
  const painelEm = (colunas: number) => entre(PAINEL.minimo, (largura - moldura - larguraPelaAltura(alturaMaxima, FEED)) / colunas - VAO, PAINEL.maximo);
  const comTres = painelEm(3);
  const colunas = alturaPelaLargura(largura - 3 * (comTres + VAO) - moldura, FEED) >= alturaMaxima * PAGINA_ALTA ? 3 : 2;
  return { aoLado: true, colunas, painel: painelEm(colunas) };
}

/** Daqui para cima as vizinhas aparecem sempre; abaixo, só quando a página quase não encolhe por causa delas. */
const LARGURA_PARA_VIZINHAS = 760;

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
  const acompanhada = Math.min(alturaMaxima, alturaPelaLargura(largura, folga));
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

// ---- Páginas sendo escritas ----

export const VAO_DA_ESCRITA = 16;
/** A linha do número embaixo de cada página. */
export const ALTURA_DO_NUMERO = 28;
const PAGINA_MINIMA = 132;

/**
 * As páginas que o Over está escrevendo, todas à vista: as colunas que deixam a página maior sem passar da altura da janela; no
 * celular, duas por linha, e a tela rola. `proporcao` é largura ÷ altura.
 */
export function gradeDaEscrita({ largura, altura, total, proporcao }: { largura: number; altura: number; total: number; proporcao: number }): { colunas: number; pagina: number } {
  const pelaLargura = (colunas: number) => (largura - (colunas - 1) * VAO_DA_ESCRITA) / colunas;
  if (largura < 480) {
    const colunas = Math.min(2, total);
    return { colunas, pagina: Math.floor(Math.min(pelaLargura(colunas), 280)) };
  }
  let melhor = { colunas: 1, pagina: 0 };
  for (let colunas = 1; colunas <= total; colunas++) {
    const linhas = Math.ceil(total / colunas);
    const pelaAltura = ((altura - (linhas - 1) * VAO_DA_ESCRITA) / linhas - ALTURA_DO_NUMERO) * proporcao;
    const pagina = Math.floor(Math.min(pelaLargura(colunas), pelaAltura));
    if (pagina > melhor.pagina) melhor = { colunas, pagina };
  }
  return { colunas: melhor.colunas, pagina: Math.max(PAGINA_MINIMA, melhor.pagina) };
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
/** Todas as capas ocupam o lugar de um Feed (4:5): a grade fica alinhada e o Stories aparece inteiro, sem corte. */
export const alturaDaCapa = (largura: number): number => Math.round(largura / FEED);
/** Uma linha de sugestões; no celular, duas linhas de duas. */
export const sugestoesNaTela = (colunas: number): number => (colunas < 3 ? 4 : colunas);
