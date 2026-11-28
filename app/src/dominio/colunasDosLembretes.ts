import type { TipoDeLembrete } from '../api/financeiroTipos';
import type { FaixaDeLargura } from '../tema/tokens';
import type { DiasDosLembretes } from './telaDosLembretes';

/**
 * Arranjo da aba Lembretes do Financeiro (28/11, decisões do Gustavo; só desta aba, as faixas da `Tela` não mudam). Mede a
 * área do conteúdo (`useAreaDaTela`, que já desconta o menu lateral e o recuo):
 * - abaixo da faixa `larga` (área < 1600): tudo empilhado (configuração, prévia, "Quem recebe"), cartões em até 640;
 * - da `larga` até `LARGURA_PARA_TRES_PREVIAS`: coluna 1 de `LARGURA_DA_CONFIGURACAO` com a configuração e "Quem recebe"
 *   embaixo; coluna 2 com a escolha Antes · No dia · Depois e uma prévia até `LARGURA_MAXIMA_DA_PREVIA_UNICA`;
 * - de `LARGURA_PARA_TRES_PREVIAS` em diante (2560 de janela com o menu aberto já chega): a mesma coluna 1; na 2, as três
 *   prévias lado a lado, cada uma com o seu título, sem a escolha, crescendo até `LARGURA_MAXIMA_DA_PREVIA_LADO_A_LADO`.
 * O corpo enche a área; só quando a coluna 2 chega ao teto a sobra vira margem igual dos dois lados (o bloco centraliza).
 */
export type ArranjoDosLembretes = 'empilhado' | 'segmento' | 'tres';

export const LARGURA_DA_CONFIGURACAO = 480;
export const LARGURA_MAXIMA_DA_PREVIA_UNICA = 900;
export const LARGURA_MINIMA_DA_PREVIA_LADO_A_LADO = 440;
export const LARGURA_MAXIMA_DA_PREVIA_LADO_A_LADO = 640;
/** 480 da coluna 1 + três prévias de 440 + os vãos (decisão do Gustavo, 28/11). */
export const LARGURA_PARA_TRES_PREVIAS = 1880;

export function arranjoDosLembretes(faixa: FaixaDeLargura, largura: number): ArranjoDosLembretes {
  if (faixa !== 'larga' && faixa !== 'ultralarga') return 'empilhado';
  return largura >= LARGURA_PARA_TRES_PREVIAS ? 'tres' : 'segmento';
}

/**
 * Teto da coluna das prévias: `vao` é o espaço entre as prévias e `folgaDoCartao` o recuo + borda do cartão dos dois lados
 * (as três prévias moram num cartão só). Empilhado não tem coluna.
 */
export function larguraMaximaDaColunaDasPrevias(arranjo: ArranjoDosLembretes, vao: number, folgaDoCartao: number): number | undefined {
  if (arranjo === 'tres') return LARGURA_MAXIMA_DA_PREVIA_LADO_A_LADO * 3 + vao * 2 + folgaDoCartao;
  if (arranjo === 'segmento') return LARGURA_MAXIMA_DA_PREVIA_UNICA;
  return undefined;
}

function dias(n: number): string {
  return n === 1 ? '1 dia' : `${n} dias`;
}

/** Título de cada prévia lado a lado: "3 dias antes", "No dia", "3 dias depois"; com 0 dias (não manda), só "Antes"/"Depois". */
export function tituloDaPrevia(tipo: TipoDeLembrete, d: DiasDosLembretes): string {
  if (tipo === 'ANTES') return d.diasAntes > 0 ? `${dias(d.diasAntes)} antes` : 'Antes';
  if (tipo === 'DEPOIS') return d.diasDepois > 0 ? `${dias(d.diasDepois)} depois` : 'Depois';
  return 'No dia';
}
