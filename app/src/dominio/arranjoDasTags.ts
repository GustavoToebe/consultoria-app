import { espaco, LARGURA_MAXIMA, type FaixaDeLargura } from '../tema/tokens';

/**
 * Arranjo da tela Tags dos alunos (30/11, regra de largura do lote: sem teto que centraliza o bloco em Automática). A lista
 * à esquerda é flexível e cresce até encher a área; o painel da tag escolhida fica à direita, com um terço da área entre
 * 480 e 640. Os dois cartões têm a mesma altura (a linha estica). Na faixa compacta (área da `Tela` < 1024, medida antes
 * do recuo) não há painel ao lado: ele vira folha.
 *
 * Sem faixa vazia por dentro (08/12): as tags são itens compactos (pílula, contagem e ⋯ juntos) numa grade com quantas
 * colunas couberem na lista (`colunasDasTags`), em vez de uma linha por tag com o resto do cartão vazio; e, na área larga
 * (`AREA_DO_PAINEL_LARGO`), o painel alarga para pôr os campos em duas colunas (`painelDaTagEmDuas`), sem vazio embaixo deles.
 */
export const PAINEL_DA_TAG = { minimo: 480, maximo: 640, fracao: 1 / 3 } as const;
/** Painel largo: 30% da área, de 880 (duas colunas de campos de ~400) a 1040. */
export const PAINEL_LARGO_DA_TAG = { minimo: 880, maximo: 1040, fracao: 0.3 } as const;
/** A partir desta largura do conteúdo o painel alarga: sobram ao menos três colunas de tags (1096) ao lado dos 880. */
export const AREA_DO_PAINEL_LARGO = 2000;
export const VAO_DAS_TAGS = espaco(3);
/** Um item da grade de tags: a pílula mais longa quase inteira (o nome tem até 30 letras), "N alunos" e o ⋯. */
export const LARGURA_MINIMA_DA_TAG_NA_GRADE = 300;
export const VAO_DA_GRADE_DE_TAGS = espaco(1);
/**
 * A `largura` que a tela passa à `Tela`: `LARGURA_MAXIMA` = sem teto em Automática e 1800 em Limitada
 * (`larguraMaximaDoConteudo`), a mesma regra das listas.
 */
export const LARGURA_DA_TELA_DAS_TAGS = LARGURA_MAXIMA;

/** Largura do painel ao lado da lista pela faixa da área e a largura do conteúdo, ou `null` (folha) na faixa compacta. */
export function larguraDoPainelDaTag(faixa: FaixaDeLargura, largura: number): number | null {
  if (faixa === 'compacta') return null;
  if (largura >= AREA_DO_PAINEL_LARGO) {
    return Math.round(Math.min(PAINEL_LARGO_DA_TAG.maximo, Math.max(PAINEL_LARGO_DA_TAG.minimo, largura * PAINEL_LARGO_DA_TAG.fracao)));
  }
  return Math.round(Math.min(PAINEL_DA_TAG.maximo, Math.max(PAINEL_DA_TAG.minimo, (largura - VAO_DAS_TAGS) * PAINEL_DA_TAG.fracao)));
}

/** Campos do painel em duas colunas (Nome e Cor | Como aparece; os alunos embaixo, em duas colunas) quando ele é o painel largo. */
export const painelDaTagEmDuas = (larguraDoPainel: number | null): boolean => larguraDoPainel !== null && larguraDoPainel >= PAINEL_LARGO_DA_TAG.minimo;

/** O que o cartão da lista tira da largura dele antes da grade: 20 de recuo e até 2 de contorno de cada lado. */
export const RECUO_DO_CARTAO_DA_LISTA = 2 * espaco(2.5) + 2 * 2;

/**
 * Largura da grade de tags, pela largura do conteúdo da `Tela` e a do painel ao lado (`null` = folha, a lista ocupa tudo).
 * Sai da mesma medida que decide o painel, sem esperar a grade medir a si mesma: o número de colunas já vale no primeiro
 * desenho da lista (nenhum quadro com as tags numa coluna só e o cartão do painel esticado até o fim dela).
 */
export const larguraDaGradeDeTags = (largura: number, larguraDoPainel: number | null): number =>
  Math.max(0, largura - (larguraDoPainel === null ? 0 : larguraDoPainel + VAO_DAS_TAGS) - RECUO_DO_CARTAO_DA_LISTA);

/** Colunas da grade de tags pela largura dela: quantos itens de 300 cabem (ao menos 1; sem medida, 1). */
export function colunasDasTags(largura: number): number {
  if (!(largura > 0)) return 1;
  return Math.max(1, Math.floor((largura + VAO_DA_GRADE_DE_TAGS) / (LARGURA_MINIMA_DA_TAG_NA_GRADE + VAO_DA_GRADE_DE_TAGS)));
}
