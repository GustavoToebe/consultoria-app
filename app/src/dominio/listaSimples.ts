import type { Configuracao, ExercicioPlano, Grupo } from '../api/tipos';
import { blocoContinuo, resumoDaLista } from './cardio';
import { linhaDoExercicio } from './inspetorDoTreino';
import { nomeDaCombinacao } from './metodologia';

/**
 * Regras puras da lista única do modo Simples (`docs/planos/modo-simples-lista-unica.md`). Exercício em grupo (superset,
 * circuito…) é uma linha "Avançado" que o Simples nunca desmonta nem reordena: ela não se arrasta e nada solta entre dois
 * membros do mesmo grupo (grupo = linhas seguidas com o mesmo `grupoUid`).
 */

export const linhaDeGrupo = (exercicio: Pick<ExercicioPlano, 'grupoUid'>): boolean => !!exercicio.grupoUid;

export const podeArrastarNoSimples = (exercicio: Pick<ExercicioPlano, 'grupoUid'>): boolean => !linhaDeGrupo(exercicio);

/** "Avançado · Superset" (o nome da combinação na metodologia); só "Avançado" se o grupo sumiu da sessão; nulo fora de grupo. */
export function rotuloDoGrupoSimples(exercicio: Pick<ExercicioPlano, 'grupoUid'>, grupos: readonly Grupo[], config?: Configuracao | null): string | null {
  if (!linhaDeGrupo(exercicio)) return null;
  const grupo = grupos.find((g) => g.uid === exercicio.grupoUid);
  return grupo ? `Avançado · ${nomeDaCombinacao(config, grupo.tecnica)}` : 'Avançado';
}

const mesmoGrupo = (a: ExercicioPlano | undefined, b: ExercicioPlano | undefined) => !!a?.grupoUid && a.grupoUid === b?.grupoUid;

/**
 * Onde a linha `deIndice` pode ficar ao soltar em `paraIndice` (o índice final dela, como na `ListaArrastavel`): fora da
 * lista é ajustado à ponta; nulo quando a linha é de grupo ou cairia entre dois membros do mesmo grupo (antes do primeiro
 * ou depois do último vale).
 */
export function indiceDeDestinoValido(exercicios: readonly ExercicioPlano[], deIndice: number, paraIndice: number): number | null {
  const linha = exercicios[deIndice];
  if (!linha || !podeArrastarNoSimples(linha)) return null;
  const para = Math.min(Math.max(paraIndice, 0), exercicios.length - 1);
  const resto = exercicios.filter((_, i) => i !== deIndice);
  return mesmoGrupo(resto[para - 1], resto[para]) ? null : para;
}

/** A lista com a linha movida; destino inválido ou sem mudança devolve a mesma lista (mesma referência). */
export function moverNoSimples(exercicios: ExercicioPlano[], deIndice: number, paraIndice: number): ExercicioPlano[] {
  const para = indiceDeDestinoValido(exercicios, deIndice, paraIndice);
  if (para === null || para === deIndice) return exercicios;
  const resto = exercicios.filter((_, i) => i !== deIndice);
  return [...resto.slice(0, para), exercicios[deIndice], ...resto.slice(para)];
}

/**
 * A linha que o "ir à pendência" escolhe no Simples (`uids` da pendência): a do exercício; pendência só do grupo (tipo,
 * voltas, descanso do grupo), que o Simples não mostra, a do primeiro membro dele, com o "Editar no Avançado". Nula = nenhuma.
 */
export function linhaDaPendencia(exercicios: readonly ExercicioPlano[], uids: readonly string[]): string | null {
  return (exercicios.find((e) => uids.includes(e.uid)) ?? exercicios.find((e) => !!e.grupoUid && uids.includes(e.grupoUid)))?.uid ?? null;
}

/**
 * Resumo curto das séries na linha "Avançado": cardio pelo resumo da lista ("SIT · 6 × 30 s · ~25 min"); força pela linha
 * da lista do Avançado ("5 séries · 2 Aquec., 3 WS · Rest pause · 90 s"); sem séries, "Sem séries"/"Sem prescrição".
 */
export function resumoDaLinhaAvancada(exercicio: ExercicioPlano, config: Configuracao | null | undefined): string {
  if (exercicio.modalidade === 'CARDIO' && exercicio.series.length) return resumoDaLista(exercicio.series.map((s) => s.cardio ?? blocoContinuo()));
  return linhaDoExercicio(exercicio, config ?? null);
}
