import type { ExercicioPlano, Serie } from '../api/tipos';
import { etapasDaSerie } from './etapas';

/**
 * Séries com número digitado que ainda não viraram registro (F3, "Salvar treino"): antes de salvar, a tela pergunta se as
 * marca. A completa já se salva sozinha (28/12, `dominio/preenchidas`); aqui sobram as desmarcadas, as que têm só o peso (ficam
 * sem repetições) e as que têm só as repetições num exercício com carga (ficam sem peso): nada é completado pela sugestão.
 * Vale o rascunho e, sem ele, o registro desmarcado. Ficam de fora o cardio, as séries com etapas, as já feitas, as com texto
 * que não é número e o aquecimento ou feeder só com o peso (anotar é opcional, `dispensaCarga`).
 */

export interface ValoresDaSerie {
  carga: number | null;
  repeticoes: number | null;
  invalido?: boolean;
}

export interface SeriePreenchida {
  exercicio: ExercicioPlano;
  serie: Serie;
  carga: number | null;
  repeticoes: number | null;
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
      const v = rascunhoDe(e, s.uid) ?? r;
      if (!v || v.invalido) continue;
      const carga = semCarga ? null : v.carga;
      const repeticoes = (v.repeticoes ?? 0) > 0 ? v.repeticoes : null;
      if (repeticoes === null && (carga === null || dispensaCarga(s))) continue;
      saida.push({ exercicio: e, serie: s, carga, repeticoes });
    }
  }
  return saida;
}

/** "3 séries preenchidas não foram marcadas. 1 tem só o peso e fica sem repetições. Marcar como feitas?" (singular com 1). */
export function perguntaDasPreenchidas(series: readonly Pick<SeriePreenchida, 'exercicio' | 'carga' | 'repeticoes'>[], semCargaExigida: (s: number) => boolean = () => false): string {
  const n = series.length;
  const soPeso = series.filter((s) => s.repeticoes === null).length;
  const semPeso = series.filter((s, i) => s.carga === null && s.exercicio.unidade !== 'nenhuma' && !semCargaExigida(i)).length;
  return [
    n === 1 ? '1 série preenchida não foi marcada.' : `${n} séries preenchidas não foram marcadas.`,
    soPeso ? `${soPeso} ${soPeso === 1 ? 'tem só o peso e fica' : 'têm só o peso e ficam'} sem repetições.` : null,
    semPeso ? `${semPeso} ${semPeso === 1 ? 'não tem peso e fica' : 'não têm peso e ficam'} sem carga.` : null,
    n === 1 ? 'Marcar como feita?' : 'Marcar como feitas?',
  ].filter(Boolean).join(' ');
}
