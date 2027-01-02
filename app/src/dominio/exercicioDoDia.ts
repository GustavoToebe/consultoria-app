import type { ExercicioPlano } from '../api/tipos';
import { NOME_DA_TROCA_DESCONHECIDA } from './trocaLivre';
import { semPerfilDoExercicio } from './perfilDeResistencia';

/**
 * "Trocar só hoje" (Lote B, plano `docs/planos/trocar-exercicio.md`, opção A: a troca mora na própria série).
 *
 * O exercício do dia é o do plano com `exercicioId`, `nome` e `videoUrl` da alternativa; `uid`, séries, unidade,
 * modalidade e grupo continuam os do principal (a alternativa herda a prescrição). Como o resto do app lê o exercício
 * da biblioteca por `exercicioId`, recordes, "Anterior" e a última carga do dia trocado saem sozinhos do histórico da
 * alternativa (sem histórico, "—"): nada do principal é emprestado.
 *
 * Sem tabela: depois da primeira série marcada a troca é lida dos registros (o `exercicioId` gravado na série, também
 * os que vieram do servidor); antes dela, só vale o que a tela ainda guarda em `escolhida`.
 */

/** Até 3 alternativas por exercício (a API recusa mais). */
export const MAXIMO_DE_ALTERNATIVAS = 3;

/** O pedaço de um registro (aparelho ou servidor) que a regra usa. */
export interface RegistroDoDia {
  planoVersaoId: string;
  exercicioUid: string;
  exercicioId: string | null;
  data: string;
  concluida: boolean;
}

export interface ContextoDoDia {
  versaoId: string;
  data: string;
  registros: readonly RegistroDoDia[];
  /** Alternativa que o aluno escolheu e ainda não tem série marcada; só vale sem série concluída no dia. */
  escolhida?: string | null;
  /**
   * Troca livre (`dominio/trocaLivre`): nomes guardados no aparelho dos exercícios escolhidos na busca, por `exercicioId`.
   * Valem como mais alternativas (sem vídeo).
   */
  nomesDaTrocaLivre?: Readonly<Record<string, string>>;
}

/** Séries marcadas hoje neste exercício do plano (qualquer `exercicioId`): são elas que fixam o exercício do dia. */
function concluidasDoDia(principal: Pick<ExercicioPlano, 'uid'>, ctx: ContextoDoDia): RegistroDoDia[] {
  return ctx.registros.filter((r) => r.concluida && r.planoVersaoId === ctx.versaoId && r.exercicioUid === principal.uid && r.data === ctx.data);
}

/**
 * O exercício que vale na data: o principal, ou ele com os dados da alternativa. Série concluída decide (a primeira
 * com outro `exercicioId` que não o do principal; só com séries do principal, vale o principal); sem série concluída,
 * vale `escolhida`, se for uma alternativa da lista ou da troca livre. A série com um id que o aparelho não conhece
 * (troca livre feita em outro aparelho) também fixa o dia, com o nome `NOME_DA_TROCA_DESCONHECIDA`: senão as próximas
 * séries iriam para o principal e o dia ficaria dividido em dois exercícios. Principal sem exercício da biblioteca não tem
 * troca livre: um id fora das alternativas é de uma ligação desfeita (item 52), não uma troca.
 */
export function exercicioDoDia(principal: ExercicioPlano, ctx: ContextoDoDia): ExercicioPlano {
  const alternativas = principal.alternativas ?? [];
  const nomes = ctx.nomesDaTrocaLivre ?? {};
  const feitas = concluidasDoDia(principal, ctx);
  const id = feitas.length
    ? feitas.find((r) => r.exercicioId != null && r.exercicioId !== principal.exercicioId
      && (principal.exercicioId != null || alternativas.some((a) => a.exercicioId === r.exercicioId)))?.exercicioId
    : ctx.escolhida;
  if (!id || id === principal.exercicioId) return principal;
  const alternativa = alternativas.find((a) => a.exercicioId === id)
    ?? (nomes[id] ? { exercicioId: id, nome: nomes[id], videoUrl: null } : null)
    ?? (feitas.length ? { exercicioId: id, nome: NOME_DA_TROCA_DESCONHECIDA, videoUrl: null } : null);
  if (!alternativa) return principal;
  // O equipamento é o do exercício principal (copiado da biblioteca na publicação): não vale para a alternativa.
  // O perfil de resistência pedido também é do aparelho do principal, no exercício e nas séries.
  return semPerfilDoExercicio({ ...principal, exercicioId: alternativa.exercicioId, nome: alternativa.nome, videoUrl: alternativa.videoUrl ?? null, equipamento: null });
}

/** O dia está com uma alternativa no lugar do principal? */
export function foiTrocado(principal: Pick<ExercicioPlano, 'exercicioId'>, doDia: Pick<ExercicioPlano, 'exercicioId'>): boolean {
  return doDia.exercicioId !== principal.exercicioId;
}

/**
 * Chave da carga de trabalho do dia (`exercicioUid|data`, a do repositório local); `null` no dia trocado. A base digitada
 * é do principal: não vale para a alternativa e a da alternativa não pode virar a sugestão do principal. Sem chave, não
 * se lê nem se grava, e a sugestão da alternativa parte da última carga dela (por `exercicioId`) ou fica sem base.
 */
export function chaveDaBaseDoDia(principal: Pick<ExercicioPlano, 'exercicioId'>, doDia: Pick<ExercicioPlano, 'uid' | 'exercicioId'>, data: string): string | null {
  return foiTrocado(principal, doDia) ? null : `${doDia.uid}|${data}`;
}

/**
 * Trocar (ou desfazer a troca) só antes de marcar a primeira série do exercício no dia, e só com alternativa ou com a
 * troca livre (`trocaLivre`: `podeTrocarPorQualquerExercicio`).
 */
export function podeTrocarNoDia(principal: ExercicioPlano, ctx: ContextoDoDia, trocaLivre = false): boolean {
  return ((principal.alternativas?.length ?? 0) > 0 || trocaLivre) && concluidasDoDia(principal, ctx).length === 0;
}
