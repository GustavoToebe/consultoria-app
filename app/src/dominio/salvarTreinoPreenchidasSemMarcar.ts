import type { ExercicioPlano, Serie } from '../api/tipos';
import { etapasDaSerie } from './etapas';

/**
 * Séries com carga e repetições digitadas que ficaram sem o ✓ (F3, "Salvar treino"): antes de salvar, a tela pergunta se
 * as marca. O valor vem do registro não concluído (desmarcado) ou do rascunho do aparelho (`dominio/rascunhoDaSerie`).
 * Ficam de fora o cardio, as séries com etapas (a API exige a lista de etapas, que o rascunho não tem) e as já feitas.
 * Exercício sem carga (`unidade: 'nenhuma'`) só precisa das repetições; a série que dispensa carga (feeder e aquecimento,
 * `dispensaCarga`) também, e entra com carga nula (o mesmo ✓ de `marcarSerie`).
 */

export interface ValoresDaSerie {
  carga: number | null;
  repeticoes: number | null;
}

export interface SeriePreenchida {
  exercicio: ExercicioPlano;
  serie: Serie;
  carga: number | null;
  repeticoes: number;
}

/** `exercicios`: os do dia (a alternativa no lugar do principal, se trocado), na ordem da sessão. */
export function preenchidasSemMarcar(
  exercicios: readonly ExercicioPlano[],
  registroDe: (serieUid: string) => (ValoresDaSerie & { concluida: boolean }) | undefined,
  rascunhoDe: (exercicio: ExercicioPlano, serieUid: string) => ValoresDaSerie | null,
  dispensaCarga: (serie: Serie) => boolean = () => false,
): SeriePreenchida[] {
  const saida: SeriePreenchida[] = [];
  for (const e of exercicios) {
    if (e.modalidade === 'CARDIO') continue;
    const semCarga = e.unidade === 'nenhuma';
    for (const s of e.series) {
      if (s.cardio || etapasDaSerie(s) !== null) continue;
      const r = registroDe(s.uid);
      if (r?.concluida) continue;
      const v = r ?? rascunhoDe(e, s.uid);
      if (!v || v.repeticoes == null || !(v.repeticoes > 0)) continue;
      if (v.carga == null && !semCarga && !dispensaCarga(s)) continue;
      saida.push({ exercicio: e, serie: s, carga: semCarga ? null : v.carga, repeticoes: v.repeticoes });
    }
  }
  return saida;
}

/** "3 séries preenchidas não foram marcadas. Marcar como feitas?" (singular com 1). */
export function perguntaDasPreenchidas(n: number): string {
  return n === 1
    ? '1 série preenchida não foi marcada. Marcar como feita?'
    : `${n} séries preenchidas não foram marcadas. Marcar como feitas?`;
}
