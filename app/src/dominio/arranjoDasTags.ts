import { espaco, LARGURA_MAXIMA, type FaixaDeLargura } from '../tema/tokens';

/**
 * Arranjo da tela Tags dos alunos (30/11, regra de largura do lote: sem teto que centraliza o bloco em Automática). A lista
 * à esquerda é flexível e cresce até encher a área; o painel da tag escolhida fica à direita, com um terço da área entre
 * 480 e 640. Os dois cartões têm a mesma altura (a linha estica). Na faixa compacta (área da `Tela` < 1024, medida antes
 * do recuo) não há painel ao lado: ele vira folha.
 */
export const PAINEL_DA_TAG = { minimo: 480, maximo: 640, fracao: 1 / 3 } as const;
export const VAO_DAS_TAGS = espaco(3);
/**
 * A `largura` que a tela passa à `Tela`: `LARGURA_MAXIMA` = sem teto em Automática e 1800 em Limitada
 * (`larguraMaximaDoConteudo`), a mesma regra das listas.
 */
export const LARGURA_DA_TELA_DAS_TAGS = LARGURA_MAXIMA;

/** Largura do painel ao lado da lista pela faixa da área e a largura do conteúdo, ou `null` (folha) na faixa compacta. */
export function larguraDoPainelDaTag(faixa: FaixaDeLargura, largura: number): number | null {
  if (faixa === 'compacta') return null;
  return Math.round(Math.min(PAINEL_DA_TAG.maximo, Math.max(PAINEL_DA_TAG.minimo, (largura - VAO_DAS_TAGS) * PAINEL_DA_TAG.fracao)));
}
