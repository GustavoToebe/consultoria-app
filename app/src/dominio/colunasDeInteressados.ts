/**
 * Indicadores de Interessados em três grupos (14/12, `docs/planos/glossario-de-metricas-15-12.md`): Funil (5), Saídas (3) e
 * Pagamento (4). Os grupos ficam lado a lado quando os cartões cabem com o mínimo cada: os 12 numa linha; senão o Funil numa
 * linha e Saídas + Pagamento na de baixo (7); senão cada grupo na sua grade. Cartões da mesma linha têm a mesma largura.
 */
export const TAMANHOS_DOS_GRUPOS = { funil: 5, saidas: 3, pagamento: 4 } as const;
/** Cartão `medio` ("Conversão das entradas" em duas linhas, "R$" não aparece aqui): 200 px, crescendo com o texto ampliado. */
export const MINIMO_DO_CARTAO = 200;
export const VAO_DOS_CARTOES = 12;
export const VAO_DOS_GRUPOS = 24;

export type ArranjoDosGrupos = 'umaLinha' | 'duasLinhas' | 'empilhado';

/** Largura de uma linha com estes grupos: os cartões no mínimo, os vãos de dentro e os vãos entre os grupos. */
function larguraDaLinha(grupos: readonly number[], minimo: number): number {
  const cartoes = grupos.reduce((a, b) => a + b, 0);
  return cartoes * minimo + (cartoes - grupos.length) * VAO_DOS_CARTOES + (grupos.length - 1) * VAO_DOS_GRUPOS;
}

export function arranjoDosGrupos(largura: number, fatorTexto = 1): ArranjoDosGrupos {
  const minimo = Math.round(MINIMO_DO_CARTAO * fatorTexto);
  const { funil, saidas, pagamento } = TAMANHOS_DOS_GRUPOS;
  if (largura >= larguraDaLinha([funil, saidas, pagamento], minimo)) return 'umaLinha';
  if (largura >= larguraDaLinha([saidas, pagamento], minimo)) return 'duasLinhas';
  return 'empilhado';
}

/** Perdas por motivo, Entradas por origem e Limites dos dados numa linha quando cada um tem ~360 px; senão as duas tabelas lado a lado e os limites embaixo. */
export const LARGURA_ANALISES_EM_UMA_LINHA = 3 * 360 + 2 * 16;
export const analisesEmUmaLinha = (largura: number) => largura >= LARGURA_ANALISES_EM_UMA_LINHA;
