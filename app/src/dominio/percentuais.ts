import type { Carga } from '../api/tipos';
import { numeroParaTela } from './formatos';
import { numeroDaCarga, type UnidadeDeCarga } from './unidadeDeCarga';

/**
 * Formatador único dos percentuais da série: o editor (`descreverGrupo`, `previaDoGrupo`), o PDF e a meta do aluno
 * (`metaDaSerie`) importam daqui, para a mesma faixa ter o mesmo texto em todo lugar. Só texto: nenhum valor gravado
 * muda. O percentual é sempre da carga de trabalho, nunca do 1RM.
 */

export interface FaixaDePercentual {
  min?: number | null;
  max?: number | null;
}

/**
 * Faixa automática do "% acima da série anterior" (`ACIMA_DA_ANTERIOR` sem percentuais e o Top set antigo sem forma de
 * carga), pela modalidade do exercício: máquina 5% a 10%, as outras (e a desconhecida) 1% a 5% (Gustavo, 07/12/2026).
 */
export const FAIXA_ACIMA_DA_ANTERIOR = { maquina: { min: 5, max: 10 }, livre: { min: 1, max: 5 } } as const;

/**
 * "5% a 10% acima da série anterior"; em kg, "acima da série anterior (+2 a 5 kg)" ou "(+2 kg)", na unidade de quem lê;
 * sem faixa, a automática por modalidade (sempre em %).
 */
export function textoAcimaDaAnterior(c: Pick<Carga, 'percentualMin' | 'percentualMax' | 'kgMin' | 'kgMax'>, unidade: UnidadeDeCarga = 'kg'): string {
  if (c.kgMin != null) {
    const max = c.kgMax == null || c.kgMax === c.kgMin ? '' : ` a ${numeroDaCarga(c.kgMax, unidade)}`;
    return `acima da série anterior (+${numeroDaCarga(c.kgMin, unidade)}${max} ${unidade})`;
  }
  const { percentualMin: min, percentualMax: max } = c;
  if (min == null) {
    const { maquina: m, livre: l } = FAIXA_ACIMA_DA_ANTERIOR;
    return `acima da série anterior (máquina ${textoDaFaixa(m.min, m.max)}, livre ${textoDaFaixa(l.min, l.max)})`;
  }
  return `${textoDaFaixa(min, max)} acima da série anterior`;
}

/** "85%" ou "85% a 90%" (o "%" em cada ponta); "—" sem mínimo. */
export function textoDaFaixa(min: number | null | undefined, max: number | null | undefined): string {
  if (min == null) return '—';
  return max == null || max === min ? `${numeroParaTela(min)}%` : `${numeroParaTela(min)}% a ${numeroParaTela(max)}%`;
}

/**
 * As faixas de várias séries na ordem, "50% · 70% · 85% a 90%"; se todas forem iguais, o texto aparece uma vez só
 * ("85% a 90%"), porque o número de séries já está no "3x".
 */
export function textoDosPercentuais(faixas: readonly FaixaDePercentual[]): string {
  const textos = faixas.map((f) => textoDaFaixa(f.min, f.max));
  if (textos.length === 0) return '—';
  return textos.every((t) => t === textos[0]) ? textos[0] : textos.join(' · ');
}
