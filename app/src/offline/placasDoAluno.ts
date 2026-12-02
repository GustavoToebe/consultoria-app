import type { PlacasDoExercicio } from '../api/tipos';
import { proximoInstante } from './repositorioLocal';

/**
 * Escolha kg ⇄ placas e peso da placa por exercício do aluno (D5 de `docs/planos/placas-no-aluno.md`). O servidor guarda
 * (`/aluno/placas`) e vale em todos os aparelhos; aqui fica o último estado (para abrir sem internet) e as mudanças ainda
 * não enviadas. Mudança do aluno entra na hora (otimista); o `alteradoEm` mais novo vence, dos dois lados.
 */
export interface PreferenciaDePlacas {
  emPlacas: boolean;
  /** Nulo = nunca informado (a conta usa 5 kg e a tela avisa). */
  pesoDaPlacaKg: number | null;
  alteradoEm: string;
}

/** O que o aluno mudou; campo ausente mantém (o PUT é parcial e não apaga o peso). */
export interface MudancaDePlacas {
  emPlacas?: boolean;
  pesoDaPlacaKg?: number;
}

export interface PendenteDePlacas extends MudancaDePlacas {
  exercicioId: string;
  alteradoEm: string;
}

/** Documento guardado no aparelho. */
export interface PlacasSalvas {
  porExercicio: Readonly<Record<string, PreferenciaDePlacas>>;
  pendentes: readonly PendenteDePlacas[];
}

export const SEM_PLACAS: PlacasSalvas = { porExercicio: {}, pendentes: [] };

/** Recusas que não mudam com outra tentativa: o pendente sai da fila para não travar os outros. */
export const RECUSAS_DEFINITIVAS: readonly number[] = [400, 404, 422];

/** O que estiver guardado (ou nada, ou ilegível) no formato do documento. */
export function lerPlacasSalvas(v: unknown): PlacasSalvas {
  if (!v || typeof v !== 'object') return SEM_PLACAS;
  const o = v as Partial<PlacasSalvas>;
  return {
    porExercicio: o.porExercicio && typeof o.porExercicio === 'object' ? o.porExercicio : {},
    pendentes: Array.isArray(o.pendentes) ? o.pendentes : [],
  };
}

/** Sem preferência (ou sem exercício da biblioteca): em kg, peso não informado. */
export function placasDoExercicio(
  porExercicio: PlacasSalvas['porExercicio'],
  exercicioId: string | null | undefined,
): { emPlacas: boolean; pesoDaPlacaKg: number | null } {
  const p = exercicioId ? porExercicio[exercicioId] : undefined;
  return { emPlacas: p?.emPlacas ?? false, pesoDaPlacaKg: p?.pesoDaPlacaKg ?? null };
}

/** O do servidor entra onde é mais novo que o do aparelho (empate fica o do aparelho). Nada mudou = o mesmo objeto. */
export function fundirDoServidor(salvas: PlacasSalvas, doServidor: readonly PlacasDoExercicio[]): PlacasSalvas {
  let porExercicio = salvas.porExercicio;
  for (const s of doServidor) {
    const atual = porExercicio[s.exercicioId];
    if (atual && !(Date.parse(s.alteradoEm) > Date.parse(atual.alteradoEm))) continue;
    porExercicio = { ...porExercicio, [s.exercicioId]: { emPlacas: s.emPlacas, pesoDaPlacaKg: s.pesoDaPlacaKg, alteradoEm: s.alteradoEm } };
  }
  return porExercicio === salvas.porExercicio ? salvas : { ...salvas, porExercicio };
}

/**
 * Mudança do aluno: entra no estado e na fila. O pendente do mesmo exercício ainda não enviado se junta campo a campo
 * (ligar placas e depois mudar o peso, offline, manda os dois). `alteradoEm` sempre depois do que já se viu.
 */
export function definirNoAparelho(salvas: PlacasSalvas, exercicioId: string, mudanca: MudancaDePlacas, agora: Date): PlacasSalvas {
  if (mudanca.emPlacas === undefined && mudanca.pesoDaPlacaKg === undefined) return salvas;
  const atual = salvas.porExercicio[exercicioId];
  const anterior = salvas.pendentes.find((p) => p.exercicioId === exercicioId);
  const alteradoEm = proximoInstante(agora, atual?.alteradoEm);
  const emPlacas = mudanca.emPlacas ?? anterior?.emPlacas;
  const peso = mudanca.pesoDaPlacaKg ?? anterior?.pesoDaPlacaKg;
  const pendente: PendenteDePlacas = {
    exercicioId,
    alteradoEm,
    ...(emPlacas !== undefined && { emPlacas }),
    ...(peso !== undefined && { pesoDaPlacaKg: peso }),
  };
  return {
    porExercicio: {
      ...salvas.porExercicio,
      [exercicioId]: { emPlacas: mudanca.emPlacas ?? atual?.emPlacas ?? false, pesoDaPlacaKg: mudanca.pesoDaPlacaKg ?? atual?.pesoDaPlacaKg ?? null, alteradoEm },
    },
    pendentes: [...salvas.pendentes.filter((p) => p.exercicioId !== exercicioId), pendente],
  };
}

/** Corpo do `PUT /aluno/placas/{exercicioId}`. */
export function corpoDoPendente(p: PendenteDePlacas): { emPlacas?: boolean; pesoDaPlacaKg?: number; alteradoNoAparelhoEm: string } {
  return {
    ...(p.emPlacas !== undefined && { emPlacas: p.emPlacas }),
    ...(p.pesoDaPlacaKg !== undefined && { pesoDaPlacaKg: p.pesoDaPlacaKg }),
    alteradoNoAparelhoEm: p.alteradoEm,
  };
}

/**
 * Depois do envio de `enviado`: sai da fila só se não mudou durante o PUT (senão vai de novo com o valor novo). A resposta
 * (nula na recusa definitiva) é o gravado no servidor e vale por inteiro, empate incluído, se o aluno não mexeu durante o
 * PUT: traz o campo que o PUT parcial não levou (o peso gravado por outro aparelho). Se mexeu, entra pela regra do mais novo.
 */
export function aposEnvio(salvas: PlacasSalvas, enviado: PendenteDePlacas, resposta: PlacasDoExercicio | null): PlacasSalvas {
  const pendentes = salvas.pendentes.filter((p) => !(p.exercicioId === enviado.exercicioId && p.alteradoEm === enviado.alteradoEm));
  const semEle = pendentes.length === salvas.pendentes.length ? salvas : { ...salvas, pendentes };
  if (!resposta) return semEle;
  const naoMexeu = semEle.porExercicio[enviado.exercicioId]?.alteradoEm === enviado.alteradoEm;
  if (!naoMexeu || Date.parse(resposta.alteradoEm) < Date.parse(enviado.alteradoEm)) return fundirDoServidor(semEle, [resposta]);
  const { emPlacas, pesoDaPlacaKg, alteradoEm } = resposta;
  return { ...semEle, porExercicio: { ...semEle.porExercicio, [enviado.exercicioId]: { emPlacas, pesoDaPlacaKg, alteradoEm } } };
}
