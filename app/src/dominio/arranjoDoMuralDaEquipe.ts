import type { PostDoMural } from '../api/comunidadeTipos';
import { LARGURA_DO_FEED } from './arranjoDoMural';
import type { DestaquesDoMural } from './muralEmAbas';

/**
 * Arranjo do mural da equipe pela largura da própria área (sem faixa vazia, 08/12; o do aluno segue em `arranjoDoMural`).
 * Antes o feed tinha ~720 px e a coluna de destaques 340, com o resto da tela vazio (540 px em 1920, 2000 em 3440). Agora
 * a largura vira colunas, e a publicação nunca passa da largura de leitura ({@link LARGURA_MAXIMA_DA_PUBLICACAO}):
 * - estreito (celular, tablet): um mural, o da aba escolhida, com os destaques no topo, como sempre;
 * - a partir de {@link AREA_PARA_A_LATERAL_DA_EQUIPE} (notebook): o mural da aba e, com destaques, a coluna deles à
 *   direita, que fica com o que o feed não usa (de 340 a 460 px);
 * - a partir de {@link AREA_PARA_DOIS_MURAIS}: os dois murais lado a lado (Avisos | Alunos), metade da área cada um, e os
 *   destaques no topo do mural de Avisos (numa coluna própria eles deixariam a tela inteira vazia embaixo de dois cartões).
 * Dentro de cada mural as publicações se dividem em colunas empilhadas ({@link colunasDePublicacoes}) quando uma só passaria
 * da largura de leitura. Tudo sai da largura da área (uma medida só): as colunas de cada mural não esperam outra medida.
 */
export const VAO_DO_MURAL = 24;
/** Uma publicação mais larga que isto vira duas colunas de publicações (o texto dela não passa de ~100 caracteres por linha). */
export const LARGURA_MAXIMA_DA_PUBLICACAO = 800;
export const LATERAL_MINIMA_DA_EQUIPE = 340;
export const LATERAL_MAXIMA_DA_EQUIPE = 460;
/** Feed de pelo menos ~536 px ao lado da coluna de 340. */
export const AREA_PARA_A_LATERAL_DA_EQUIPE = 900;
/** Quando um mural (no máximo da leitura) e a coluna de destaques (no máximo dela) já não enchem a área: 1284. */
export const AREA_PARA_DOIS_MURAIS = LARGURA_MAXIMA_DA_PUBLICACAO + VAO_DO_MURAL + LATERAL_MAXIMA_DA_EQUIPE;

/** Meio pixel abaixo do limite é arredondamento do `onLayout`, não falta de espaço. */
const chegou = (area: number | null, limite: number): area is number => area !== null && area >= limite - 0.5;

/** Os dois murais (Avisos e Alunos) lado a lado. Só a largura decide: ter ou não destaques não troca as abas por colunas. */
export const doisMurais = (area: number | null): boolean => chegou(area, AREA_PARA_DOIS_MURAIS);

/** Colunas de publicações num mural desta largura: o menor número que deixa cada uma dentro da largura de leitura. */
export const colunasDePublicacoes = (largura: number): number => Math.max(1, Math.ceil((largura - 0.5) / LARGURA_MAXIMA_DA_PUBLICACAO));

/**
 * `medindo`: a área ainda não chegou (os destaques não nascem no topo para pular para o lado); `sem`: nada a mostrar;
 * `topo`: primeira peça do mural (o de Avisos, quando são dois); `lado`: coluna à direita do mural.
 */
export type LugarDosDestaques = 'medindo' | 'sem' | 'topo' | 'lado';

export interface ArranjoDoMuralDaEquipe {
  murais: 1 | 2;
  destaques: LugarDosDestaques;
  /** Largura da coluna de destaques (só com `lado`). */
  lateral: number;
  /** Teto do mural único no estreito (os ~720 de sempre); `null` = ocupa a largura que tem. */
  tetoDoMural: number | null;
  /** Colunas de publicações em cada mural ({@link colunasDePublicacoes} sobre a largura que o arranjo dá a ele). */
  colunas: number;
}

export function arranjoDoMuralDaEquipe(area: number | null, temDestaques: boolean): ArranjoDoMuralDaEquipe {
  const medida = area !== null && area > 0 ? area : null;
  if (doisMurais(medida)) {
    return { murais: 2, destaques: temDestaques ? 'topo' : 'sem', lateral: 0, tetoDoMural: null, colunas: colunasDePublicacoes(((medida ?? 0) - VAO_DO_MURAL) / 2) };
  }
  if (!chegou(medida, AREA_PARA_A_LATERAL_DA_EQUIPE)) {
    return { murais: 1, destaques: !temDestaques ? 'sem' : medida === null ? 'medindo' : 'topo', lateral: 0, tetoDoMural: LARGURA_DO_FEED, colunas: 1 };
  }
  if (!temDestaques) return { murais: 1, destaques: 'sem', lateral: 0, tetoDoMural: null, colunas: colunasDePublicacoes(medida) };
  // O feed fica com o que cabe até a largura de leitura; a coluna, com o resto (nunca menos que o mínimo dela).
  const lateral = Math.min(LATERAL_MAXIMA_DA_EQUIPE, Math.max(LATERAL_MINIMA_DA_EQUIPE, Math.floor(medida - VAO_DO_MURAL - LARGURA_MAXIMA_DA_PUBLICACAO)));
  return { murais: 1, destaques: 'lado', lateral, tetoDoMural: null, colunas: 1 };
}

/**
 * Peso de uma publicação nas colunas empilhadas: uma estimativa da altura, em linhas de texto, que decide a coluna sem
 * medir nada (autor e rodapé, o texto, a enquete com as opções, a capa do vídeo e as fotos).
 */
export function pesoDaPublicacao(post: Pick<PostDoMural, 'texto' | 'tipo' | 'enquete' | 'fotos'>): number {
  const texto = Math.max(1, Math.ceil(post.texto.length / 70));
  const enquete = post.tipo === 'ENQUETE' && post.enquete ? 4 + 2 * post.enquete.opcoes.length : 0;
  const video = post.tipo === 'VIDEO' ? 14 : 0;
  const fotos = post.fotos.length ? 16 : 0;
  return 6 + texto + enquete + video + fotos;
}

/** Peso do bloco de destaques no topo do mural: o título de cada cartão e três linhas por item. */
export function pesoDosDestaques(d: DestaquesDoMural, comFixados: boolean): number {
  const cartao = (itens: number) => (itens ? 3 + 3 * itens : 0);
  return cartao(comFixados ? d.fixados.length : 0) + cartao(d.enquetes.length);
}

/**
 * As peças de um mural (destaques, estado, publicações) repartidas nas colunas empilhadas: cada uma vai para a coluna mais
 * leve no momento, na ordem dada (a primeira publicação fica no topo da primeira coluna, a segunda no topo da segunda...),
 * pelo peso estimado. Devolve os índices das peças de cada coluna, de cima para baixo.
 */
export function pecasPorColuna(pesos: readonly number[], colunas: number): number[][] {
  const n = Math.max(1, Math.floor(colunas));
  const soma = Array<number>(n).fill(0);
  const pilhas: number[][] = Array.from({ length: n }, () => []);
  pesos.forEach((peso, i) => {
    const menor = soma.indexOf(Math.min(...soma));
    soma[menor] += peso;
    pilhas[menor].push(i);
  });
  return pilhas;
}
