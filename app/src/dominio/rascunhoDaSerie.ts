/**
 * O digitado da série ("digitou, salvou", 28/12, `docs/planos/digitou-salvou.md`): o que o aluno preencheu desde a última
 * gravação dela. Cada tecla grava aqui, num documento próprio do repositório local (`rascunhosDeSerie`), fora da fila de
 * envio; `dominio/preenchidas` diz quando ele já vale como série feita e `RepositorioLocal.registrar` o troca pelo registro
 * na mesma operação. Só sai virando registro, descartado pelo aluno ou passados os 60 dias que o servidor aceita: nunca
 * calado na virada do dia. O repositório já é separado por aluno (um banco ou prefixo por usuário), então o aluno não entra
 * na chave.
 *
 * Regra pura: a leitura e a gravação no aparelho ficam em `offline/`. Carga e repetições são dado do aluno: nunca em log.
 */

import type { EtapaRegistrada, OrigemDaReferencia } from '../api/tipos';
import { lerMontagem, montagemDaSerie, type MontagemDoAparelho } from './aparelho';
import { lerCargaExtra, type CargaExtra } from './unidadeDeCarga';

/** O que falta à chave para salvar (e mostrar) a série sem o plano: ele pode ter mudado quando o aluno voltar. */
export interface ContextoDoRascunho {
  sessaoUid: string;
  sessaoNome: string;
  exercicioNome: string;
  /** Número da série no exercício (1, 2...). */
  numero: number;
  /** Sem campo de peso: exercício sem carga ou forma de carga que o app não lê. */
  semCarga: boolean;
  /** Aquecimento ou feeder: anotar é opcional e a carga não é exigida. */
  preparacao: boolean;
  trabalho: boolean;
}

/** Uma etapa digitada e ainda sem o ✓ dela; `carga` ausente = o aluno não mexeu no campo (vale o peso já dado na série). */
export interface EtapaDigitada {
  posicao: number;
  repeticoes: number | null;
  carga?: number | null;
  cargaExtra?: CargaExtra | null;
  invalido?: boolean;
  /** O aluno desfez esta etapa: o número fica no campo, mas ela não volta a se marcar sozinha até ele o mudar. */
  desfeita?: boolean;
}

/** O registro que as etapas digitadas formam (`dominio/etapas.gravacaoDasDigitadas`), pronto para salvar. */
export interface GravacaoDasEtapas {
  carga: number | null;
  repeticoes: number | null;
  concluida: boolean;
  etapas: EtapaRegistrada[];
  referenciaCarga: number | null;
  referenciaOrigem: OrigemDaReferencia | null;
  montagem?: MontagemDoAparelho;
}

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
  /** Há texto que não é número num campo: a série não se salva sozinha, porque o número guardado não é o que está escrito. */
  invalido?: boolean;
  /** Veio do "Repetir", não da digitação: não se salva sozinha até o aluno mudar um número. */
  repetido?: boolean;
  /** Série com etapas: o digitado de cada uma e o registro que as completas formam (nulo = nenhuma completa). */
  etapas?: EtapaDigitada[];
  gravacao?: GravacaoDasEtapas | null;
  /** Instante (ISO) da última digitação: identifica esta versão do rascunho e desempata com o registro de outro aparelho. */
  em: string;
  contexto?: ContextoDoRascunho;
}

/** Por `chaveDoRascunhoDaSerie`. */
export type RascunhosDeSerie = Record<string, RascunhoDaSerie>;

/** Quais valores mudaram; ausente = não mexeu. Tudo vazio apaga o rascunho. */
export type MudancaDoRascunho = Partial<Omit<RascunhoDaSerie, 'em'>>;

/** O que a tela lê do rascunho de uma série. */
export type ValoresDoRascunho = Omit<RascunhoDaSerie, 'em'>;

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

/** O caminho de volta de `chaveDoRascunhoDaSerie`; `null` = chave que não é de série. */
export function referenciaDaChave(chave: string): ReferenciaDaSerie | null {
  const [data, planoVersaoId, exercicioUid, exercicioId, serieUid] = chave.split('|');
  return data && planoVersaoId && exercicioUid && serieUid ? { data, planoVersaoId, exercicioUid, exercicioId: exercicioId || null, serieUid } : null;
}

const numeroOuNulo = (v: unknown): number | null | undefined =>
  v === null ? null : typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined;

/**
 * Aplica a mudança: junta ao que já havia, e com tudo vazio o rascunho some. `mudanca` nulo apaga. `em` é o instante da
 * digitação, dado por quem chama (o mesmo na tela e no aparelho). Devolve outro objeto (o estado da tela troca por identidade).
 */
export function aplicarRascunho(mapa: RascunhosDeSerie, chave: string, mudanca: MudancaDoRascunho | null, em: string): RascunhosDeSerie {
  const { [chave]: antes, ...resto } = mapa;
  if (!mudanca) return resto;
  const carga = 'carga' in mudanca ? (mudanca.carga ?? null) : (antes?.carga ?? null);
  const repeticoes = 'repeticoes' in mudanca ? (mudanca.repeticoes ?? null) : (antes?.repeticoes ?? null);
  const placas = 'placas' in mudanca ? (mudanca.placas ?? null) : (antes?.placas ?? null);
  // Mexer na carga sem dizer a composição desfaz a carga extra: a soma guardada deixaria de bater com ela.
  const cargaExtra = 'cargaExtra' in mudanca ? (mudanca.cargaExtra ?? null) : 'carga' in mudanca ? null : (antes?.cargaExtra ?? null);
  const guardada = 'montagem' in mudanca ? (mudanca.montagem ?? null) : (antes?.montagem ?? null);
  const montagem = montagemDaSerie(guardada, { carga, semAnilhas: placas !== null || cargaExtra !== null });
  const invalido = mudanca.invalido ?? antes?.invalido ?? false;
  const mudouNumero = 'carga' in mudanca || 'repeticoes' in mudanca || 'placas' in mudanca;
  const repetido = mudanca.repetido ?? (!mudouNumero && !!antes?.repetido);
  const etapas = mudanca.etapas ?? antes?.etapas ?? [];
  const gravacao = ('gravacao' in mudanca ? mudanca.gravacao : antes?.gravacao) ?? null;
  const contexto = mudanca.contexto ?? antes?.contexto;
  if (carga === null && repeticoes === null && placas === null && montagem === null && !invalido && !etapas.length) return resto;
  return {
    ...resto,
    [chave]: {
      carga, repeticoes, ...(placas !== null && { placas }), ...(cargaExtra !== null && { cargaExtra }), ...(montagem !== null && { montagem }),
      ...(invalido && { invalido }), ...(repetido && { repetido }), ...(etapas.length > 0 && { etapas, gravacao }), em, ...(contexto && { contexto }),
    },
  };
}

/** O mapa sem os rascunhos da série no dia, de qualquer exercício (a troca de só hoje muda a chave, o registro é um só). */
export function semRascunhosDaSerie<T>(mapa: Record<string, T>, ref: Pick<ReferenciaDaSerie, 'planoVersaoId' | 'serieUid' | 'data'>): Record<string, T> {
  const daSerie = (chave: string) => {
    const r = referenciaDaChave(chave);
    return !!r && r.planoVersaoId === ref.planoVersaoId && r.serieUid === ref.serieUid && r.data === ref.data;
  };
  return Object.keys(mapa).some(daSerie) ? Object.fromEntries(Object.entries(mapa).filter(([chave]) => !daSerie(chave))) : mapa;
}

/**
 * O que vale ao ler do aparelho: sai a entrada ilegível e a de treino anterior a `limite` (a data mais antiga que o servidor
 * ainda aceita). O de ontem fica: o aluno revisa e salva, ou descarta (28/12).
 */
export function podarRascunhos(mapa: unknown, limite: string): RascunhosDeSerie {
  if (!mapa || typeof mapa !== 'object') return {};
  const saida: RascunhosDeSerie = {};
  for (const [chave, r] of Object.entries(mapa as Record<string, (Partial<RascunhoDaSerie> & { dia?: unknown }) | null>)) {
    if (!r || typeof r !== 'object' || (referenciaDaChave(chave)?.data ?? '') < limite) continue;
    const carga = numeroOuNulo(r.carga);
    const repeticoes = numeroOuNulo(r.repeticoes);
    // Placas ilegíveis (ou de antes das placas, ausentes) só saem do rascunho; carga e repetições ficam.
    const placas = r.placas == null ? null : (numeroOuNulo(r.placas) ?? null);
    const montagem = r.montagem == null ? null : lerMontagem(r.montagem);
    const etapas = Array.isArray(r.etapas) ? r.etapas : [];
    if (carga === undefined || repeticoes === undefined) continue;
    if (carga === null && repeticoes === null && placas === null && montagem === null && !r.invalido && !etapas.length) continue;
    // Digitado antes de 28/12 tinha só o dia: vale o começo dele, e o registro de outro aparelho no mesmo dia ganha.
    const em = typeof r.em === 'string' ? r.em : typeof r.dia === 'string' ? `${r.dia}T03:00:00.000Z` : null;
    if (!em) continue;
    const cargaExtra = r.cargaExtra == null ? null : lerCargaExtra(r.cargaExtra);
    saida[chave] = {
      carga, repeticoes, ...(placas !== null && { placas }), ...(cargaExtra !== null && { cargaExtra }), ...(montagem !== null && { montagem }),
      ...(r.invalido && { invalido: true }), ...(r.repetido && { repetido: true }), ...(etapas.length > 0 && { etapas, gravacao: r.gravacao ?? null }), em, ...(r.contexto && { contexto: r.contexto }),
    };
  }
  return saida;
}

/** O que a tela põe nos campos da série ainda não marcada; `null` = nada digitado. */
export function rascunhoDaSerie(mapa: RascunhosDeSerie, ref: ReferenciaDaSerie): ValoresDoRascunho | null {
  return mapa[chaveDoRascunhoDaSerie(ref)] ?? null;
}
