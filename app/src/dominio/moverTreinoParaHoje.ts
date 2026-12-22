import type { DadosRegistro, RegistroLocal } from '../offline/repositorioLocal';
import { seriesParaDesmarcar, type TreinoDoDia } from './descartarTreino';

/** O registro tem série feita (marcada, ou com etapa feita): é o que o "Mover para hoje" leva. */
const feito = (r: RegistroLocal) => r.concluida || !!r.etapas?.some((e) => e.situacao === 'FEITA');

/**
 * "Mover para hoje" (hotfix de 17/12): o treino marcado em data futura passa para hoje com todas as séries. Na API a chave
 * do registro inclui a data, então mover é desmarcar a série na data velha (mesmo `concluida: false` do descartar) e marcar
 * a mesma série hoje com os mesmos valores. Série que já está feita hoje não é sobrescrita (vale o que o aluno fez hoje),
 * mas sai da data futura do mesmo jeito. `inicioEm` = a primeira série movida, para a duração não ficar "—".
 */
export function registrosParaMoverParaHoje(
  registros: readonly RegistroLocal[],
  treino: TreinoDoDia,
  hoje: string,
): { desmarcar: DadosRegistro[]; novos: DadosRegistro[]; inicioEm: string | null } {
  const daData = registros.filter((r) => r.planoVersaoId === treino.planoVersaoId && r.sessaoUid === treino.sessaoUid && r.data === treino.data && feito(r));
  const jaHoje = new Set(registros.filter((r) => r.planoVersaoId === treino.planoVersaoId && r.data === hoje && feito(r)).map((r) => r.serieUid));
  const novos = daData.filter((r) => !jaHoje.has(r.serieUid)).map((r): DadosRegistro => ({
    planoVersaoId: r.planoVersaoId, sessaoUid: r.sessaoUid, exercicioUid: r.exercicioUid, serieUid: r.serieUid, exercicioId: r.exercicioId,
    trabalho: r.trabalho, data: hoje, carga: r.carga, repeticoes: r.repeticoes, concluida: r.concluida, observacao: r.observacao,
    etapas: r.etapas, referenciaCarga: r.referenciaCarga, referenciaOrigem: r.referenciaOrigem, placas: r.placas ?? null, pesoDaPlacaKg: r.pesoDaPlacaKg ?? null, cargaExtra: r.cargaExtra ?? null, montagem: r.montagem ?? null,
  }));
  const instantes = daData.map((r) => r.alteradoEm).sort();
  return { desmarcar: seriesParaDesmarcar(registros, treino), novos, inicioEm: instantes[0] ?? null };
}

/** Datas futuras desta divisão (neste plano) com série feita, da mais próxima: o aviso "Mover para hoje" abre pela primeira. */
export function datasFuturasComRegistro(registros: readonly RegistroLocal[], planoVersaoId: string, sessaoUid: string, hoje: string): string[] {
  return [...new Set(registros.filter((r) => r.planoVersaoId === planoVersaoId && r.sessaoUid === sessaoUid && r.data > hoje && feito(r)).map((r) => r.data))].sort();
}
