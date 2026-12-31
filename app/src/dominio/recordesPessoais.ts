import type { Configuracao, ExercicioPlano, MelhoresDoExercicio, RecordesDoPacote, Serie } from '../api/tipos';
import { chaveDoRecorde, grupoDaMontagem, lerMontagem } from './aparelho';
import { foiEmPlacas, textoDasPlacas } from './cargaEmPlacas';
import { papelDe } from './metodologia';
import { serieDePreparacao } from './totaisDoTreino';
import { lerCargaExtra, somaDaCargaExtra, textoDaCarga, textoDaCargaExtra, type CargaExtra, type UnidadeDeCarga } from './unidadeDeCarga';


/**
 * Recordes pessoais (frente Engajamento, passo 0.2, decisões P3 e P10). A regra é o espelho de
 * `api/.../recordes/RecordesPessoais.java` (mudou uma, mude a outra; os testes dos dois lados usam os mesmos casos):
 * - só série simples conta: sem técnica nenhuma (cluster, rest-pause, drop-set, descritivas...), sem etapas, com carga
 *   em kg e repetições maiores que zero, feita, e exercício que não é cardio; aquecimento e preparação (feeder) nunca contam;
 * - três tipos, contra o melhor de antes: maior carga do exercício, mais repetições com a MESMA carga e maior volume de
 *   uma série (carga × repetições);
 * - sem nada antes não há recorde: o primeiro dia do exercício não conta; empate não é recorde;
 * - sem 1RM (P7): nada além de carga × repetições;
 * - com a posição da alavanca de resistência informada, a série só se compara com a mesma posição (`chaveDoRecorde`).
 *
 * O pacote traz os melhores de antes de `recordes.ate` (hoje de Brasília quando foi baixado). O app soma o que conhece
 * depois disso (aparelho e servidor) e compara as séries do dia na ordem do plano, sem internet. Na dúvida (um registro
 * de outra versão do plano, de técnica desconhecida) ele entra na base: só pode impedir um recorde, nunca inventar.
 */

export type TipoDeRecorde = 'MAIOR_CARGA' | 'MAIS_REPETICOES' | 'MAIOR_VOLUME';

/** Série simples feita: carga (kg, > 0) e repetições (> 0). */
export interface Marca {
  carga: number;
  repeticoes: number;
  /** Série feita em placas: a conta é sempre em kg (`carga`); as placas só mudam o texto ("6 placas"). */
  placas?: number;
  pesoDaPlacaKg?: number;
  /** Série com carga extra: a montagem só muda o texto ("101,25 kg (100 kg + 1,25 kg)"); a conta é a soma em kg. */
  cargaExtra?: CargaExtra;
  /** Grupo de comparação (`grupoDaMontagem`: aparelho e posição); ausente = sem informação. */
  perfilId?: string;
}

export interface Recorde {
  tipo: TipoDeRecorde;
  carga: number;
  repeticoes: number;
  /** A série do recorde foi em placas: o texto diz "6 placas" no lugar dos kg (o volume continua em kg). */
  placas?: number;
  cargaExtra?: CargaExtra;
  /** O grupo em que o recorde foi batido (`Marca.perfilId`). */
  perfilId?: string;
  /** O que bateu: a carga, as repetições ou o volume. */
  valor: number;
}

/** O mesmo valor em kg (70 e 70,00 são a mesma carga); a diferença de ponto flutuante não vira recorde. */
const EPSILON = 1e-9;
const igual = (a: number, b: number) => Math.abs(a - b) < EPSILON;
const maior = (a: number, b: number) => a - b > EPSILON;
/** Volume com 3 casas: 0,1 × 3 não pode dar 0,30000000000000004 e passar do 0,3 que veio do servidor. */
const volume = (m: Marca) => Math.round(m.carga * m.repeticoes * 1000) / 1000;

/** A série entra na conta? Carga e repetições presentes, finitas e maiores que zero. */
export function conta(carga: number | null | undefined, repeticoes: number | null | undefined): boolean {
  return carga != null && repeticoes != null && Number.isFinite(carga) && Number.isFinite(repeticoes) && carga > 0 && repeticoes > 0;
}

/** Os melhores de um conjunto de séries (a ordem não importa); vazio = `null`. */
export function melhores(marcas: readonly Marca[]): MelhoresDoExercicio | null {
  return marcas.reduce<MelhoresDoExercicio | null>((m, marca) => acumular(m, marca), null);
}

/** Os melhores depois de mais uma série. */
export function acumular(base: MelhoresDoExercicio | null, marca: Marca): MelhoresDoExercicio {
  if (!base) {
    return { maiorCarga: marca.carga, maiorVolume: volume(marca), repeticoesPorCarga: [{ carga: marca.carga, repeticoes: marca.repeticoes }] };
  }
  const porCarga = base.repeticoesPorCarga.map((r) => ({ ...r }));
  const atual = porCarga.find((r) => igual(r.carga, marca.carga));
  if (!atual) porCarga.push({ carga: marca.carga, repeticoes: marca.repeticoes });
  else if (marca.repeticoes > atual.repeticoes) atual.repeticoes = marca.repeticoes;
  porCarga.sort((a, b) => a.carga - b.carga);
  return {
    maiorCarga: maior(marca.carga, base.maiorCarga) ? marca.carga : base.maiorCarga,
    maiorVolume: maior(volume(marca), base.maiorVolume) ? volume(marca) : base.maiorVolume,
    repeticoesPorCarga: porCarga,
  };
}

/** Os recordes que a série bate contra `base`, na ordem dos tipos. `base` nulo = nenhum (primeiro registro). */
export function recordes(base: MelhoresDoExercicio | null, marca: Marca): Recorde[] {
  if (!base) return [];
  const lista: Recorde[] = [];
  const placas = {
    ...(marca.placas != null && { placas: marca.placas }),
    ...(marca.cargaExtra && { cargaExtra: marca.cargaExtra }),
    ...(marca.perfilId && { perfilId: marca.perfilId }),
  };
  if (maior(marca.carga, base.maiorCarga)) lista.push({ tipo: 'MAIOR_CARGA', carga: marca.carga, repeticoes: marca.repeticoes, valor: marca.carga, ...placas });
  const naCarga = base.repeticoesPorCarga.find((r) => igual(r.carga, marca.carga));
  if (naCarga && marca.repeticoes > naCarga.repeticoes) {
    lista.push({ tipo: 'MAIS_REPETICOES', carga: marca.carga, repeticoes: marca.repeticoes, valor: marca.repeticoes, ...placas });
  }
  if (maior(volume(marca), base.maiorVolume)) lista.push({ tipo: 'MAIOR_VOLUME', carga: marca.carga, repeticoes: marca.repeticoes, valor: volume(marca), ...placas });
  return lista;
}

/**
 * Os recordes de cada série do dia, na ordem do plano: cada uma compara com o histórico e as anteriores do mesmo dia.
 * Série que não conta (`null`) não tem recorde nem muda a base. Sem histórico, nenhuma série do dia é recorde.
 */
export function doDia(base: MelhoresDoExercicio | null, emOrdem: readonly (Marca | null)[]): Recorde[][] {
  let atual = base;
  return emOrdem.map((marca) => {
    if (!marca) return [];
    const r = base ? recordes(atual, marca) : [];
    atual = acumular(atual, marca);
    return r;
  });
}

/** Série simples pela prescrição: sem técnica, sem cardio, com carga (o exercício não é "sem carga") e que não é aquecimento nem preparação. */
export function serieSimples(e: Pick<ExercicioPlano, 'modalidade' | 'unidade'>, s: Pick<Serie, 'tecnica' | 'cardio' | 'tipo'>, metodologia: Configuracao | null | undefined): boolean {
  return e.modalidade !== 'CARDIO' && e.unidade !== 'nenhuma' && !s.cardio && !s.tecnica?.tipo && !serieDePreparacao(papelDe(metodologia, s.tipo));
}

/** O pedaço de um registro (aparelho ou servidor) que a regra usa. */
export interface RegistroParaRecorde {
  planoVersaoId: string;
  exercicioUid: string;
  serieUid: string;
  exercicioId: string | null;
  data: string;
  carga: number | null;
  repeticoes: number | null;
  concluida: boolean;
  etapas: readonly unknown[] | null;
  placas?: number | null;
  pesoDaPlacaKg?: number | null;
  cargaExtra?: CargaExtra | null;
  montagem?: unknown;
}

/** A marca do registro, se ele conta: feito, sem etapas, com carga e repetições maiores que zero. */
export function marcaDoRegistro(r: Pick<RegistroParaRecorde, 'concluida' | 'etapas' | 'carga' | 'repeticoes' | 'placas' | 'pesoDaPlacaKg' | 'cargaExtra' | 'montagem'> | undefined): Marca | null {
  if (!r || !r.concluida || (r.etapas != null && r.etapas.length > 0) || !conta(r.carga, r.repeticoes)) return null;
  const perfilId = grupoDaMontagem(r.montagem);
  const marca: Marca = { carga: r.carga as number, repeticoes: r.repeticoes as number, ...(perfilId && { perfilId }) };
  const extra = lerCargaExtra(r.cargaExtra);
  // Com anilhas por cima das placas o texto mostra a composição em kg: "6 placas" sozinho esconderia o que foi a mais.
  if (extra && somaDaCargaExtra(extra) === marca.carga) return { ...marca, cargaExtra: extra };
  return foiEmPlacas(r) ? { ...marca, placas: r.placas as number, pesoDaPlacaKg: r.pesoDaPlacaKg as number } : marca;
}

export interface EntradaDoExercicio {
  /** Do pacote; ausente com "Concluir treino" desligado (então nada é recorde). */
  recordes: RecordesDoPacote | null | undefined;
  /** O exercício na versão em uso e a versão. */
  exercicio: ExercicioPlano;
  /** A metodologia da versão: diz quais tipos são aquecimento e preparação. */
  metodologia: Configuracao | null | undefined;
  versaoId: string;
  /** Data da sessão na tela. */
  data: string;
  /** Registros conhecidos, do aparelho e do servidor, de qualquer exercício. */
  registros: readonly RegistroParaRecorde[];
  /**
   * A prescrição de uma série da versão em uso (exercício e série) ou `null` se o registro é de outra versão: aí não se
   * sabe se é simples e ele entra na base.
   */
  serieDaVersao: (planoVersaoId: string, serieUid: string) => { exercicio: ExercicioPlano; serie: Serie } | null;
  /** A marcação que acabou de ser feita, ainda não gravada (ela vale no lugar do registro daquela série no dia). */
  marcacao?: { serieUid: string } & Pick<RegistroParaRecorde, 'carga' | 'repeticoes' | 'concluida' | 'placas' | 'pesoDaPlacaKg' | 'cargaExtra' | 'montagem'>;
}

/**
 * Recordes de cada série do exercício na data (por `serieUid`; só as que têm algum). Nada antes de `recordes.ate`
 * (dia que o pacote já cobre) e nada sem o exercício da biblioteca.
 */
export function recordesDoExercicio(entrada: EntradaDoExercicio): Record<string, Recorde[]> {
  const { recordes: doPacote, exercicio, versaoId, data } = entrada;
  const resultado: Record<string, Recorde[]> = {};
  if (!doPacote || !exercicio.exercicioId || data < doPacote.ate) return resultado;
  const simplesNaVersao = (r: RegistroParaRecorde) => {
    const achada = entrada.serieDaVersao(r.planoVersaoId, r.serieUid);
    return achada ? serieSimples(achada.exercicio, achada.serie, entrada.metodologia) : true;
  };
  const doDiaNaTela = (r: RegistroParaRecorde) => r.data === data && r.planoVersaoId === versaoId && r.exercicioUid === exercicio.uid;
  // Base: o pacote mais o que o app conhece depois do corte e antes desta linha do treino (dias anteriores, e no mesmo
  // dia o mesmo exercício em outra linha ou outra versão: na dúvida conta como anterior).
  // Uma base por aparelho e posição (`chaveDoRecorde`); sem montagem, a chave é o próprio exercício.
  const exercicioId = exercicio.exercicioId;
  const bases = new Map<string, MelhoresDoExercicio>();
  const baseDe = (chave: string) => bases.get(chave) ?? doPacote.exercicios[chave] ?? null;
  for (const r of entrada.registros) {
    if (r.exercicioId !== exercicioId || r.data < doPacote.ate || r.data > data || doDiaNaTela(r)) continue;
    const marca = marcaDoRegistro(r);
    if (!marca || !simplesNaVersao(r)) continue;
    const chave = chaveDoRecorde(exercicioId, r.montagem);
    bases.set(chave, acumular(baseDe(chave), marca));
  }
  const marcas = exercicio.series.map((s) => {
    if (!serieSimples(exercicio, s, entrada.metodologia)) return null;
    if (entrada.marcacao?.serieUid === s.uid) return marcaDoRegistro({ ...entrada.marcacao, etapas: null });
    return marcaDoRegistro(entrada.registros.find((r) => doDiaNaTela(r) && r.serieUid === s.uid));
  });
  const chaveDe = (m: Marca) => (m.perfilId ? `${exercicioId}|${m.perfilId}` : exercicioId);
  for (const chave of new Set(marcas.filter((m) => m !== null).map(chaveDe))) {
    doDia(baseDe(chave), marcas.map((m) => (m && chaveDe(m) === chave ? m : null))).forEach((r, i) => {
      if (r.length) resultado[exercicio.series[i]!.uid] = r;
    });
  }
  return resultado;
}

/**
 * "Maior carga · 70 kg", "Mais repetições · 12 com 60 kg", "Maior volume · 700 kg"; em placas, "Maior carga · 6 placas"; com carga
 * extra, "Maior carga · 101,25 kg (100 kg + 1,25 kg)".
 */
export function textoDoRecorde(r: Recorde, unidade: UnidadeDeCarga = 'kg'): string {
  const carga = r.placas != null ? textoDasPlacas(r.placas) : r.cargaExtra ? `${textoDaCarga(r.carga, unidade)} (${textoDaCargaExtra(r.cargaExtra)})` : textoDaCarga(r.carga, unidade);
  if (r.tipo === 'MAIOR_CARGA') return `Maior carga · ${carga}`;
  if (r.tipo === 'MAIS_REPETICOES') return `Mais repetições · ${r.repeticoes} com ${carga}`;
  return `Maior volume · ${textoDaCarga(r.valor, unidade)}`;
}

/** Quantas séries do dia têm recorde (a medalha). */
export function seriesComRecorde(porSerie: readonly Record<string, Recorde[]>[]): number {
  return porSerie.reduce((n, m) => n + Object.keys(m).length, 0);
}

/** Texto da contagem no resumo do dia; vazio sem recorde. */
export function textoDaContagem(n: number): string {
  if (n <= 0) return '';
  return n === 1 ? '1 recorde pessoal' : `${n} recordes pessoais`;
}
