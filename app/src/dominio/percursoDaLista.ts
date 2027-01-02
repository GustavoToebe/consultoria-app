/**
 * O caminho de quem abriu a ficha pela lista de alunos (01/01/2027, `docs/planos/menos-cliques.md`): a ordem que estava na tela e o
 * pedido que a trouxe (busca e filtros), para "Aluno anterior" e "Próximo aluno" andarem na mesma lista. Só ids: o nome não entra.
 * Funções puras; quem guarda (em memória) é `ui/percursoDaLista`.
 */
export interface PercursoDaLista {
  busca: string;
  filtros: readonly [string, string][];
  /** A lista estava em grupos (Para revisar, Atrasados...): a página vizinha vem na mesma arrumação. */
  agrupada: boolean;
  /** A página aberta (0 = a primeira), o tamanho dela e o total da lista inteira. */
  pagina: number;
  tamanho: number;
  total: number;
  /** Os alunos da página, na ordem da tela. */
  ids: readonly string[];
  /** O aluno aberto: as setas só valem na ficha dele. */
  atual: string;
  /** Chegou por uma das setas: o foco volta para ela. */
  veioPor?: Passo;
}

export type Passo = -1 | 1;

/** O vizinho está na página guardada (`id`), noutra (`pagina`, a buscar) ou não existe (`null`). */
export type Vizinho = { id: string } | { pagina: number } | null;

export function vizinhoNoPercurso(p: PercursoDaLista, passo: Passo): Vizinho {
  const i = p.ids.indexOf(p.atual);
  if (i < 0) return null;
  const id = p.ids[i + passo];
  if (id) return { id };
  const pagina = p.pagina + passo;
  return pagina >= 0 && pagina * p.tamanho < p.total ? { pagina } : null;
}

/** "3 de 34": o lugar do aluno na lista inteira. `null` quando ele não está no percurso ou é o único. */
export function lugarNoPercurso(p: PercursoDaLista): { numero: number; total: number } | null {
  const i = p.ids.indexOf(p.atual);
  return i < 0 || p.total < 2 ? null : { numero: p.pagina * p.tamanho + i + 1, total: p.total };
}

/** Passa para a página vizinha: indo, o primeiro dela; voltando, o último. `null` se ela veio vazia (a lista mudou). */
export function entrarNaPagina(p: PercursoDaLista, passo: Passo, pagina: { ids: readonly string[]; total: number }): PercursoDaLista | null {
  const atual = passo === 1 ? pagina.ids[0] : pagina.ids[pagina.ids.length - 1];
  return atual ? { ...p, pagina: p.pagina + passo, total: pagina.total, ids: pagina.ids, atual, veioPor: passo } : null;
}
