import { cargaDasPlacas, pesoEfetivoDaPlaca } from './cargaEmPlacas';
import { ajustarCarga } from './cargas';
import type { GravacaoDaSerie } from './painelDoCheck';
import { mudancaDaMontagem, type CargaExtra, type UnidadeDeCarga } from './unidadeDeCarga';

/**
 * O ✓ da série na tela redesenhada (pedido do Gustavo, 25/11): a carga sugerida aparece apagada dentro do campo de kg e
 * marcar o ✓ sem digitar USA a sugestão; o ✓ habilita com kg e repetições (digitados ou sugeridos) ou só com o peso digitado,
 * que grava as repetições vazias (28/12). Regra pura, sem rede. Não substitui `painelDoCheck.decidirCheck` (o painel "Fez com 60 kg?" da tela atual): quem adota esta regra
 * deixa de abrir o painel.
 *
 * Nada é inventado: a repetição só vem do digitado ou da progressão (`sugestaoReps`), nunca da meta (`repsMin`/`repsMax`).
 */

export interface EntradaDaMarcacao {
  /** A série já está marcada: tocar de novo desmarca (sempre permitido). */
  feita: boolean;
  /** O que está nos campos (`null` = vazio). Com a série já gravada, o que o registro tem. */
  carga: number | null;
  repeticoes: number | null;
  /** `SerieCalculada.sugestao` e `.sugestaoReps`. */
  sugestaoKg: number | null;
  sugestaoReps: number | null;
  /** Sem campo de peso: exercício sem carga ou forma de carga que o app não lê. */
  semCampoDePeso: boolean;
  /** Algum campo tem texto que não é número (`CampoNumericoGrande aoValidade`): o ✓ fica travado. */
  invalido?: boolean;
  /**
   * Feeder e aquecimento (reunião de 08/12): o ✓ não exige carga e, sem carga nem sugestão, grava `carga: null`. A tela
   * passa `serieDePreparacao(papelDe(metodologia, s.tipo))` (`totaisDoTreino`): vale pelo PAPEL (AQUECIMENTO e PREPARACAO),
   * então os tipos próprios da consultoria com esses papéis também entram. As repetições continuam exigidas.
   */
  dispensaCarga?: boolean;
}

export interface ValoresDaSerie {
  /** O que vale para a carga: o digitado, senão a sugestão; `null` sem campo de peso ou sem nada. */
  carga: number | null;
  repeticoes: number | null;
  /** A carga mostrada é a sugestão (apagada no campo, com a legenda "sugerido"). */
  cargaEhSugestao: boolean;
  repeticoesEhSugestao: boolean;
}

export function valoresDaSerie(e: EntradaDaMarcacao): ValoresDaSerie {
  const cargaEhSugestao = !e.semCampoDePeso && e.carga === null && e.sugestaoKg !== null;
  const repeticoesEhSugestao = e.repeticoes === null && e.sugestaoReps !== null;
  return {
    carga: e.semCampoDePeso ? null : (e.carga ?? e.sugestaoKg),
    repeticoes: e.repeticoes ?? e.sugestaoReps,
    cargaEhSugestao,
    repeticoesEhSugestao,
  };
}

/**
 * ✓ habilitado: tem kg (ou não há campo de peso, ou é feeder/aquecimento) e repetições, ou o peso DIGITADO sem repetições; e
 * nenhum texto inválido. Desmarcar nunca trava.
 */
export function checkHabilitado(e: EntradaDaMarcacao): boolean {
  if (e.feita) return true;
  if (e.invalido) return false;
  if (!e.semCampoDePeso && e.carga !== null) return true;
  const v = valoresDaSerie(e);
  return (e.semCampoDePeso || e.dispensaCarga || v.carga !== null) && v.repeticoes !== null;
}

/**
 * O que gravar ao tocar no ✓: marcar usa o digitado e, no que faltar, a sugestão; desmarcar mantém os valores gravados
 * (como `decidirCheck`). `null` = ✓ desabilitado, não há o que gravar.
 */
export function marcarSerie(e: EntradaDaMarcacao): GravacaoDaSerie | null {
  if (e.feita) return { carga: e.semCampoDePeso ? null : e.carga, repeticoes: e.repeticoes, concluida: false };
  if (!checkHabilitado(e)) return null;
  const v = valoresDaSerie(e);
  return { carga: v.carga, repeticoes: v.repeticoes, concluida: true };
}

/** A gravação com as placas: `carga` em kg e, em placas, as placas e o peso da placa daquele registro (as duas juntas). */
export type GravacaoComPlacas<T> = Omit<T, 'carga'> & { carga: number | null; placas: number | null; pesoDaPlacaKg: number | null };

/**
 * Em placas, a "carga" da marcação (o digitado ou a sugestão de `marcarSerie`) é o número de placas: grava `carga =
 * placas × peso` (kg, 2 casas) com as placas e o peso efetivo da placa (D1 e D3 de `docs/planos/placas-no-aluno.md`).
 * Sem placas, ou fora da faixa (`erroDasPlacas`), carga e placas ficam nulas: o servidor recusa placas que não fecham com a carga.
 * Com `cargaExtra`, a base passa a ser as placas de agora (em kg) e a carga, a soma; o adicional e as anilhas ficam como estão.
 */
export function comPlacas<T extends { carga: number | null; cargaExtra?: CargaExtra | null }>(g: T, pesoDaPlacaKg: number | null | undefined): GravacaoComPlacas<T> {
  const base = g.carga == null ? null : cargaDasPlacas(g.carga, pesoDaPlacaKg);
  const extra = base != null && g.cargaExtra ? mudancaDaMontagem({ valor: base, unidade: 'kg' }, g.cargaExtra.adicional, g.cargaExtra.anilhas) : null;
  const daExtra = g.cargaExtra ? { cargaExtra: extra?.cargaExtra ?? null } : {};
  return base == null
    ? { ...g, ...daExtra, carga: null, placas: null, pesoDaPlacaKg: null }
    : { ...g, ...daExtra, carga: extra?.carga ?? base, placas: g.carga, pesoDaPlacaKg: pesoEfetivoDaPlaca(pesoDaPlacaKg) };
}

/**
 * A série preenchida e não marcada que o "Salvar treino" marca: com o exercício em placas, as placas digitadas (do registro
 * desmarcado ou do rascunho) com o peso da placa de agora; em kg, sem placas digitadas ou com elas fora da faixa, a carga
 * em kg de sempre e placas nulas. A carga extra digitada vai junto (o repositório a descarta se a soma não bater com a carga).
 */
export function gravacaoDaPreenchida(
  carga: number | null, placasDigitadas: number | null | undefined, emPlacas: boolean, pesoDaPlacaKg: number | null, cargaExtra: CargaExtra | null = null,
): GravacaoComPlacas<{ carga: number | null; cargaExtra: CargaExtra | null }> {
  const emPlacasValidas = emPlacas && placasDigitadas != null ? comPlacas({ carga: placasDigitadas, cargaExtra }, pesoDaPlacaKg) : null;
  return emPlacasValidas?.carga != null ? emPlacasValidas : { carga, cargaExtra, placas: null, pesoDaPlacaKg: null };
}

/** Segurar − ou +: espera antes de repetir e o intervalo entre as repetições (o timer é da tela; a conta é daqui). */
export const ATRASO_DO_REPEAT_MS = 400;
export const INTERVALO_DO_REPEAT_MS = 100;

/**
 * Quantos passos a mais o botão já deu por ter ficado `ms` pressionado (o primeiro passo é o do toque, na hora): zero até
 * `ATRASO_DO_REPEAT_MS`, depois um a cada `INTERVALO_DO_REPEAT_MS`. Mesma conta para o relógio da tela e para o teste.
 */
export function repeticoesAoSegurar(ms: number): number {
  return ms < ATRASO_DO_REPEAT_MS ? 0 : 1 + Math.floor((ms - ATRASO_DO_REPEAT_MS) / INTERVALO_DO_REPEAT_MS);
}

/**
 * Aplica `vezes` passos de uma vez a partir de `atual` (vazio parte da sugestão e, sem ela, do 0), com o passo da
 * metodologia (0,5 kg por padrão; em libra, o da tela) e o piso em 0: a mesma regra de `ajustarCarga`, repetida.
 * shortcut: sem teto de carga (o servidor não tem um para o registro), pôr se o segurar passar de valores absurdos.
 */
export function ajustarCargaVezes(atual: number | null, sugestao: number | null, passo: number, sentido: 1 | -1, vezes: number, unidade: UnidadeDeCarga = 'kg'): number {
  let valor = atual;
  for (let i = 0; i < Math.max(1, vezes); i++) valor = ajustarCarga(valor, sugestao, passo, sentido, unidade);
  return valor as number;
}
