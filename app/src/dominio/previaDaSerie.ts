import type { Configuracao, Serie } from '../api/tipos';
import { papelDe } from './metodologia';

/**
 * A carga fixa (kg) da primeira série de papel TRABALHO do exercício; sem ela, `null`. Só no editor (a estimativa do kg na
 * linha da carga, `CargaERirDaSerie`): no app do aluno a carga fixa NÃO é base do "% da WS" (`cargas.ts`; teste "WS de
 * 12 kg seguida de Back off" em `cargaFixaERirPorSerie.test.ts`). A prévia por série que também a usava saiu em 01/12 (D7):
 * o "Ver como o aluno" do cabeçalho mostra as séries como o aluno as vê.
 */
export function wsDeReferenciaKg(series: readonly Serie[], config: Configuracao): number | null {
  const ws = series.find((s) => papelDe(config, s.tipo) === 'TRABALHO' && s.carga?.modo === 'CARGA_FIXA' && s.carga.valorKg != null);
  return ws?.carga?.valorKg ?? null;
}
