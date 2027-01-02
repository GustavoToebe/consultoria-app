import type { Serie } from '../api/tipos';
import { montagemDaSerie, semPosicao, type MontagemDoAparelho } from './aparelho';
import { foiEmPlacas, placasExatas, textoDasPlacas } from './cargaEmPlacas';
import type { SerieAnteriorComPlacas } from './seriesAnteriores';
import { lerCargaExtra, somaDaCargaExtra, textoDaCarga, textoDaCargaExtra, textoDoComponente, type CargaExtra, type UnidadeDeCarga } from './unidadeDeCarga';

/** Mesma prescrição: tipo, repetições, AMRAP, carga, esforço, técnica, cardio e alvo extra iguais (o % de cada série de preparação muda). */
export function mesmaPrescricao(a: Serie, b: Serie): boolean {
  return (
    (a.tipo ?? null) === (b.tipo ?? null) &&
    (a.repsMin ?? null) === (b.repsMin ?? null) &&
    (a.repsMax ?? null) === (b.repsMax ?? null) &&
    !!a.amrap === !!b.amrap &&
    (a.alvoExtra ?? null) === (b.alvoExtra ?? null) &&
    canonico(semModoNenhum(a)) === canonico(semModoNenhum(b)) &&
    canonico(a.esforco) === canonico(b.esforco) &&
    canonico(a.tecnica) === canonico(b.tecnica) &&
    canonico(a.cardio) === canonico(b.cardio) &&
    // O pedido próprio da série: repetir copia a divisão do peso da anterior, que seria a de outro pedido.
    canonico(a.perfilDeResistencia) === canonico(b.perfilDeResistencia)
  );
}

/** Texto estável de um objeto: chaves em ordem, ausente igual a nulo e carga/esforço vazios iguais a nenhum. */
function canonico(valor: unknown): string {
  const limpo = (v: unknown): unknown => {
    if (v === undefined || v === null) return null;
    if (Array.isArray(v)) return v.map(limpo);
    if (typeof v === 'object') {
      return Object.fromEntries(
        Object.entries(v as Record<string, unknown>)
          .sort(([x], [y]) => x.localeCompare(y))
          .map(([k, x]) => [k, limpo(x)])
          .filter(([, x]) => x !== null),
      );
    }
    return v;
  };
  const resultado = limpo(valor);
  return JSON.stringify(resultado && typeof resultado === 'object' && Object.keys(resultado).length === 0 ? null : resultado);
}

export interface Repeticao {
  carga: number | null;
  repeticoes: number | null;
  /** Em placas: as placas e o peso da placa da série anterior (nulos = em kg). */
  placas: number | null;
  pesoDaPlacaKg: number | null;
  /** A montagem da anterior (base + adicional), quando houve; nulo = carga simples. */
  cargaExtra: CargaExtra | null;
  /** O aparelho e as anilhas da anterior; nulo = sem aparelho. */
  montagem: MontagemDoAparelho | null;
  /** "Repetir 40 kg × 6", "Repetir 6 placas × 6", "Repetir 100 kg + 1,25 kg × 6", "Repetir 12 reps". */
  rotulo: string;
}

/**
 * "Repetir a série anterior" só entre séries com a mesma prescrição e com algo registrado na anterior: copiar o
 * aquecimento para uma série de trabalho (bug da revisão de 19/10) marcava feita uma carga que não era a do plano.
 * O rótulo mostra os valores, para o aluno ver o que vai gravar. As placas (e o peso da placa) da anterior só vêm junto
 * com o exercício em placas (`emPlacas`); com ele em kg, repete a carga em kg.
 */
export function repeticaoDaAnterior(
  anterior: Serie | undefined,
  atual: Serie,
  registroAnterior: { carga: number | null; repeticoes: number | null; placas?: number | null; pesoDaPlacaKg?: number | null; cargaExtra?: CargaExtra | null; montagem?: MontagemDoAparelho | null } | undefined,
  semCarga: boolean,
  unidade: UnidadeDeCarga = 'kg',
  emPlacas = false,
): Repeticao | null {
  if (!anterior || !registroAnterior || !mesmaPrescricao(anterior, atual)) return null;
  const carga = semCarga ? null : registroAnterior.carga;
  const repeticoes = registroAnterior.repeticoes;
  if (carga === null && repeticoes === null) return null;
  const placas = carga !== null && emPlacas && foiEmPlacas(registroAnterior) ? registroAnterior.placas as number : null;
  // Carga extra da anterior vai junto (em placas, as anilhas por cima delas): repete a montagem, não só a soma.
  const extra = carga !== null && (placas !== null || !emPlacas) ? lerCargaExtra(registroAnterior.cargaExtra) : null;
  const cargaExtra = extra && somaDaCargaExtra(extra) === carga ? extra : null;
  const partes: string[] = [];
  if (carga !== null) partes.push(placas !== null ? `${textoDasPlacas(placas)}${cargaExtra ? ` + ${textoDoComponente(cargaExtra.adicional)}` : ''}` : cargaExtra ? textoDaCargaExtra(cargaExtra) : textoDaCarga(carga, unidade));
  if (repeticoes !== null) partes.push(carga !== null ? `× ${repeticoes}` : `${repeticoes} ${repeticoes === 1 ? 'rep' : 'reps'}`);
  return { carga, repeticoes, placas, pesoDaPlacaKg: placas !== null ? registroAnterior.pesoDaPlacaKg as number : null, cargaExtra, montagem: montagemDaSerie(semPosicao(registroAnterior.montagem ?? null), { carga, semAnilhas: placas !== null || cargaExtra !== null }), rotulo: `Repetir ${partes.join(' ')}` };
}

/**
 * "Repetir" do aquecimento e do feeder: os valores desta mesma série da última vez (`anteriorDaSerie`), que só preenchem os
 * campos (quem marca é o ✓). Com o exercício em placas (`pesoDaPlacaKg`), só quando a carga fecha num número inteiro de
 * placas de agora: arredondar inventaria uma carga. Nulo = nada para preencher.
 */
export function repeticaoDaUltimaVez(anterior: SerieAnteriorComPlacas | null, semCarga: boolean, pesoDaPlacaKg: number | null): Omit<Repeticao, 'rotulo'> | null {
  if (!anterior || anterior.etapas) return null;
  const carga = semCarga ? null : anterior.carga;
  const { repeticoes } = anterior;
  if (carga == null) return repeticoes == null ? null : { carga: null, repeticoes, placas: null, pesoDaPlacaKg: null, cargaExtra: null, montagem: null };
  const extra = lerCargaExtra(anterior.cargaExtra);
  const cargaExtra = extra && somaDaCargaExtra(extra) === carga ? extra : null;
  if (pesoDaPlacaKg != null) {
    // Com carga extra, as placas são só a base em kg (a regra do servidor); sem ela, a carga inteira.
    const base = !cargaExtra ? carga : cargaExtra.base.unidade === 'kg' ? cargaExtra.base.valor : null;
    if (base == null) return null;
    const placas = placasExatas(base, pesoDaPlacaKg);
    if (placas == null) return null;
    return { carga, repeticoes, placas, pesoDaPlacaKg, cargaExtra, montagem: montagemDaSerie(semPosicao(anterior.montagem ?? null), { carga, semAnilhas: true }) };
  }
  return { carga, repeticoes, placas: null, pesoDaPlacaKg: null, cargaExtra, montagem: montagemDaSerie(semPosicao(anterior.montagem ?? null), { carga, semAnilhas: cargaExtra !== null }) };
}

/**
 * "Usar nas próximas" (`docs/planos/digitou-salvou.md`): o que o aluno digitou nesta série, para os campos das seguintes com
 * a mesma prescrição. Só preenche (quem marca é o ✓), e não passa por cima do que ele mesmo digitou: só a série vazia ou a
 * que já é cópia (`repetido`) recebe. Vazio = nada para copiar ou já está tudo igual.
 */
export function usarNasProximas(
  series: readonly Serie[],
  indice: number,
  origem: NonNullable<Parameters<typeof repeticaoDaAnterior>[2]>,
  o: {
    valoresDe: (serieUid: string) => { carga: number | null; repeticoes: number | null; placas?: number | null; repetido?: boolean } | null | undefined;
    /** Por fazer, com campos (sem etapas nem só de guia). */
    recebe: (serie: Serie) => boolean;
    semCarga: boolean;
    unidade?: UnidadeDeCarga;
    emPlacas?: boolean;
  },
): { serie: Serie; numero: number; repeticao: Repeticao }[] {
  return series.flatMap((serie, i) => {
    if (i <= indice || !o.recebe(serie)) return [];
    const repeticao = repeticaoDaAnterior(series[indice], serie, origem, o.semCarga, o.unidade, o.emPlacas);
    if (!repeticao) return [];
    const v = o.valoresDe(serie.uid);
    const vazia = !v || (v.carga == null && v.repeticoes == null && v.placas == null);
    if (!vazia && (!v.repetido || (v.carga === repeticao.carga && v.repeticoes === repeticao.repeticoes))) return [];
    return [{ serie, numero: i + 1, repeticao }];
  });
}

/** Carga `NENHUMA` sem parâmetros é o mesmo que não ter carga. */
const semModoNenhum = (s: Serie) => (s.carga?.modo === 'NENHUMA' && s.carga.percentualMin == null && s.carga.percentualMax == null ? null : s.carga);
