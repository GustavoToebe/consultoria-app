import type { AnteriorDoExercicio, AnterioresDoPacote, Configuracao, EtapaRegistrada, ExercicioPlano, SerieAnterior } from '../api/tipos';
import { foiEmPlacas, textoDoRegistro } from './cargaEmPlacas';
import { dataCurta } from './formatos';
import { ehSerieSomenteGuia } from './metodologia';
import { TEXTO_FEITO_SEM_CARGA } from './relatorio';
import { lerCargaExtra, textoDaCarga, textoDaCargaExtra, type CargaExtra, type UnidadeDeCarga } from './unidadeDeCarga';
import type { MontagemDoAparelho } from './aparelho';

/**
 * Coluna "Anterior" do treino ao vivo (frente Engajamento, passo 0.3): o que o aluno fez na mesma série da última vez
 * ("60 kg × 8"). Espelho de `api/.../anteriores/SeriesAnteriores.java` (mudou uma, mude a outra):
 * - "última vez" = a data mais recente, antes do dia na tela, com série feita do exercício que não seja aquecimento nem
 *   feeder (anotados sozinhos, não escondem a última série de trabalho; exercício que só tem eles usa a data deles); nela,
 *   com o exercício em mais de uma linha do plano, vale a primeira na ordem do plano;
 * - "a mesma série" = mesmo código de tipo e mesma ordem dentro dele no exercício (a 2ª WS com a 2ª WS), então funciona
 *   depois de o plano mudar de versão ou de pasta; série que não casa mostra "—"; cardio não tem coluna;
 * - nada é estimado: carga e repetições como foram registradas.
 *
 * O pacote traz a última vez antes de `anteriores.ate` (sem internet). O app usa também o que conhece da versão em uso
 * (aparelho e servidor) e fica com o mais recente.
 */

/** Código do tipo e ordem dentro dele de cada série do exercício (na ordem do plano); cardio ou série sem tipo = `null`. */
export function posicoesNoTipo(e: Pick<ExercicioPlano, 'modalidade' | 'series'>): ({ tipo: string; ordem: number } | null)[] {
  const contagem = new Map<string, number>();
  return e.series.map((s) => {
    if (e.modalidade === 'CARDIO' || s.cardio || !s.tipo) return null;
    const ordem = (contagem.get(s.tipo) ?? 0) + 1;
    contagem.set(s.tipo, ordem);
    return { tipo: s.tipo, ordem };
  });
}

/**
 * A série anterior com as placas, quando foi feita em placas ("6 placas × 8"). Só a montada pelos registros conhecidos
 * (aparelho e servidor) as traz: a `SerieAnterior` do pacote não tem os campos e fica em kg.
 */
export type SerieAnteriorComPlacas = SerieAnterior & { placas?: number | null; pesoDaPlacaKg?: number | null };

/** O pedaço do registro (aparelho ou servidor) que a regra usa. */
export interface RegistroParaAnterior {
  planoVersaoId: string;
  exercicioUid: string;
  serieUid: string;
  exercicioId: string | null;
  data: string;
  carga: number | null;
  repeticoes: number | null;
  concluida: boolean;
  etapas: EtapaRegistrada[] | null;
  placas?: number | null;
  pesoDaPlacaKg?: number | null;
  cargaExtra?: CargaExtra | null;
  montagem?: MontagemDoAparelho | null;
}

export interface EntradaDaUltimaVez {
  /** Do pacote; ausente com "Concluir treino" desligado (então não há coluna). */
  anteriores: AnterioresDoPacote | null | undefined;
  exercicio: ExercicioPlano;
  versaoId: string;
  /** Data da sessão na tela: só conta o que foi feito antes dela. */
  data: string;
  registros: readonly RegistroParaAnterior[];
  /** Exercícios da versão em uso, na ordem do plano (todas as sessões): acham a série de um registro desta versão. */
  exerciciosDaVersao: readonly ExercicioPlano[];
  /** A da versão em uso: diz quais séries são aquecimento ou feeder. */
  metodologia: Configuracao | null | undefined;
}

/** A última vez do exercício antes da data, ou `null` (nunca feito, cardio ou chave desligada). */
export function ultimaVez(entrada: EntradaDaUltimaVez): AnteriorDoExercicio | null {
  const { anteriores, exercicio, versaoId, data } = entrada;
  if (!anteriores || exercicio.modalidade === 'CARDIO') return null;
  const doPacote = exercicio.exercicioId ? anteriores.exercicios[exercicio.exercicioId] : undefined;
  const pacote = doPacote && doPacote.data < data ? doPacote : null;
  const mesmoExercicio = (r: RegistroParaAnterior) =>
    exercicio.exercicioId ? r.exercicioId === exercicio.exercicioId : r.exercicioUid === exercicio.uid;
  const daVersao = entrada.registros.filter((r) => r.planoVersaoId === versaoId && r.concluida && r.data < data && mesmoExercicio(r));
  const ehGuia = (r: RegistroParaAnterior) => {
    const ex = entrada.exerciciosDaVersao.find((e) => e.uid === r.exercicioUid);
    const serie = ex?.series.find((s) => s.uid === r.serieUid);
    return !!ex && !!serie && ehSerieSomenteGuia(serie, ex, entrada.metodologia);
  };
  const contam = daVersao.filter((r) => !ehGuia(r));
  // Só aquecimento ou feeder nesta versão: a série de trabalho de outra versão (do pacote) não some por causa deles.
  if (!contam.length && pacote) return pacote;
  const base = contam.length ? contam : daVersao;
  const ultimaData = base.reduce<string | null>((m, r) => (m == null || r.data > m ? r.data : m), null);
  // Mesma data: vale o do aparelho (inclui o que mudou depois do pacote baixado).
  if (ultimaData == null || (pacote && pacote.data > ultimaData)) return pacote;
  const indice = (uid: string) => entrada.exerciciosDaVersao.findIndex((e) => e.uid === uid);
  const doDia = daVersao.filter((r) => r.data === ultimaData);
  const linha = base.filter((r) => r.data === ultimaData).map((r) => r.exercicioUid).reduce((a, b) => (indice(b) >= 0 && (indice(a) < 0 || indice(b) < indice(a)) ? b : a));
  const ex = entrada.exerciciosDaVersao[indice(linha)];
  if (!ex) return pacote;
  const posicoes = posicoesNoTipo(ex);
  const series: SerieAnteriorComPlacas[] = [];
  ex.series.forEach((s, i) => {
    const r = doDia.find((x) => x.exercicioUid === linha && x.serieUid === s.uid);
    const p = posicoes[i];
    if (r && p) series.push({ tipo: p.tipo, ordem: p.ordem, carga: r.carga, repeticoes: r.repeticoes, etapas: r.etapas, ...(foiEmPlacas(r) && { placas: r.placas, pesoDaPlacaKg: r.pesoDaPlacaKg }), ...(r.cargaExtra && { cargaExtra: r.cargaExtra }), ...(r.montagem && { montagem: r.montagem }) });
  });
  return series.length ? { data: ultimaData, series } : pacote;
}

/** A mesma série da última vez (tipo e ordem dentro dele), ou `null`. */
export function anteriorDaSerie(ultima: AnteriorDoExercicio | null, exercicio: ExercicioPlano, indice: number): SerieAnteriorComPlacas | null {
  if (!ultima) return null;
  const p = posicoesNoTipo(exercicio)[indice];
  if (!p) return null;
  return ultima.series.find((s) => s.tipo === p.tipo && s.ordem === p.ordem) ?? null;
}

const repsDaEtapa = (e: EtapaRegistrada) => (e.repeticoes == null ? '—' : String(e.repeticoes));

/**
 * "60 kg × 8", "6 placas × 8", "100 kg + 1,25 kg × 8", "15 reps", "40 kg × 4+4+2", "4+4+2 (carga variável)". A série anterior é sempre uma série FEITA (servidor
 * e aparelho só trazem as concluídas): o que o aluno não informou é dito por extenso (D4, 02/11), "feito, sem carga",
 * "60 kg × sem repetições" e "feito" no exercício sem carga. "—" fica para a série que não casou com nenhuma e para a
 * série por etapas sem etapa feita.
 */
export function textoDoAnterior(s: SerieAnteriorComPlacas | null, semCarga: boolean, unidade: UnidadeDeCarga = 'kg'): string {
  if (!s) return '—';
  if (s.etapas) {
    const feitas = [...s.etapas].sort((a, b) => a.posicao - b.posicao).filter((e) => e.situacao === 'FEITA');
    if (!feitas.length) return '—';
    const reps = feitas.map(repsDaEtapa).join('+');
    if (semCarga) return reps;
    const cargas = feitas.map((e) => e.carga);
    const comum = cargas.every((c) => c != null && c === cargas[0]) ? cargas[0] : null;
    if (comum != null) return `${textoDaCarga(comum, unidade)} × ${reps}`;
    return cargas.some((c) => c != null) ? `${reps} (carga variável)` : reps;
  }
  if (s.carga == null || semCarga) {
    if (s.repeticoes != null) return `${s.repeticoes} reps`;
    return semCarga ? 'feito' : TEXTO_FEITO_SEM_CARGA;
  }
  // Carga extra: a montagem como foi digitada ("100 kg + 1,25 kg × 8"), sem converter para a unidade de agora.
  const extra = lerCargaExtra(s.cargaExtra);
  const peso = foiEmPlacas(s) ? textoDoRegistro(s, unidade, 'aluno') : extra ? textoDaCargaExtra(extra) : textoDaCarga(s.carga, unidade);
  return `${peso} × ${s.repeticoes ?? 'sem repetições'}`;
}

/** Linha de cima das séries: "Último registro: o que você fez em 23/10." */
export function textoDaUltimaVez(ultima: AnteriorDoExercicio | null): string | null {
  return ultima ? `Último registro: o que você fez em ${dataCurta(ultima.data)}.` : null;
}
