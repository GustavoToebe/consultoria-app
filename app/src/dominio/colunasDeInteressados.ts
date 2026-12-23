/**
 * Indicadores de Interessados em quatro grupos (14/12, `docs/planos/glossario-de-metricas-15-12.md`, e o Comercial do lote 4
 * do CRM): Funil (5), Comercial (3), Saídas (3) e Pagamento (4). Lado a lado quando os cartões cabem com o mínimo cada: os 15
 * numa linha; senão Funil + Comercial (8) e Saídas + Pagamento (7); senão o Comercial desce para a própria linha; senão cada
 * grupo na sua grade. Cartões da mesma linha têm a mesma largura.
 */
export const TAMANHOS_DOS_GRUPOS = { funil: 5, comercial: 3, saidas: 3, pagamento: 4 } as const;
/** Cartão `medio` ("Conversão das entradas" em duas linhas, "R$ 100.000,00" inteiro): 200 px, crescendo com o texto ampliado. */
export const MINIMO_DO_CARTAO = 200;
export const VAO_DOS_CARTOES = 12;
export const VAO_DOS_GRUPOS = 24;

export type ArranjoDosGrupos = 'umaLinha' | 'duasLinhas' | 'tresLinhas' | 'empilhado';

/** Largura de uma linha com estes grupos: os cartões no mínimo, os vãos de dentro e os vãos entre os grupos. */
function larguraDaLinha(grupos: readonly number[], minimo: number): number {
  const cartoes = grupos.reduce((a, b) => a + b, 0);
  return cartoes * minimo + (cartoes - grupos.length) * VAO_DOS_CARTOES + (grupos.length - 1) * VAO_DOS_GRUPOS;
}

export function arranjoDosGrupos(largura: number, fatorTexto = 1): ArranjoDosGrupos {
  const minimo = Math.round(MINIMO_DO_CARTAO * fatorTexto);
  const { funil, comercial, saidas, pagamento } = TAMANHOS_DOS_GRUPOS;
  if (largura >= larguraDaLinha([funil, comercial, saidas, pagamento], minimo)) return 'umaLinha';
  if (largura >= larguraDaLinha([funil, comercial], minimo)) return 'duasLinhas';
  if (largura >= larguraDaLinha([saidas, pagamento], minimo)) return 'tresLinhas';
  return 'empilhado';
}

/** Perdas por motivo, Entradas por origem e Limites dos dados numa linha quando cada um tem ~360 px; senão as duas tabelas lado a lado e os limites embaixo. */
export const LARGURA_ANALISES_EM_UMA_LINHA = 3 * 360 + 2 * 16;
export const analisesEmUmaLinha = (largura: number) => largura >= LARGURA_ANALISES_EM_UMA_LINHA;
