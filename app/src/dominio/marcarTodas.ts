import type { ExercicioPlano, Serie } from '../api/tipos';
import type { MontagemDoAparelho } from './aparelho';
import { etapasDaSerie } from './etapas';
import { gravacaoDaPreenchida } from './marcarSerie';
import { cargaIlegivel } from './modoDeCarga';
import { foraDoLimite } from './preenchidas';
import type { ValoresDoRascunho } from './rascunhoDaSerie';
import type { CargaExtra } from './unidadeDeCarga';

/**
 * "Marcar todas" (`docs/planos/digitou-salvou.md`): o ✓ de uma vez nas séries por fazer do exercício, só com o que o ALUNO
 * digitou. Ao contrário do ✓ de uma série, a sugestão apagada no campo não entra: sem número, a série fica feita sem carga
 * e sem repetições. Ficam de fora a já feita, o aquecimento e o feeder (anotar é opcional), a série com etapas, o cardio e a
 * de número inválido, que não é o que o aluno escreveu.
 */
export interface SerieParaMarcar {
  serieUid: string;
  dados: {
    carga: number | null; repeticoes: number | null; concluida: true; placas: number | null; pesoDaPlacaKg: number | null;
    cargaExtra: CargaExtra | null; montagem: MontagemDoAparelho | null;
  };
}

/** O que vale do rascunho ou do registro desmarcado. */
export type Digitado = Pick<ValoresDoRascunho, 'carga' | 'repeticoes' | 'placas' | 'cargaExtra' | 'montagem' | 'invalido'>;

export function seriesParaMarcarTodas(exercicio: ExercicioPlano, o: {
  registroDe: (serieUid: string) => (Digitado & { concluida: boolean }) | undefined;
  rascunhoDe: (serieUid: string) => Digitado | null;
  guia: (serie: Serie) => boolean;
  emPlacas: boolean;
  pesoDaPlacaKg: number | null;
}): SerieParaMarcar[] {
  if (exercicio.modalidade === 'CARDIO') return [];
  return exercicio.series.flatMap((s) => {
    const registro = o.registroDe(s.uid);
    if (registro?.concluida || s.cardio || o.guia(s) || etapasDaSerie(s)) return [];
    const v: Digitado | undefined = o.rascunhoDe(s.uid) ?? registro;
    if (v && (v.invalido || foraDoLimite(v))) return [];
    const peso = exercicio.unidade === 'nenhuma' || cargaIlegivel(s.carga)
      ? { carga: null, cargaExtra: null, placas: null, pesoDaPlacaKg: null }
      : gravacaoDaPreenchida(v?.carga ?? null, v?.placas, o.emPlacas, o.pesoDaPlacaKg, v?.cargaExtra ?? null);
    const repeticoes = (v?.repeticoes ?? 0) > 0 ? v!.repeticoes : null;
    return [{ serieUid: s.uid, dados: { ...peso, repeticoes, montagem: v?.montagem ?? null, concluida: true as const } }];
  });
}
