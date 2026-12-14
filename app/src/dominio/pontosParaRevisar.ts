import type { ConteudoTreino, Problema, Sessao } from '../api/tipos';
import { agrupar, type GrupoDeSeries } from './agrupamento';
import { descansoDoClusterPendente } from './camposDaSerie';
import { textoDosProblemas } from './problemasDoPlano';
import { descansoSoDoGrupo } from './textoDoGrupo';

/**
 * Pontos para revisar do editor de treino: avisos que não travam publicar (os erros bloqueantes vêm de `Problema`).
 * Hoje só o cluster sem descanso (`camposDaSerie.descansoDoClusterPendente`, aviso âmbar que não trava o salvar): sem ele
 * o aluno não tem o timer entre os blocos. O descanso das demais séries é opcional e não gera ponto. Ficam fora o cardio e o
 * membro de grupo cujo descanso é só do grupo (superset, circuito e afins).
 */

export const TEXTO_FALTA_DESCANSO = 'Falta o descanso';

export interface PontoParaRevisar {
  sessaoUid: string;
  sessaoIndice: number;
  exercicioUid: string;
  exercicioNome: string;
  /** 1ª série do bloco (a aba a abrir). */
  serieUid: string;
  /** Índice base 0 do bloco (de `agrupar`), o mesmo da tabela de séries do editor. */
  bloco: number;
  /** "Agachamento livre · Série 5 sem descanso": o número é o do bloco. */
  texto: string;
  /** Campo da 1ª série do bloco sem descanso: `sessoes[i].exercicios[j].series[k].descansoSegundos`. */
  caminho: string;
}

const semDescanso = (s: GrupoDeSeries['series'][number]) => descansoDoClusterPendente(s);

/** O bloco tem alguma série (fora do cardio) sem descanso. */
export function blocoSemDescanso(grupo: GrupoDeSeries): boolean {
  return grupo.series.some(semDescanso);
}

export function pontosDaSessao(s: Sessao, indice: number): PontoParaRevisar[] {
  const grupos = new Map((s.grupos ?? []).map((g) => [g.uid, g]));
  return s.exercicios.flatMap((e, j) => {
    const grupo = e.grupoUid ? grupos.get(e.grupoUid) : undefined;
    if (e.modalidade === 'CARDIO' || (grupo && descansoSoDoGrupo(grupo))) return [];
    const nome = e.nome?.trim() || `Exercício ${j + 1}`;
    return agrupar(e.series).flatMap((g, b) => {
      const k = g.series.findIndex(semDescanso);
      if (k < 0) return [];
      return [{
        sessaoUid: s.uid, sessaoIndice: indice, exercicioUid: e.uid, exercicioNome: nome,
        serieUid: g.series[0].uid, bloco: b,
        texto: `${nome} · Série ${b + 1} sem descanso`,
        caminho: `sessoes[${indice}].exercicios[${j}].series[${g.inicio + k}].descansoSegundos`,
      }];
    });
  });
}

/** Do plano inteiro: com semanas, de todas, com o caminho `semanas[w].sessoes[i]…` (o `sessaoIndice` é o da semana). */
export function pontosDoPlano(c: Pick<ConteudoTreino, 'sessoes' | 'semanas'>): PontoParaRevisar[] {
  if (c.semanas?.length) {
    return c.semanas.flatMap((w, k) => (w.sessoes ?? []).flatMap((s, i) => pontosDaSessao(s, i).map((p) => ({ ...p, caminho: `semanas[${k}].${p.caminho}` }))));
  }
  return c.sessoes.flatMap((s, i) => pontosDaSessao(s, i));
}

export function textoDosPontos(n: number): string {
  return `${n} ${n === 1 ? 'ponto' : 'pontos'} para revisar`;
}

/** `P`: o ponto para revisar de cada editor (o do treino; na mobilidade, a pendência que só avisa). */
export interface ResumoDasPendencias<P = PontoParaRevisar> {
  total: number;
  tom: 'sucesso' | 'atencao' | 'perigo';
  /** Sem o "· Ir à primeira pendência": quem mostra acrescenta quando há `alvo`. */
  texto: string;
  /** Erro bloqueante primeiro (o editor usa `primeiraPendencia`); sem erro, o 1º ponto; nulo sem nada. */
  alvo: { tipo: 'erro' } | { tipo: 'ponto'; ponto: P } | null;
}

/**
 * O selo das Sessões. Modelo: "N pendências" (erros + pontos; vermelho com erro, âmbar só com pontos) ou "Sem pendências".
 * Plano do aluno: "N problemas para publicar" (só os erros) quando há erro, senão "N pontos para revisar" ou "Pronto para publicar".
 */
export function resumoDasPendencias<P = PontoParaRevisar>(p: { erros: readonly Problema[]; pontos: readonly P[]; modelo: boolean }): ResumoDasPendencias<P> {
  const erros = p.erros.length;
  const total = erros + p.pontos.length;
  if (total === 0) return { total, tom: 'sucesso', texto: p.modelo ? 'Sem pendências' : 'Pronto para publicar', alvo: null };
  const tom = erros > 0 ? 'perigo' : 'atencao';
  const alvo = erros > 0 ? { tipo: 'erro' as const } : { tipo: 'ponto' as const, ponto: p.pontos[0] };
  const texto = p.modelo
    ? `${total} ${total === 1 ? 'pendência' : 'pendências'}`
    : erros > 0 ? textoDosProblemas(erros) : textoDosPontos(p.pontos.length);
  return { total, tom, texto, alvo };
}
