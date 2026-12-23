import type { Configuracao, ConteudoTreino, Serie, Sessao } from '../api/tipos';
import { papelDe } from './metodologia';

/**
 * Aquecimento só leva tipo, repetições, carga e observação: descanso, técnica e esforço (RIR ou RPE) são recusados, na tela
 * e ao publicar (decisão de 23/12). Espelho de `Serie.problemasDoAquecimento` da API. O que foi gravado antes da regra abre
 * como está, com o erro no campo e o "Limpar aquecimentos"; copiado ou reaproveitado, já vem limpo.
 */

/** Quais campos a série aberta mostra além de tipo, repetições, carga e observação. */
export interface CamposDaSerieAberta {
  tecnica: boolean;
  descanso: boolean;
  esforco: boolean;
}

const TODOS: CamposDaSerieAberta = { tecnica: true, descanso: true, esforco: true };

/** No aquecimento, só o que já está gravado aparece, para poder ser apagado. */
export function camposDaSerieAberta(series: readonly Serie[], config: Configuracao | null | undefined): CamposDaSerieAberta {
  if (papelDe(config, series[0]?.tipo) !== 'AQUECIMENTO') return TODOS;
  return {
    tecnica: series.some((s) => s.tecnica != null),
    descanso: series.some((s) => s.descansoSegundos != null),
    esforco: series.some((s) => s.esforco?.rir != null || s.esforco?.rpe != null),
  };
}

/** O que a série de aquecimento não leva, por campo, com a frase do erro; vazio = não é aquecimento ou está certa. */
export function problemasDoAquecimento(s: Serie, config: Configuracao | null | undefined): Record<string, string> {
  const p: Record<string, string> = {};
  if (papelDe(config, s.tipo) !== 'AQUECIMENTO') return p;
  if (s.descansoSegundos != null && s.descansoSegundos > 0) p.descansoSegundos = 'Aquecimento não leva descanso. Limpe o campo.';
  if (s.tecnica != null) p.tecnica = 'Aquecimento não leva técnica. Escolha “Nenhuma”.';
  if (s.esforco?.rir != null || s.esforco?.rpe != null) {
    p[s.esforco.rir != null ? 'esforco.rir' : 'esforco.rpe'] = 'Aquecimento não leva esforço (RIR ou RPE). Limpe o campo.';
  }
  return p;
}

const foraDaRegra = (s: Serie, config: Configuracao | null | undefined) => Object.keys(problemasDoAquecimento(s, config)).length > 0;

/** Quantas séries de aquecimento têm algo a limpar. */
export function aquecimentosParaLimpar(series: readonly Serie[], config: Configuracao | null | undefined): number {
  return series.filter((s) => foraDaRegra(s, config)).length;
}

/** As séries com o aquecimento limpo; sem nada a limpar, a mesma lista (não vira alteração no histórico). */
export function limparAquecimento(series: Serie[], config: Configuracao | null | undefined): Serie[] {
  if (aquecimentosParaLimpar(series, config) === 0) return series;
  return series.map((s) => (foraDaRegra(s, config) ? { ...s, descansoSegundos: null, tecnica: null, esforco: null } : s));
}

/** O mesmo em todas as sessões. */
export function limparAquecimentoDasSessoes(sessoes: Sessao[], config: Configuracao | null | undefined): Sessao[] {
  return sessoes.map((s) => ({ ...s, exercicios: s.exercicios.map((e) => ({ ...e, series: limparAquecimento(e.series, config) })) }));
}

/** O plano inteiro (todas as semanas). */
export function limparAquecimentoDoTreino(c: ConteudoTreino, config: Configuracao | null | undefined): ConteudoTreino {
  return {
    ...c,
    sessoes: limparAquecimentoDasSessoes(c.sessoes, config),
    ...(c.semanas ? { semanas: c.semanas.map((w) => ({ ...w, sessoes: limparAquecimentoDasSessoes(w.sessoes, config) })) } : {}),
  };
}
