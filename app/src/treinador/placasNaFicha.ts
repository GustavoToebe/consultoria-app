import type { DiaDeTreino, PlacasDoExercicio, ProgressoPonto, SerieFeita } from '../api/tipos';
import { erroDoPesoDaPlaca, foiEmPlacas, PESO_PADRAO_DA_PLACA_KG, textoDoPesoDaPlaca, textoDoRegistro } from '../dominio/cargaEmPlacas';
import { SEM_DADO } from '../dominio/formatos';
import { textoDaCarga, type UnidadeDeCarga } from '../dominio/unidadeDeCarga';

/**
 * Placas na ficha do treinador (`docs/planos/placas-no-aluno.md`, D6 e D8): a carga do registro em placas aparece como
 * "6 placas (≈ 30 kg, estimado)", com o peso da placa daquele registro. Nada aqui divide kg pelo peso da placa: as placas
 * só aparecem quando o registro as guardou. Volume, gráfico e comparações seguem em kg. Regras puras.
 */

/** Explica o kg estimado do exercício em placas (o gráfico e o resumo seguem em kg). */
export const NOTA_EM_PLACAS = 'Registrado em placas: os kg são estimados pelo peso da placa.';

/** As séries de trabalho do exercício, por data, do histórico que o cartão do progresso já carregou. */
export function seriesDeTrabalhoPorData(dias: readonly DiaDeTreino[], exercicioId: string): Map<string, SerieFeita[]> {
  const mapa = new Map<string, SerieFeita[]>();
  for (const d of dias) for (const s of d.sessoes) for (const e of s.exercicios) {
    if (e.exercicioId !== exercicioId) continue;
    const trabalho = e.series.filter((x) => x.trabalho);
    if (trabalho.length) mapa.set(d.data, [...(mapa.get(d.data) ?? []), ...trabalho]);
  }
  return mapa;
}

/** Alguma série de trabalho do exercício foi registrada em placas. */
export function temRegistroEmPlacas(porData: ReadonlyMap<string, readonly SerieFeita[]>): boolean {
  for (const series of porData.values()) if (series.some(foiEmPlacas)) return true;
  return false;
}

/**
 * A carga da data no progresso: a série que deu a maior carga, no texto do treinador ("6 placas (≈ 30 kg, estimado)" ou
 * "62,5 kg"). Sem casar a série (data fora do histórico carregado) mas com placas no dia: "≈ 30 kg, estimado"; sem placas, kg.
 */
export function textoDaCargaNoProgresso(p: Pick<ProgressoPonto, 'maiorCargaTrabalho'>, doDia: readonly SerieFeita[] | undefined, unidade: UnidadeDeCarga): string {
  if (p.maiorCargaTrabalho === null) return SEM_DADO;
  const maior = doDia?.find((s) => s.carga === p.maiorCargaTrabalho);
  if (maior) return textoDoRegistro(maior, unidade, 'treinador');
  if (doDia?.some(foiEmPlacas)) return `≈ ${textoDaCarga(p.maiorCargaTrabalho, unidade)}, estimado`;
  return textoDaCarga(p.maiorCargaTrabalho, unidade);
}

/**
 * O peso da placa usado nos registros em placas ("placa de 5 kg", ou os vários, sem repetir); `null` sem placas. Sempre em kg:
 * é a medida da máquina informada em kg, a mesma da linha "Peso da placa" e da folha.
 */
export function pesosDasPlacas(series: readonly SerieFeita[]): string | null {
  const pesos = [...new Set(series.filter(foiEmPlacas).map((s) => s.pesoDaPlacaKg as number))];
  return pesos.length ? pesos.map((p) => textoDoPesoDaPlaca(p, 'kg')).join(', ') : null;
}

/** A linha do peso da placa só existe para exercício em placas ou com peso já informado para o aluno. */
export function mostraPesoDaPlaca(p: PlacasDoExercicio | null | undefined): p is PlacasDoExercicio {
  return !!p && (p.emPlacas || p.pesoDaPlacaKg != null);
}

/** Por que o "Salvar" da folha do peso está desabilitado; `null` = pode salvar. */
export function motivoDoSalvarPeso(peso: number | null, salvo: number | null): string | null {
  return erroDoPesoDaPlaca(peso) ?? (peso === salvo ? 'O peso é o mesmo de agora.' : null);
}

/** "Peso da placa: 5 kg" ou "Sem peso informado: conta 5 kg" (em kg, a unidade dos limites). */
export function textoDoPesoDaPlacaAtual(p: Pick<PlacasDoExercicio, 'pesoDaPlacaKg'>): string {
  return p.pesoDaPlacaKg == null
    ? `Sem peso informado: conta ${textoDaCarga(PESO_PADRAO_DA_PLACA_KG, 'kg')}`
    : `Peso da placa: ${textoDaCarga(p.pesoDaPlacaKg, 'kg')}`;
}
