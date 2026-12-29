/**
 * A pilha de uma máquina de pino (carga e bateria, PR 2). Regra pura. Cada máquina guarda as placas dela de cima para baixo: o
 * peso em kg e o número escrito na placa, na unidade da máquina. O que vale é o que o aluno confirmou. Espelho de
 * `RegrasDeMontagem.pesosValidos` (Java): os mesmos limites.
 */
import { pesoDoInventarioValido } from './cargasPossiveis';
import { numeroParaTela } from './formatos';
import { KG_POR_LIBRA, telaParaKg, type UnidadeDeCarga } from './unidadeDeCarga';

export interface PlacaDaPilha {
  kg: number;
  escrito: number;
}
export interface PesosDaMaquina {
  unidade: UnidadeDeCarga;
  placas: PlacaDaPilha[];
}

export const PLACAS_DA_PILHA_MAXIMO = 60;
const ESCRITO_MAXIMO = 2500;
/** Quantas placas o desenho mostra de cada vez. */
const PLACAS_A_VISTA = 5;

const centesimos = (n: number) => Math.round(n * 100);
const escritoValido = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= ESCRITO_MAXIMO && Math.abs(n * 100 - centesimos(n)) < 1e-6;

/** O kg sugerido para o que está escrito: em libra, de meio em meio abaixo de 10 kg e inteiro daí em diante. */
export function kgSugerido(escrito: number, unidade: UnidadeDeCarga): number {
  if (unidade === 'kg') return escrito;
  const kg = escrito * KG_POR_LIBRA;
  return kg < 10 ? Math.round(kg * 2) / 2 : Math.round(kg);
}

/** Da primeira à última, de quanto em quanto; a última entra mesmo fora do passo. `null` sem os três ou passando do teto. */
export function montarPilha(primeira: number | null, passo: number | null, ultima: number | null, unidade: UnidadeDeCarga): PesosDaMaquina | null {
  if (!escritoValido(primeira) || !escritoValido(passo) || !escritoValido(ultima) || ultima < primeira) return null;
  const escritos: number[] = [];
  for (let v = centesimos(primeira); v <= centesimos(ultima) && escritos.length <= PLACAS_DA_PILHA_MAXIMO; v += centesimos(passo)) escritos.push(v / 100);
  if (centesimos(escritos.at(-1)!) < centesimos(ultima)) escritos.push(ultima);
  if (escritos.length > PLACAS_DA_PILHA_MAXIMO) return null;
  return { unidade, placas: escritos.map((escrito) => ({ escrito, kg: kgSugerido(escrito, unidade) })) };
}

/** O que impede guardar; `null` = pode. Nunca repete o valor. */
export function erroDaPilha(placas: readonly PlacaDaPilha[]): string | null {
  if (!placas.length || placas.length > PLACAS_DA_PILHA_MAXIMO) return `A pilha vai de 1 a ${PLACAS_DA_PILHA_MAXIMO} placas.`;
  const ruim = placas.findIndex((p, i) => !pesoDoInventarioValido(p.kg) || !escritoValido(p.escrito) || (i > 0 && (p.kg <= placas[i - 1]!.kg || p.escrito <= placas[i - 1]!.escrito)));
  return ruim < 0 ? null : `Confira a placa ${ruim + 1}: cada uma precisa ser mais pesada que a de cima.`;
}

/** Os pesos guardados (ou qualquer lixo); fora da regra vira `null`. */
export function normalizarPesos(valor: unknown): PesosDaMaquina | null {
  const o = valor && typeof valor === 'object' ? (valor as { unidade?: unknown; placas?: unknown }) : null;
  if (!o || (o.unidade !== 'kg' && o.unidade !== 'lb') || !Array.isArray(o.placas)) return null;
  const placas = o.placas.map((p) => ({ kg: (p as PlacaDaPilha | null)?.kg as number, escrito: (p as PlacaDaPilha | null)?.escrito as number }));
  return erroDaPilha(placas) ? null : { unidade: o.unidade, placas };
}

/**
 * O kg que a placa grava para este aluno. Quem usa libra numa máquina em libra grava o que está escrito (85 lb continua 85 lb
 * na tela); nos outros casos, o kg confirmado.
 */
export function kgDaPlaca(placa: PlacaDaPilha, daMaquina: UnidadeDeCarga, doAluno: UnidadeDeCarga): number {
  return daMaquina === 'lb' && doAluno === 'lb' ? telaParaKg(placa.escrito, 'lb')! : placa.kg;
}

export const kgDasPlacas = (pesos: PesosDaMaquina | null | undefined, doAluno: UnidadeDeCarga): number[] =>
  pesos ? pesos.placas.map((p) => kgDaPlaca(p, pesos.unidade, doAluno)) : [];

/** O índice da placa que pesa exatamente isso; -1 = peso fora da pilha (nada é arredondado calado). */
export const indiceDaPlaca = (kgs: readonly number[], kg: number | null): number =>
  kg == null ? -1 : kgs.findIndex((p) => centesimos(p) === centesimos(kg));

/** − e +: a placa ao lado, também a partir de um peso fora da pilha; nas pontas fica nela. */
export function placaVizinha(kgs: readonly number[], kg: number | null, sentido: 1 | -1): number {
  if (kg == null) return 0;
  if (sentido === 1) {
    const i = kgs.findIndex((p) => centesimos(p) > centesimos(kg));
    return i < 0 ? kgs.length - 1 : i;
  }
  return Math.max(0, kgs.findLastIndex((p) => centesimos(p) < centesimos(kg)));
}

/** As cinco à vista, com a escolhida no meio (nas pontas, encosta); `acima` e `abaixo` são as escondidas. */
export function janelaDaPilha(total: number, escolhida: number): { inicio: number; fim: number; acima: number; abaixo: number } {
  const inicio = Math.max(0, Math.min(Math.max(escolhida, 0) - Math.floor(PLACAS_A_VISTA / 2), total - PLACAS_A_VISTA));
  const fim = Math.min(total, inicio + PLACAS_A_VISTA);
  return { inicio, fim, acima: inicio, abaixo: total - fim };
}

/** "4,5 a 134 kg · 20 placas". */
export function textoDaPilha(pesos: PesosDaMaquina, doAluno: UnidadeDeCarga = 'kg'): string {
  const emLibra = pesos.unidade === 'lb' && doAluno === 'lb';
  const valor = (p: PlacaDaPilha) => numeroParaTela(emLibra ? p.escrito : p.kg, 2);
  const n = pesos.placas.length;
  return `${valor(pesos.placas[0]!)} a ${valor(pesos.placas[n - 1]!)} ${emLibra ? 'lb' : 'kg'} · ${n} ${n === 1 ? 'placa' : 'placas'}`;
}

// ---- A tela "Pesos da máquina" ----

export interface RascunhoDaPilha {
  unidade: UnidadeDeCarga;
  primeira: number | null;
  passo: number | null;
  ultima: number | null;
  placas: PlacaDaPilha[];
}

export function rascunhoDaPilha(pesos: PesosDaMaquina | null | undefined, unidade: UnidadeDeCarga): RascunhoDaPilha {
  if (!pesos) return { unidade, primeira: null, passo: null, ultima: null, placas: [] };
  const [a, b] = pesos.placas;
  return {
    unidade: pesos.unidade, primeira: a!.escrito, passo: b ? (centesimos(b.escrito) - centesimos(a!.escrito)) / 100 : a!.escrito,
    ultima: pesos.placas.at(-1)!.escrito, placas: pesos.placas.map((p) => ({ ...p })),
  };
}

/** Mudar a unidade ou um dos três números monta a lista de novo (as correções eram da lista anterior). */
export function comNumerosDaPilha(r: RascunhoDaPilha, parcial: Partial<Omit<RascunhoDaPilha, 'placas'>>): RascunhoDaPilha {
  const n = { ...r, ...parcial };
  return { ...n, placas: montarPilha(n.primeira, n.passo, n.ultima, n.unidade)?.placas ?? [] };
}

/** Corrige uma placa. Em kg o escrito é o próprio peso; em libra, mudar o escrito sugere o kg de novo. Vazio = 0 (inválido). */
export function comPlacaCorrigida(r: RascunhoDaPilha, i: number, campo: 'kg' | 'escrito', valor: number | null): RascunhoDaPilha {
  const v = valor ?? 0;
  const placa = r.unidade === 'kg' ? { kg: v, escrito: v } : campo === 'kg' ? { ...r.placas[i]!, kg: v } : { escrito: v, kg: kgSugerido(v, r.unidade) };
  return { ...r, placas: r.placas.map((p, j) => (j === i ? placa : p)) };
}

export const pesosDoRascunho = (r: RascunhoDaPilha): PesosDaMaquina | null => (erroDaPilha(r.placas) ? null : { unidade: r.unidade, placas: r.placas });
