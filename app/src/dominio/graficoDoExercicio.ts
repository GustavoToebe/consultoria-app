import { inteiroComMilhar } from './formatos';
import { textoDaMarca, type ExercicioNaEvolucao, type RegistroDoDia } from './tendenciaDoExercicio';
import { kgParaTela, type UnidadeDeCarga } from './unidadeDeCarga';

/** O detalhe de um exercício da Evolução: o que cada visão [Carga | Reps | Volume] desenha. Regra pura. */
export type MetricaDoExercicio = 'CARGA' | 'REPS' | 'VOLUME';

export interface PontoDaMetrica {
  data: string;
  valor: number;
  /** "35 kg × 12", "12 reps", "1.260 kg". */
  texto: string;
}

const valorDe = (r: RegistroDoDia, m: MetricaDoExercicio) => (m === 'CARGA' ? r.melhor.carga : m === 'REPS' ? r.melhor.repeticoes : r.volume);

/** "1.260 kg": volume com milhar e sem casa. */
export const textoDoVolume = (kg: number | null, unidade: UnidadeDeCarga): string | null =>
  kg === null ? null : `${inteiroComMilhar(Math.round(kgParaTela(kg, unidade) ?? kg))} ${unidade}`;

/** Dia sem o valor (sem carga, repetições não informadas) fica fora da visão, nunca vira zero. */
export function pontosDaMetrica(e: ExercicioNaEvolucao, m: MetricaDoExercicio, unidade: UnidadeDeCarga): PontoDaMetrica[] {
  return e.registros.flatMap((r) => {
    const v = valorDe(r, m);
    if (v === null) return [];
    if (m === 'REPS') return [{ data: r.data, valor: v, texto: `${v} ${v === 1 ? 'rep' : 'reps'}` }];
    const valor = kgParaTela(v, unidade) ?? v;
    return [{ data: r.data, valor, texto: (m === 'CARGA' ? textoDaMarca(r.melhor, unidade) : textoDoVolume(v, unidade)) ?? '' }];
  });
}

/** As três visões, com o motivo quando o exercício não tem o valor. */
export function metricasDoExercicio(e: ExercicioNaEvolucao): { valor: MetricaDoExercicio; rotulo: string; desabilitada: boolean; motivo?: string }[] {
  const tem = (m: MetricaDoExercicio) => e.registros.some((r) => valorDe(r, m) !== null);
  const opcao = (valor: MetricaDoExercicio, rotulo: string, motivo: string) => ({ valor, rotulo, desabilitada: !tem(valor), motivo: tem(valor) ? undefined : motivo });
  return [
    opcao('CARGA', 'Carga', 'Sem carga registrada: o progresso é pelas repetições.'),
    opcao('REPS', 'Reps', 'Sem repetições informadas.'),
    opcao('VOLUME', 'Volume', 'Sem carga registrada: o progresso é pelas repetições.'),
  ];
}

/** A visão que abre: a do jeito do último registro (sem carga, repetições). */
export const metricaInicial = (e: ExercicioNaEvolucao): MetricaDoExercicio =>
  (e.registros[e.registros.length - 1].melhor.carga === null ? 'REPS' : 'CARGA');

/**
 * Onde a pasta mudou, entre o primeiro e o último ponto do gráfico: o início de cada pasta, menos o da que já valia no
 * primeiro registro. Duas no mesmo dia viram uma linha só.
 */
export function mudancasDePasta(pastas: readonly { titulo: string; inicio: string | null }[], datas: readonly string[]): { data: string; rotulo: string }[] {
  if (datas.length < 2) return [];
  const [primeira, ultima] = [datas[0], datas[datas.length - 1]];
  const porData = new Map<string, string>();
  for (const p of pastas) if (p.inicio && p.inicio > primeira && p.inicio <= ultima) porData.set(p.inicio, p.titulo);
  return [...porData].sort(([a], [b]) => a.localeCompare(b)).map(([data, rotulo]) => ({ data, rotulo }));
}
