/**
 * Arranjo do mural da equipe pela largura da própria área (22/12; o do aluno segue em `arranjoDoMural`): as publicações em
 * colunas independentes e, a partir de {@link AREA_PARA_OS_AVISOS_AO_LADO}, os avisos numa coluna à direita. Mais estreito
 * que isso, os avisos vão para cima das publicações, recolhidos. Tudo sai da largura da área, uma medida só.
 */
export const VAO_DO_MURAL = 24;
/** Notebook: ainda sobra uma publicação de ~570 px ao lado dos avisos. */
export const AREA_PARA_OS_AVISOS_AO_LADO = 900;
export const AVISOS_MINIMO = 300;
export const AVISOS_MAXIMO = 380;
/** Abaixo disto o cabeçalho e as reações da publicação quebram em linhas demais: vira uma coluna a menos. */
export const COLUNA_MINIMA = 340;
/** Janelas de 2560 px para cima (a área da de 1920 com o menu recolhido é 1792). */
export const AREA_PARA_TRES_COLUNAS = 2000;

export interface ArranjoDoMuralDaEquipe {
  avisos: 'lado' | 'topo';
  /** Largura da coluna de avisos; 0 com eles em cima. */
  larguraDosAvisos: number;
  colunas: 1 | 2 | 3;
  /** Largura de cada coluna de publicações (o tamanho da foto a pedir sai dela). */
  larguraDaColuna: number;
}

/** `null`: a área ainda não foi medida (a tela mostra o esqueleto, sem nascer num arranjo e pular para outro). */
export function arranjoDoMuralDaEquipe(area: number | null): ArranjoDoMuralDaEquipe | null {
  if (!area || area <= 0) return null;
  // Meio pixel é arredondamento do `onLayout`, não falta de espaço.
  const medida = area + 0.5;
  const aoLado = medida >= AREA_PARA_OS_AVISOS_AO_LADO;
  const larguraDosAvisos = aoLado ? Math.round(Math.min(AVISOS_MAXIMO, Math.max(AVISOS_MINIMO, area * 0.25))) : 0;
  const principal = area - (aoLado ? larguraDosAvisos + VAO_DO_MURAL : 0);
  const colunas = medida >= AREA_PARA_TRES_COLUNAS ? 3 : principal + 0.5 >= 2 * COLUNA_MINIMA + VAO_DO_MURAL ? 2 : 1;
  return {
    avisos: aoLado ? 'lado' : 'topo',
    larguraDosAvisos,
    colunas,
    larguraDaColuna: Math.floor((principal - VAO_DO_MURAL * (colunas - 1)) / colunas),
  };
}
