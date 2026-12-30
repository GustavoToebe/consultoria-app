import type { ExercicioPlano, Serie } from '../api/tipos';
import { etapasDaSerie } from './etapas';
import { erroDeLimite, foraDoLimite } from './preenchidas';
import type { EtapaDigitada } from './rascunhoDaSerie';

/**
 * Séries com número digitado que ainda não viraram registro (F3, "Salvar treino"): antes de salvar, a tela pergunta se as
 * marca. A completa já se salva sozinha (28/12, `dominio/preenchidas`); aqui sobram as desmarcadas, as que têm só o peso (ficam
 * sem repetições) e as que têm só as repetições num exercício com carga (ficam sem peso): nada é completado pela sugestão.
 * Vale o rascunho e, sem ele, o registro desmarcado. Ficam de fora o cardio, as séries com etapas, as já feitas, as com número
 * inválido (a tela as lista antes, `seriesComNumeroInvalido`) e o aquecimento ou feeder só com o peso (anotar é opcional, `dispensaCarga`).
 */

export interface ValoresDaSerie {
  carga: number | null;
  repeticoes: number | null;
  placas?: number | null;
  invalido?: boolean;
}

export interface SeriePreenchida {
  exercicio: ExercicioPlano;
  serie: Serie;
  carga: number | null;
  repeticoes: number | null;
}

/** `exercicios`: os do dia (a alternativa no lugar do principal, se trocado), na ordem da sessão. */
export function preenchidasSemMarcar(
  exercicios: readonly ExercicioPlano[],
  registroDe: (serieUid: string) => (ValoresDaSerie & { concluida: boolean }) | undefined,
  rascunhoDe: (exercicio: ExercicioPlano, serieUid: string) => ValoresDaSerie | null,
  dispensaCarga: (serie: Serie) => boolean = () => false,
): SeriePreenchida[] {
  const saida: SeriePreenchida[] = [];
  for (const e of exercicios) {
    if (e.modalidade === 'CARDIO') continue;
    const semCarga = e.unidade === 'nenhuma';
    for (const s of e.series) {
      if (s.cardio || etapasDaSerie(s) !== null) continue;
      const r = registroDe(s.uid);
      if (r?.concluida) continue;
      const v = rascunhoDe(e, s.uid) ?? r;
      if (!v || v.invalido || foraDoLimite(v)) continue;
      const carga = semCarga ? null : v.carga;
      const repeticoes = (v.repeticoes ?? 0) > 0 ? v.repeticoes : null;
      if (repeticoes === null && (carga === null || dispensaCarga(s))) continue;
      saida.push({ exercicio: e, serie: s, carga, repeticoes });
    }
  }
  return saida;
}

export interface SerieComNumeroInvalido {
  exercicio: ExercicioPlano;
  serie: Serie;
  motivo: string;
  /** O número está no registro (série ou etapa já feita e editada): não há como salvar sem ela. */
  gravada: boolean;
}

/**
 * As séries que o "Salvar treino" deixaria de fora por número inválido: nas ainda não feitas, texto que não é número,
 * carga ou repetições acima do que o servidor aceita, ou placas fora da faixa (nas séries com etapas, em qualquer etapa
 * digitada; o digitado continua no aparelho); nas já feitas, o registro editado para acima do limite.
 */
export function seriesComNumeroInvalido(
  exercicios: readonly ExercicioPlano[],
  registroDe: (serieUid: string) => (ValoresDaSerie & { concluida: boolean; etapas?: readonly Pick<ValoresDaSerie, 'carga' | 'repeticoes'>[] | null }) | undefined,
  rascunhoDe: (exercicio: ExercicioPlano, serieUid: string) => (ValoresDaSerie & { etapas?: readonly EtapaDigitada[] }) | null,
): SerieComNumeroInvalido[] {
  const texto = 'há um campo com texto que não é número.';
  const saida: SerieComNumeroInvalido[] = [];
  for (const e of exercicios) {
    if (e.modalidade === 'CARDIO') continue;
    for (const s of e.series) {
      const r = registroDe(s.uid);
      if (s.cardio) continue;
      // Editar o que já foi feito grava direto no registro, sem conferir o limite: o servidor o recusaria.
      let motivo = [...(r?.concluida ? [r] : []), ...(r?.etapas ?? [])].map((x) => erroDeLimite(x.carga, x.repeticoes)).find(Boolean) ?? null;
      const gravada = motivo !== null;
      if (!gravada && !r?.concluida) {
        const digitado = rascunhoDe(e, s.uid);
        if (etapasDaSerie(s) !== null) {
          for (const x of digitado?.etapas ?? []) {
            if (!x.desfeita) motivo ??= erroDeLimite(x.carga ?? null, x.repeticoes) ?? (x.invalido ? texto : null);
          }
        } else {
          const v = digitado ?? r;
          if (v && (v.invalido || foraDoLimite(v))) motivo = erroDeLimite(v.carga, v.repeticoes) ?? (v.invalido ? texto : 'confira o número de placas.');
        }
      }
      if (motivo) saida.push({ exercicio: e, serie: s, motivo, gravada });
    }
  }
  return saida;
}

/** Quantas linhas a pergunta mostra: a lista inteira não caberia num celular. */
const MAXIMO_DE_INVALIDAS = 4;

export function mensagemDasInvalidas(series: readonly SerieComNumeroInvalido[]): string {
  const linhas = series.slice(0, MAXIMO_DE_INVALIDAS).map((x) => `${x.exercicio.nome}, série ${x.exercicio.series.findIndex((s) => s.uid === x.serie.uid) + 1}: ${x.motivo}`);
  const resto = series.length - linhas.length;
  if (resto > 0) linhas.push(`E mais ${resto}.`);
  return ['Corrija antes de salvar. O que você digitou continua guardado.', ...linhas].join('\n');
}

/** "3 séries preenchidas não foram marcadas. 1 tem só o peso e fica sem repetições. Marcar como feitas?" (singular com 1). */
export function perguntaDasPreenchidas(series: readonly Pick<SeriePreenchida, 'exercicio' | 'carga' | 'repeticoes'>[], semCargaExigida: (s: number) => boolean = () => false): string {
  const n = series.length;
  const soPeso = series.filter((s) => s.repeticoes === null).length;
  const semPeso = series.filter((s, i) => s.carga === null && s.exercicio.unidade !== 'nenhuma' && !semCargaExigida(i)).length;
  return [
    n === 1 ? '1 série preenchida não foi marcada.' : `${n} séries preenchidas não foram marcadas.`,
    soPeso ? `${soPeso} ${soPeso === 1 ? 'tem só o peso e fica' : 'têm só o peso e ficam'} sem repetições.` : null,
    semPeso ? `${semPeso} ${semPeso === 1 ? 'não tem peso e fica' : 'não têm peso e ficam'} sem carga.` : null,
    n === 1 ? 'Marcar como feita?' : 'Marcar como feitas?',
  ].filter(Boolean).join(' ');
}
