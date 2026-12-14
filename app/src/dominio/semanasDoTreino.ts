import type { ConteudoTreino, Sessao } from '../api/tipos';

/**
 * Treino separado por semanas (docs/planos/treino-semanas-14-12.md). Com uma semana só, as sessões ficam em `sessoes` e
 * não há `semanas`; com 2 a 8, cada semana leva as suas em `semanas[i].sessoes` e `sessoes` fica vazia (a API recusa as
 * duas juntas). O editor e o aluno trabalham numa semana por vez pela vista `daSemana` (um conteúdo de uma semana só, que
 * o resto do código já sabe ler) e o editor grava de volta com `comSemana`. Quem lê o plano inteiro usa `todasAsSessoes`.
 * Sem importar o editor (o `metodologia` e o `validacaoDoTreino` leem daqui): copiar a semana mora em `adicionarSemana.ts`.
 */

export const MAXIMO_DE_SEMANAS = 8;

type ComSemanas = Pick<ConteudoTreino, 'sessoes' | 'semanas'>;

/** Quantas semanas o plano tem (1 sem a separação). */
export function quantasSemanas(c: Partial<ComSemanas>): number {
  return Math.max(1, c.semanas?.length ?? 0);
}

/** Todas as sessões, de todas as semanas, na ordem (semana 1 primeiro). */
export function todasAsSessoes(c: Partial<ComSemanas> | null | undefined): Sessao[] {
  if (!c) return [];
  return c.semanas?.length ? c.semanas.flatMap((w) => w.sessoes ?? []) : (c.sessoes ?? []);
}

/** Posição da semana dentro do plano (fora da faixa vira a mais próxima). */
export function semanaValida(c: Partial<ComSemanas>, i: number): number {
  return Math.min(Math.max(0, Math.trunc(i) || 0), quantasSemanas(c) - 1);
}

/** A semana `i` como um conteúdo de uma semana só. Sem semanas, o próprio conteúdo (mesmo objeto). */
export function daSemana<C extends ComSemanas>(c: C, i: number): C {
  if (!c.semanas?.length) return c;
  const { semanas, ...resto } = c;
  return { ...resto, sessoes: semanas[semanaValida(c, i)]?.sessoes ?? [] } as C;
}

/** Grava a vista de uma semana (o que `daSemana` deu, depois de editado) de volta no plano. */
export function comSemana<C extends ComSemanas>(c: C, i: number, vista: C): C {
  if (!c.semanas?.length) return vista;
  const { semanas: _semDaVista, ...resto } = vista;
  const alvo = semanaValida(c, i);
  return { ...resto, sessoes: [], semanas: c.semanas.map((w, k) => (k === alvo ? { sessoes: vista.sessoes } : w)) } as unknown as C;
}

/** O mesmo plano com cada sessão trocada por `f`, na raiz e em todas as semanas. */
export function mapearSessoes<C extends ComSemanas>(c: C, f: (s: Sessao) => Sessao): C {
  return {
    ...c,
    sessoes: (c.sessoes ?? []).map(f),
    ...(c.semanas?.length ? { semanas: c.semanas.map((w) => ({ sessoes: (w.sessoes ?? []).map(f) })) } : {}),
  };
}

/** Tira a semana `i`; sobrando uma só, as sessões dela voltam para a raiz (sem separação). */
export function removerSemana(c: ConteudoTreino, i: number): ConteudoTreino {
  if (!c.semanas?.length) return c;
  const { semanas, ...resto } = c;
  const alvo = semanaValida(c, i);
  const restantes = semanas.filter((_, k) => k !== alvo);
  return restantes.length > 1 ? { ...resto, sessoes: [], semanas: restantes } : { ...resto, sessoes: restantes[0]?.sessoes ?? [] };
}

/** Semana de um caminho do validador (`semanas[2].sessoes[0]…` = 2); caminho sem semana, `null`. */
export function semanaDoCaminho(caminho: string): number | null {
  const m = /^semanas\[(\d+)\]/.exec(caminho);
  return m ? Number(m[1]) : null;
}

/** Semana da primeira sessão que tem (ela, um grupo ou um exercício dela) algum dos uids; nenhuma, `null`. */
export function semanaDoUid(c: ComSemanas, uids: Iterable<string>): number | null {
  if (!c.semanas?.length) return null;
  const procurados = new Set(uids);
  const i = c.semanas.findIndex((w) => (w.sessoes ?? []).some((s) => procurados.has(s.uid)
    || (s.grupos ?? []).some((g) => procurados.has(g.uid))
    || (s.exercicios ?? []).some((e) => procurados.has(e.uid) || (e.series ?? []).some((x) => procurados.has(x.uid)))));
  return i < 0 ? null : i;
}

const DIA_MS = 86_400_000;

/**
 * Semana que o aluno vê ao abrir: blocos de 7 dias desde o início do período (`inicio` do plano, que é o da pasta),
 * recomeçando na Semana 1 depois da última (2 semanas = alterna). Antes do início, sem início ou sem separação, a
 * Semana 1. Datas `AAAA-MM-DD` (o dia de hoje é o de Brasília, de quem chama).
 */
export function semanaSugerida(quantas: number, inicio: string | null | undefined, hoje: string): number {
  if (quantas <= 1 || !inicio || hoje < inicio) return 0;
  const dias = Math.round((Date.parse(`${hoje}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`)) / DIA_MS);
  return Number.isFinite(dias) ? Math.floor(dias / 7) % quantas : 0;
}

/** Rótulo da aba e do PDF. */
export function rotuloDaSemana(i: number): string {
  return `Semana ${i + 1}`;
}
