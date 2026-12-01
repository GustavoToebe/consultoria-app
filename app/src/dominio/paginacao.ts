/**
 * Paginação de lista que já veio inteira da API (T-006, 01/12: as listas do Planejamento têm dezenas de itens e as rotas
 * devolvem tudo). Regras sem tela; a peça é `ui/Paginacao`. Página começa em 1; com uma página só a peça não aparece.
 */

/** Itens por página, fixo em todas as listas paginadas no app. */
export const TAMANHO_DA_PAGINA = 20;

export interface Pagina {
  /** Página pedida corrigida para 1..totalDePaginas. */
  pagina: number;
  totalDePaginas: number;
  /** Índices da fatia (`itens.slice(inicio, fim)`). */
  inicio: number;
  fim: number;
  /** "de"–"ate" de "21–40 de 47" (1-based; 0–0 com a lista vazia). */
  de: number;
  ate: number;
  total: number;
}

const inteiroPositivo = (n: number) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

/** Conta das páginas: total 0 ou até um tamanho = 1 página; página fora do intervalo, negativa ou NaN vai à ponta mais próxima. */
export function paginar(total: number, pagina: number, tamanho = TAMANHO_DA_PAGINA): Pagina {
  const t = inteiroPositivo(total);
  const porPagina = inteiroPositivo(tamanho) || TAMANHO_DA_PAGINA;
  const totalDePaginas = Math.max(1, Math.ceil(t / porPagina));
  const atual = Math.min(Math.max(1, Number.isFinite(pagina) ? Math.floor(pagina) : 1), totalDePaginas);
  const inicio = (atual - 1) * porPagina;
  const fim = Math.min(inicio + porPagina, t);
  return { pagina: atual, totalDePaginas, inicio, fim, de: t ? inicio + 1 : 0, ate: fim, total: t };
}

/** Os itens da página (corrigida como em `paginar`). */
export function fatiar<T>(itens: readonly T[], pagina: number, tamanho = TAMANHO_DA_PAGINA): T[] {
  const { inicio, fim } = paginar(itens.length, pagina, tamanho);
  return itens.slice(inicio, fim);
}

/**
 * Lista agrupada paginada pelos ITENS, na ordem dos grupos: a fatia `inicio..fim` da lista plana, reagrupada. Grupo sem
 * item na página some; grupo que atravessa a página aparece nas duas, com `total` = quantos itens ele tem ao todo.
 */
export function fatiarGrupos<T, G extends { itens: readonly T[] }>(grupos: readonly G[], { inicio, fim }: Pick<Pagina, 'inicio' | 'fim'>): (G & { total: number })[] {
  const resultado: (G & { total: number })[] = [];
  let antes = 0;
  for (const g of grupos) {
    const de = Math.max(inicio - antes, 0);
    const ate = Math.min(fim - antes, g.itens.length);
    if (ate > de) resultado.push({ ...g, itens: g.itens.slice(de, ate), total: g.itens.length });
    antes += g.itens.length;
  }
  return resultado;
}

export type ItemDaPaginacao = number | 'reticencias';

/**
 * Números mostrados na peça, sempre no máximo 7 posições: até 7 páginas, todas; senão a primeira, a última, a atual e as
 * vizinhas, com reticências no buraco (1 … 4 5 6 … 12; perto das pontas, 1 2 3 4 5 … 12).
 */
export function paginasVisiveis(pagina: number, totalDePaginas: number): ItemDaPaginacao[] {
  const total = Math.max(1, inteiroPositivo(totalDePaginas));
  const atual = Math.min(Math.max(1, Number.isFinite(pagina) ? Math.floor(pagina) : 1), total);
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (atual <= 4) return [1, 2, 3, 4, 5, 'reticencias', total];
  if (atual >= total - 3) return [1, 'reticencias', total - 4, total - 3, total - 2, total - 1, total];
  return [1, 'reticencias', atual - 1, atual, atual + 1, 'reticencias', total];
}

/** `?pagina=` do endereço: só inteiro ≥ 1 escrito em dígitos vale; o resto (vazio, "0", "-2", "1.5", "abc") é a página 1. */
export function paginaDoEndereco(parametro: string | string[] | undefined): number {
  const valor = Array.isArray(parametro) ? parametro[0] : parametro;
  const n = valor && /^\d+$/.test(valor) ? Number(valor) : 0;
  return n >= 1 && Number.isSafeInteger(n) ? n : 1;
}

/** "21–40 de 47". */
export const textoDoIntervalo = ({ de, ate, total }: Pick<Pagina, 'de' | 'ate' | 'total'>) => `${de}–${ate} de ${total}`;

/** "Página 2 de 3". */
export const textoDaPagina = ({ pagina, totalDePaginas }: Pick<Pagina, 'pagina' | 'totalDePaginas'>) => `Página ${pagina} de ${totalDePaginas}`;
