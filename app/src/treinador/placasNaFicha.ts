import type { PlacasDoExercicio, SerieFeita } from '../api/tipos';
import { erroDoPesoDaPlaca, foiEmPlacas, PESO_PADRAO_DA_PLACA_KG, textoDoPesoDaPlaca } from '../dominio/cargaEmPlacas';
import { textoDaCarga } from '../dominio/unidadeDeCarga';

/**
 * Placas na ficha do treinador (`docs/planos/placas-no-aluno.md`, D6 e D8): a carga do registro em placas aparece como
 * "6 placas (≈ 30 kg, estimado)", com o peso da placa daquele registro. Nada aqui divide kg pelo peso da placa: as placas
 * só aparecem quando o registro as guardou. Volume, gráfico e comparações seguem em kg. Regras puras.
 */

/** Explica o kg estimado do exercício em placas (o gráfico e o resumo seguem em kg). */
export const NOTA_EM_PLACAS = 'Registrado em placas: os kg são estimados pelo peso da placa.';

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
