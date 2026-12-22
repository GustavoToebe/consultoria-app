import type { Configuracao, Serie, Sessao } from '../api/tipos';
import { papelDe, tipoPorCodigo } from './metodologia';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';

/**
 * "Concluir treino" só com pelo menos uma série marcada (D1 de `docs/planos/treino-concluido-e-compartilhar-21-12.md`).
 * Espelha o servidor (`SessaoConcluidaService`): qualquer série `concluida` da mesma versão, sessão e dia vale, de
 * qualquer tipo (aquecimento e feeder também); não é a contagem "x de y" da D6.
 */

/**
 * `codigo` da recusa do servidor para conclusão sem série marcada: definitiva. A conclusão vira FALHOU e sai da fila,
 * como toda RECUSADO (`aplicarResultadosSessoesConcluidas`); marcar uma série e concluir de novo a destrava.
 */
export const SEM_SERIES_MARCADAS = 'SEM_SERIES_MARCADAS';
/** Motivo do "Concluir treino" e do "Salvar" desabilitados, e o problema que `concluirTreino` devolve. */
export const MOTIVO_SEM_SERIES = 'Marque pelo menos uma série';

/** A sessão tem pelo menos uma série marcada no dia (`feita` = o registro da série está concluído nessa data)? */
export function algumaSerieMarcada(sessao: Pick<Sessao, 'exercicios'>, feita: (serieUid: string) => boolean): boolean {
  return sessao.exercicios.some((e) => e.series.some((s) => feita(s.uid)));
}

/**
 * A série é guia pelo tipo: aquecimento ou preparação (feeder) com `somenteGuia` não desligado, sem técnica, num exercício
 * que não é cardio. Tipo que a metodologia não conhece pede registro. É o `somenteGuiaEfetivo` da API
 * (`IndiceVersao.sessaoSoGuia`); a série com `cardio` também pede registro (o app fica mais exigente, nunca menos).
 * Não é o `ehSerieSomenteGuia` da tela, que trata o exercício feito só de aquecimento como registrável.
 */
function serieDeGuia(s: Pick<Serie, 'tipo' | 'cardio' | 'tecnica'>, cardio: boolean, metodologia: Configuracao): boolean {
  if (cardio || s.cardio || s.tecnica) return false;
  const papel = papelDe(metodologia, s.tipo);
  return (papel === 'AQUECIMENTO' || papel === 'PREPARACAO') && tipoPorCodigo(metodologia, s.tipo)?.somenteGuia !== false;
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

/** O "Concluir treino" fica liberado? Sessão só-guia sempre; as outras com pelo menos uma série marcada. */
export function conclusaoLiberada(sessao: Pick<Sessao, 'exercicios'>, metodologia: Configuracao | null | undefined, feita: (serieUid: string) => boolean): boolean {
  return sessaoSoGuia(sessao, metodologia) || algumaSerieMarcada(sessao, feita);
}

/**
 * A mesma regra sobre os registros de série (do aparelho e do servidor, já fundidos): a trava de `concluirTreino`, lida
 * na hora de concluir, porque o "Salvar" marca as preenchidas logo antes e a tela ainda não as vê.
 */
export function treinoTemSerieMarcada(
  registros: readonly { planoVersaoId: string; sessaoUid: string; data: string; concluida: boolean }[],
  treino: { planoVersaoId: string; sessaoUid: string; data: string },
): boolean {
  return registros.some((r) => r.concluida && r.planoVersaoId === treino.planoVersaoId && r.sessaoUid === treino.sessaoUid && r.data === treino.data);
}
