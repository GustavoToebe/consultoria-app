import type { DadosRegistro, RegistroLocal } from '../offline/repositorioLocal';

/** Identifica o treino (versão do plano, sessão e dia). */
export interface TreinoDoDia {
  planoVersaoId: string;
  sessaoUid: string;
  data: string;
}

/**
 * "Descartar treino" (D5/D1): as séries do dia dessa sessão que estão marcadas (concluídas, ou com alguma etapa feita)
 * voltam a não feitas, sem carga nem repetições. É o "apagar" que funciona offline: o registro vai de novo ao servidor
 * com `concluida: false` e `alteradoNoAparelhoEm` novo. A API exige a lista de etapas (vazia) nas séries que se registram
 * por etapa e a proíbe nas demais, por isso `[]` só onde já havia lista.
 */
export function seriesParaDesmarcar(registros: readonly RegistroLocal[], treino: TreinoDoDia): DadosRegistro[] {
  return registros
    .filter(
      (r) =>
        r.planoVersaoId === treino.planoVersaoId &&
        r.sessaoUid === treino.sessaoUid &&
        r.data === treino.data &&
        (r.concluida || !!r.etapas?.some((e) => e.situacao === 'FEITA')),
    )
    .map((r) => ({
      planoVersaoId: r.planoVersaoId,
      sessaoUid: r.sessaoUid,
      exercicioUid: r.exercicioUid,
      serieUid: r.serieUid,
      exercicioId: r.exercicioId,
      trabalho: r.trabalho,
      data: r.data,
      carga: null,
      repeticoes: null,
      concluida: false,
      observacao: r.observacao,
      etapas: r.etapas ? [] : null,
      referenciaCarga: null,
      referenciaOrigem: null,
    }));
}
