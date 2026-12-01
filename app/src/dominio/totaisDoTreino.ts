import type { Configuracao, EtapaRegistrada, PapelDaSerie } from '../api/tipos';
import { somarVolumes, volumeDaSerie, type Volume } from './etapas';
import { papelDe } from './metodologia';

/**
 * Totais do treino (pedido de 01/12, `docs/planos/volume-so-trabalho.md`): a consultoria escolhe se "Volume" e "Séries"
 * somam TODAS as séries feitas (padrão) ou SÓ AS DE TRABALHO, sem aquecimento e sem preparação (feeder set). Back off,
 * top set, rest pause, cluster, "outro" e série sem papel contam. É a ÚNICA regra das duas somas de volume
 * (`treinoAoVivo.volumeDaSessao`, `relatorio.volumeDoExercicio`) e da contagem de séries marcadas
 * (`treinoAoVivo.seriesMarcadas`). Não é a contagem "x de y séries" (`semana.serieContaNaContagem`), que também tira
 * "outro".
 */

/** O mesmo contrato da API (`totaisContam`). */
export type TotaisContam = 'TODAS' | 'SO_TRABALHO';

/** Aquecimento ou preparação (feeder set). Papel ausente ou desconhecido não é: a série conta. */
export function serieDePreparacao(papel: PapelDaSerie | null | undefined): boolean {
  return papel === 'AQUECIMENTO' || papel === 'PREPARACAO';
}

export function contaNosTotais(papel: PapelDaSerie | null | undefined, opcao: TotaisContam = 'TODAS'): boolean {
  return opcao === 'TODAS' || !serieDePreparacao(papel);
}

/** A série do plano (pelo código do tipo, na metodologia da versão) entra nos totais? Sem metodologia, entra. */
export function serieEntraNosTotais(tipo: string | null | undefined, metodologia: Configuracao | null | undefined, opcao: TotaisContam = 'TODAS'): boolean {
  return opcao === 'TODAS' || contaNosTotais(papelDe(metodologia, tipo), opcao);
}

export const rotuloDeSeries = (opcao: TotaisContam = 'TODAS'): string => (opcao === 'SO_TRABALHO' ? 'Séries de trabalho' : 'Séries');
export const rotuloDeVolume = (opcao: TotaisContam = 'TODAS'): string => (opcao === 'SO_TRABALHO' ? 'Volume de trabalho' : 'Volume');

/** O que a conta lê de um registro da série (o do aparelho ou o do histórico). */
export interface RegistroDaSerie {
  carga: number | null;
  repeticoes: number | null;
  concluida: boolean;
  etapas?: readonly EtapaRegistrada[] | null;
}

/** A série está marcada: com etapas, alguma FEITA (a parcial entra); sem elas, `concluida`. */
export function serieMarcada<R extends RegistroDaSerie>(r: R | undefined): r is R {
  return !!r && (r.etapas ? r.etapas.some((x) => x.situacao === 'FEITA') : r.concluida);
}

/**
 * Volume das séries já escolhidas pelo chamador (com carga e que entram nos totais): carga × repetições das marcadas,
 * etapa por etapa feita; `null` sem nada marcado ou sem número; subtotal se faltou número em alguma parte feita.
 */
export function volumeDasSeries(registros: readonly (RegistroDaSerie | undefined)[]): Volume | null {
  const feitas = registros.filter(serieMarcada);
  if (!feitas.length) return null;
  return somarVolumes(feitas.map((r) => volumeDaSerie(r, false)), feitas.length);
}
