/**
 * Onde o painel "Filtros" da folha "Escolher exercício" abre (Gustavo, 28/11; item 10 do lote "Telas largas"), pela largura
 * da janela (a folha é um modal sobre a janela inteira, não a área da `Tela`):
 * - `aoLado` (≥ 1440): a folha alarga e o painel de 400 fica sempre à direita da lista, com 24 px entre os dois (sem ✕ nem
 *   botão "Filtros", 03/12); cada mudança vale na hora (sem Cancelar nem "Mostrar N").
 * - `porCima` (1024 a 1439): o painel entra da direita por cima da lista, dentro da mesma folha, com o rascunho e o rodapé
 *   "Limpar filtros · Cancelar · Mostrar N" (a lista não aparece).
 * - `etapa` (< 1024): a etapa da folha de sempre (`ui/EtapaDeFiltros`).
 */
export type ModoDoPainelDaEscolha = 'aoLado' | 'porCima' | 'etapa';

export const JANELA_DO_PAINEL_AO_LADO = 1440;
export const JANELA_DO_PAINEL_POR_CIMA = 1024;
/** A lista com o painel ao lado: flexível entre estas larguras. */
export const LISTA_MINIMA = 640;
export const LISTA_MAXIMA = 960;
export const LARGURA_DO_PAINEL_DA_ESCOLHA = 400;
/** Espaço entre a lista e o painel: os 16 px do respiro da lista mais estes 8. */
export const VAO_ATE_O_PAINEL = 8;
/**
 * O que a folha ocupa além da lista e do painel: o respiro da lista (16 + 16), as bordas (até 2 + 2) e a faixa da barra de
 * rolagem da lista (15, reservada na web do PC).
 */
const FORA_DA_LISTA = 16 + 16 + 4 + 15;
/** O vão da folha centralizada até a janela, de cada lado (`Folha`: `padding` de 16 do fundo). */
const MARGEM_DA_JANELA = 16;

export function modoDoPainelDaEscolha(larguraDaJanela: number): ModoDoPainelDaEscolha {
  if (larguraDaJanela >= JANELA_DO_PAINEL_AO_LADO) return 'aoLado';
  if (larguraDaJanela >= JANELA_DO_PAINEL_POR_CIMA) return 'porCima';
  return 'etapa';
}

/** Largura da lista com o painel ao lado: o que a janela deixa, entre `LISTA_MINIMA` e `LISTA_MAXIMA`. */
export function larguraDaListaComPainel(larguraDaJanela: number): number {
  const sobra = larguraDaJanela - 2 * MARGEM_DA_JANELA - FORA_DA_LISTA - VAO_ATE_O_PAINEL - LARGURA_DO_PAINEL_DA_ESCOLHA;
  return Math.max(LISTA_MINIMA, Math.min(LISTA_MAXIMA, sobra));
}

/** Largura da folha com o painel aberto ao lado (centralizada, cresce para os dois lados). */
export function larguraDaFolhaComPainel(larguraDaJanela: number): number {
  return larguraDaListaComPainel(larguraDaJanela) + FORA_DA_LISTA + VAO_ATE_O_PAINEL + LARGURA_DO_PAINEL_DA_ESCOLHA;
}

/** Com o painel ao lado, cada mudança vale depois desta pausa (ms): marcar três grupos seguidos filtra a lista uma vez. */
export const ESPERA_DA_APLICACAO_AO_VIVO = 150;
