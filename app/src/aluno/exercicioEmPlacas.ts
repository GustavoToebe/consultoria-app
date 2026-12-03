import type { ExercicioPlano } from '../api/tipos';
import { podeRegistrarEmPlacas } from '../dominio/cargaEmPlacas';
import { etapasDaSerie } from '../dominio/etapas';
import { cargaIlegivel } from '../dominio/modoDeCarga';
import { ehExercicioDeCardio } from './serieDoAluno';

/**
 * O exercício pode ser registrado em placas (D5, D7 e D20): máquina da biblioteca, com peso e com alguma série sem etapas e
 * de carga legível. Uma regra só, a da tela do exercício e a do cartão da lista do dia (a escolha do aluno é outra coisa).
 */
export function exercicioPodeEmPlacas(e: ExercicioPlano): boolean {
  const semCarga = e.unidade === 'nenhuma';
  const cardio = ehExercicioDeCardio(e);
  const ilegivel = (s: ExercicioPlano['series'][number]) => !semCarga && !cardio && cargaIlegivel(s.carga);
  return !cardio && podeRegistrarEmPlacas({
    exercicioId: e.exercicioId, modalidade: e.modalidade, comEtapas: e.series.every((s) => !!etapasDaSerie(s) || ilegivel(s)), semCarga,
  });
}
