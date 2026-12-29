import type { Cardio, ExercicioPlano, Sessao, TipoDeRegistroDeCardio } from '../api/tipos';
import { fasesDoBloco, modoDoBloco, partesDaPrevia, tempoTotalDoBloco } from './cardio';
import { textosDoRegistro, TIPOS_DE_REGISTRO, type CampoDoCardio, type CamposDigitados, type ValoresDoCardio } from './registroDeCardio';

/** Regras das telas do cardio do aluno (docs/planos/cardio-tela-cheia.md): o de hoje, a escolha do tipo, a meta e os atalhos. */

export interface CardioPedido {
  sessaoUid: string;
  exercicioUid: string;
  serieUid: string;
  exercicioId: string | null;
  tipo: TipoDeRegistroDeCardio | null;
  nome: string;
  cardio: Cardio | null;
  /** "Esteira · 40 min", "Bike · SIT · 6 × 30 s". */
  texto: string;
}

/** Os blocos de cardio da sessão de hoje que ainda não têm o ✓, na ordem do treino. */
export function cardiosPorFazer(
  sessao: Pick<Sessao, 'uid' | 'exercicios'> | null | undefined,
  { feita, ehCardio, tipos }: { feita: (serieUid: string) => boolean; ehCardio: (e: ExercicioPlano) => boolean; tipos: Record<string, TipoDeRegistroDeCardio> | null | undefined },
): CardioPedido[] {
  if (!sessao) return [];
  return sessao.exercicios.filter(ehCardio).flatMap((e) => e.series.filter((s) => !feita(s.uid)).map((s) => {
    const tipo = (e.exercicioId && tipos?.[e.exercicioId]) || null;
    const nome = TIPOS_DE_REGISTRO.find((t) => t.codigo === tipo && t.codigo !== 'OUTRO')?.rotulo ?? e.nome;
    const cardio = s.cardio ?? null;
    return { sessaoUid: sessao.uid, exercicioUid: e.uid, serieUid: s.uid, exercicioId: e.exercicioId ?? null, tipo, nome, cardio, texto: [nome, pedidoCurto(cardio)].filter(Boolean).join(' · ') };
  }));
}

/** "40 min · 5 km · Zona 2" no contínuo; "SIT · 6 × 30 s / 3 min · ~25 min" no intervalado; vazio sem prescrição. */
function pedidoCurto(c: Cardio | null): string {
  if (!c) return '';
  return partesDaPrevia(c).slice(modoDoBloco(c) === 'CONTINUO' ? 1 : 0).join(' · ');
}

type Usado = { tipo: TipoDeRegistroDeCardio; data: string; alteradoEm: string };
const maisNovoPrimeiro = (a: Usado, b: Usado) => b.data.localeCompare(a.data) || b.alteradoEm.localeCompare(a.alteradoEm);

/** Os tipos do mais usado ao menos usado (empate e nunca usados na ordem da lista) e o último usado (nulo na primeira vez). */
export function tiposPorUso(registros: readonly Usado[]): { ordem: TipoDeRegistroDeCardio[]; ultimo: TipoDeRegistroDeCardio | null } {
  const vezes = (t: TipoDeRegistroDeCardio) => registros.filter((r) => r.tipo === t).length;
  return {
    ordem: TIPOS_DE_REGISTRO.map((t) => t.codigo).sort((a, b) => vezes(b) - vezes(a)),
    ultimo: [...registros].sort(maisNovoPrimeiro)[0]?.tipo ?? null,
  };
}

/** O valor de cada campo na última vez em que ele foi informado neste tipo, como texto do campo. */
export function ultimaVezDoTipo(registros: readonly (Usado & Partial<ValoresDoCardio>)[], tipo: TipoDeRegistroDeCardio): CamposDigitados {
  const textos: CamposDigitados = {};
  for (const r of registros.filter((x) => x.tipo === tipo).sort(maisNovoPrimeiro)) {
    for (const [campo, texto] of Object.entries(textosDoRegistro(tipo, r)) as [CampoDoCardio, string][]) textos[campo] ??= texto;
  }
  return textos;
}

export const METAS_EM_MINUTOS = [20, 30, 40, 60] as const;

/** A meta digitada em "Outro": minutos inteiros de 1 a 600 (as 10 horas do registro); fora disso, nulo. */
export function metaDigitada(texto: string): number | null {
  const min = /^\d{1,3}$/.test(texto.trim()) ? Number(texto) : 0;
  return min >= 1 && min <= 600 ? min : null;
}

/** Segundos da meta do cronômetro contínuo: a escolhida pelo aluno ou o tempo que o treinador pediu. O intervalado tem as fases. */
export const metaDoCronometro = (e: { metaSeg?: number | null; cardio?: Cardio | null }): number | null =>
  e.metaSeg ?? (e.cardio && !fasesDoBloco(e.cardio).length ? tempoTotalDoBloco(e.cardio) : null);
