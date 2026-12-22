/**
 * Rascunho local da série: o que o aluno digitou (carga, repetições e, em placas, as placas) ANTES de marcar o ✓. Vive só no aparelho, num
 * documento próprio do repositório local (`rascunhosDeSerie`), fora da fila de envio: nunca vira registro no servidor.
 * Só o ✓ cria o registro idempotente de sempre (`RepositorioLocal.registrar`), e é nesse momento que o rascunho da série
 * sai. O repositório já é separado por aluno (um banco ou prefixo por usuário), então o aluno não entra na chave.
 *
 * Regra pura: a leitura e a gravação no aparelho ficam em `offline/`. Carga e repetições são dado do aluno: nunca em log.
 */

import { lerMontagem, montagemDaSerie, type MontagemDoAparelho } from './aparelho';
import { lerCargaExtra, type CargaExtra } from './unidadeDeCarga';

export interface RascunhoDaSerie {
  carga: number | null;
  repeticoes: number | null;
  /** Em placas (`dominio/cargaEmPlacas`): as placas digitadas; a `carga` ao lado é a conta em kg (nula se fora da faixa). */
  placas?: number | null;
  /**
   * Carga extra (`dominio/unidadeDeCarga`): base e adicional como digitados, só quando a composição vale; a `carga` ao lado é a
   * soma em kg. Ausente = carga simples.
   */
  cargaExtra?: CargaExtra | null;
  /** Aparelho e anilhas escolhidos antes do ✓ (`dominio/aparelho`); as anilhas só enquanto a carga é o total delas. */
  montagem?: MontagemDoAparelho | null;
  /** Dia (AAAA-MM-DD) da última digitação: o rascunho sai no dia seguinte (`podarRascunhos`). */
  dia: string;
}

/** Por `chaveDoRascunhoDaSerie`. */
export type RascunhosDeSerie = Record<string, RascunhoDaSerie>;

/** Quais valores mudaram; ausente = não mexeu. Tudo nulo apaga o rascunho. */
export type MudancaDoRascunho = { carga?: number | null; repeticoes?: number | null; placas?: number | null; cargaExtra?: CargaExtra | null; montagem?: MontagemDoAparelho | null };

/** O que a tela lê do rascunho de uma série. */
export type ValoresDoRascunho = Pick<RascunhoDaSerie, 'carga' | 'repeticoes' | 'placas' | 'cargaExtra' | 'montagem'>;

/** Onde a série vive: versão do plano, exercício (do plano e o do dia, se trocado), série e a data do treino. */
export interface ReferenciaDaSerie {
  planoVersaoId: string;
  exercicioUid: string;
  /** Exercício da biblioteca do dia: sem ele o peso digitado no principal passaria para a alternativa do "Trocar só hoje". */
  exercicioId: string | null;
  serieUid: string;
  data: string;
}

export const chaveDoRascunhoDaSerie = (r: ReferenciaDaSerie): string =>
  [r.data, r.planoVersaoId, r.exercicioUid, r.exercicioId ?? '', r.serieUid].join('|');

const numeroOuNulo = (v: unknown): number | null | undefined =>
  v === null ? null : typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined;

/**
 * Aplica a mudança: junta ao que já havia, e com carga e repetições nulas o rascunho some. `mudanca` nulo apaga.
 * Devolve outro objeto (o estado da tela troca por identidade).
 */
export function aplicarRascunho(mapa: RascunhosDeSerie, chave: string, mudanca: MudancaDoRascunho | null, hoje: string): RascunhosDeSerie {
  const { [chave]: antes, ...resto } = mapa;
  if (!mudanca) return resto;
  const carga = 'carga' in mudanca ? (mudanca.carga ?? null) : (antes?.carga ?? null);
  const repeticoes = 'repeticoes' in mudanca ? (mudanca.repeticoes ?? null) : (antes?.repeticoes ?? null);
  const placas = 'placas' in mudanca ? (mudanca.placas ?? null) : (antes?.placas ?? null);
  // Mexer na carga sem dizer a composição desfaz a carga extra: a soma guardada deixaria de bater com ela.
  const cargaExtra = 'cargaExtra' in mudanca ? (mudanca.cargaExtra ?? null) : 'carga' in mudanca ? null : (antes?.cargaExtra ?? null);
  const guardada = 'montagem' in mudanca ? (mudanca.montagem ?? null) : (antes?.montagem ?? null);
  const montagem = montagemDaSerie(guardada, { carga, semAnilhas: placas !== null || cargaExtra !== null });
  if (carga === null && repeticoes === null && placas === null && montagem === null) return resto;
  return { ...resto, [chave]: { carga, repeticoes, ...(placas !== null && { placas }), ...(cargaExtra !== null && { cargaExtra }), ...(montagem !== null && { montagem }), dia: hoje } };
}

/**
 * O que sobra ao ler do aparelho: o rascunho digitado em dia anterior a `hoje` sai (decisão do pedido: "limpo no dia
 * seguinte"), assim como entrada ilegível. Vale o dia da DIGITAÇÃO, não o da data do treino: quem abre um treino de
 * ontem e digita hoje não perde o que digitou.
 */
export function podarRascunhos(mapa: unknown, hoje: string): RascunhosDeSerie {
  if (!mapa || typeof mapa !== 'object') return {};
  const saida: RascunhosDeSerie = {};
  for (const [chave, r] of Object.entries(mapa as Record<string, Partial<RascunhoDaSerie> | null>)) {
    const carga = numeroOuNulo(r?.carga);
    const repeticoes = numeroOuNulo(r?.repeticoes);
    // Placas ilegíveis (ou de antes das placas, ausentes) só saem do rascunho; carga e repetições ficam.
    const placas = r?.placas == null ? null : (numeroOuNulo(r.placas) ?? null);
    const montagem = r?.montagem == null ? null : lerMontagem(r.montagem);
    if (carga === undefined || repeticoes === undefined || (carga === null && repeticoes === null && placas === null && montagem === null)) continue;
    if (typeof r?.dia !== 'string' || r.dia < hoje) continue;
    const cargaExtra = r?.cargaExtra == null ? null : lerCargaExtra(r.cargaExtra);
    saida[chave] = { carga, repeticoes, ...(placas !== null && { placas }), ...(cargaExtra !== null && { cargaExtra }), ...(montagem !== null && { montagem }), dia: r.dia };
  }
  return saida;
}

/** O que a tela põe nos campos da série ainda não marcada; `null` = nada digitado. */
export function rascunhoDaSerie(mapa: RascunhosDeSerie, ref: ReferenciaDaSerie): ValoresDoRascunho | null {
  const r = mapa[chaveDoRascunhoDaSerie(ref)];
  return r ? { carga: r.carga, repeticoes: r.repeticoes, ...(r.placas != null && { placas: r.placas }), ...(r.cargaExtra != null && { cargaExtra: r.cargaExtra }), ...(r.montagem != null && { montagem: r.montagem }) } : null;

}
