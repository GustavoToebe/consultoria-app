import type { Configuracao, Serie, Sessao } from '../api/tipos';
import { papelDe } from './metodologia';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';

/**
 * "Concluir treino" só com pelo menos uma série marcada (D1 de `docs/planos/treino-concluido-e-compartilhar-21-12.md`).
 * Espelha o servidor (`SessaoConcluidaService`): vale a série `concluida` da mesma versão, sessão e dia que não seja
 * aquecimento nem feeder (23/12: anotá-los é opcional e não libera a conclusão).
 */

/**
 * `codigo` da recusa do servidor para conclusão sem série marcada: definitiva. A conclusão vira FALHOU e sai da fila,
 * como toda RECUSADO (`aplicarResultadosSessoesConcluidas`); marcar uma série e concluir de novo a destrava.
 */
export const SEM_SERIES_MARCADAS = 'SEM_SERIES_MARCADAS';
/** Motivo do "Concluir treino" e do "Salvar" desabilitados, e o problema que `concluirTreino` devolve. */
export const MOTIVO_SEM_SERIES = 'Marque pelo menos uma série';
/** O mesmo para quem só marcou aquecimento ou feeder: sem isto o app diria que nada foi marcado. */
const MOTIVO_SO_AQUECIMENTO = 'Marque pelo menos uma série além do aquecimento e do feeder';

/** O motivo do "Concluir treino" travado, conforme o que já está marcado. */
export function motivoSemSeries(sessao: Pick<Sessao, 'exercicios'>, feita: (serieUid: string) => boolean): string {
  return sessao.exercicios.some((e) => e.series.some((s) => feita(s.uid))) ? MOTIVO_SO_AQUECIMENTO : MOTIVO_SEM_SERIES;
}

/** A sessão tem pelo menos uma série que conta marcada no dia (`feita` = o registro da série está concluído nessa data)? */
export function algumaSerieMarcada(sessao: Pick<Sessao, 'exercicios'>, metodologia: Configuracao | null | undefined, feita: (serieUid: string) => boolean): boolean {
  const m = metodologia ?? CONFIGURACAO_PADRAO;
  return sessao.exercicios.some((e) => e.series.some((s) => feita(s.uid) && !serieDeGuia(s, e.modalidade === 'CARDIO', m)));
}

/**
 * A série é guia pelo tipo: aquecimento ou preparação (feeder), sem técnica, num exercício que não é cardio; anotá-la é
 * opcional, com o interruptor "Anotar aquecimento e feeder" ligado ou não. Tipo que a metodologia não conhece pede registro.
 * Mesmo critério da API (`IndiceVersao.sessaoSoGuia`); a série com `cardio` também pede registro (o app fica mais exigente, nunca menos).
 * Não é o `ehSerieSomenteGuia` da tela, que trata o exercício feito só de aquecimento como registrável.
 */
function serieDeGuia(s: Pick<Serie, 'tipo' | 'cardio' | 'tecnica'>, cardio: boolean, metodologia: Configuracao): boolean {
  if (cardio || s.cardio || s.tecnica) return false;
  const papel = papelDe(metodologia, s.tipo);
  return papel === 'AQUECIMENTO' || papel === 'PREPARACAO';
}

/**
 * Sessão só-guia (Aquecimento, FS; decisão do Gustavo de 21/12): nenhuma série da sessão pede registro, inclusive a sessão
 * sem série nenhuma. Ela conclui sem série marcada (não há o que registrar); as outras pedem pelo menos uma. Mesmo critério
 * do servidor, nível de sessão (os casos se repetem em `conclusaoComSeries.test.ts`).
 */
export function sessaoSoGuia(sessao: Pick<Sessao, 'exercicios'>, metodologia?: Configuracao | null): boolean {
  const m = metodologia ?? CONFIGURACAO_PADRAO;
  return sessao.exercicios.every((e) => e.series.every((s) => serieDeGuia(s, e.modalidade === 'CARDIO', m)));
}

/** O "Concluir treino" fica liberado? Sessão só-guia sempre; as outras com pelo menos uma série marcada que não seja de guia. */
export function conclusaoLiberada(sessao: Pick<Sessao, 'exercicios'>, metodologia: Configuracao | null | undefined, feita: (serieUid: string) => boolean): boolean {
  return sessaoSoGuia(sessao, metodologia) || algumaSerieMarcada(sessao, metodologia, feita);
}

/**
 * A mesma regra sobre os registros de série (do aparelho e do servidor, já fundidos): a trava de `concluirTreino`, lida
 * na hora de concluir, porque o "Salvar" marca as preenchidas logo antes e a tela ainda não as vê. Sem a `sessao` (o plano
 * do aparelho é de outra versão) qualquer série vale e o servidor decide.
 */
export function treinoTemSerieMarcada(
  registros: readonly { planoVersaoId: string; sessaoUid: string; serieUid: string; data: string; concluida: boolean }[],
  treino: { planoVersaoId: string; sessaoUid: string; data: string },
  sessao?: Pick<Sessao, 'exercicios'>,
  metodologia?: Configuracao | null,
): boolean {
  const marcadas = new Set(registros
    .filter((r) => r.concluida && r.planoVersaoId === treino.planoVersaoId && r.sessaoUid === treino.sessaoUid && r.data === treino.data)
    .map((r) => r.serieUid));
  return sessao ? algumaSerieMarcada(sessao, metodologia, (uid) => marcadas.has(uid)) : marcadas.size > 0;
}
