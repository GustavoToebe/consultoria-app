import type { Configuracao, Serie } from '../api/tipos';
import { papelDe } from './metodologia';

/** Quais campos a série aberta mostra além de tipo, repetições, carga e observação. */
export interface CamposDaSerieAberta {
  tecnica: boolean;
  descanso: boolean;
  esforco: boolean;
}

const TODOS: CamposDaSerieAberta = { tecnica: true, descanso: true, esforco: true };

/**
 * Aquecimento sem técnica, descanso e RIR (R1128-C01, 28/11: "aquecimento é uma série só"): o grupo de papel AQUECIMENTO
 * fica com tipo, repetições, "% da WS · Carga fixa" e observação. Só de apresentação: o que já estiver gravado (série que
 * virou aquecimento, metodologia própria) continua à vista para poder ser apagado, e a API aceita o formato de sempre.
 */
export function camposDaSerieAberta(series: readonly Serie[], config: Configuracao | null | undefined): CamposDaSerieAberta {
  if (papelDe(config, series[0]?.tipo) !== 'AQUECIMENTO') return TODOS;
  return {
    tecnica: series.some((s) => s.tecnica != null),
    // Com técnica gravada (o cluster exige descanso), o descanso fica à vista para poder ser preenchido.
    descanso: series.some((s) => s.descansoSegundos != null || s.tecnica != null),
    esforco: series.some((s) => s.esforco?.rir != null || s.esforco?.rpe != null),
  };
}
