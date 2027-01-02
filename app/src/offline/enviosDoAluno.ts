import { comoDono } from '../api/dono';
import {
  enviarAgua,
  enviarAparelhosDoAluno,
  enviarCardios,
  enviarMarcacoesDaDieta,
  enviarNotasDeExercicio,
  enviarPreferenciaDeAgua,
  enviarPreferenciaDeMarcacao,
  enviarRegistros,
  enviarRegistrosMobilidade,
  enviarSessoesConcluidas,
  relatarDor,
} from '../api/rotas';
import type { RepositorioLocal } from './repositorioLocal';
import { Sincronizador, type EnvioDeConclusoes } from './sincronizacao';

/** Chamada que só sai com a sessão de quem é dono da fila, mesmo num ciclo que sobreviveu à saída dele. */
export const doDono = <A extends unknown[], R>(usuarioId: string, chamar: (...args: A) => R) =>
  (...args: A): R => comoDono(usuarioId, () => chamar(...args));

/** A fila de envio do aluno ligada às rotas da API: toda chamada leva o dono. */
export function criarSincronizador(
  repositorio: RepositorioLocal,
  usuarioId: string,
  conclusoes: Omit<EnvioDeConclusoes, 'enviar'>,
): Sincronizador {
  const meu = <A extends unknown[], R>(chamar: (...args: A) => R) => doDono(usuarioId, chamar);
  return new Sincronizador(
    repositorio,
    meu(enviarRegistros),
    meu(enviarRegistrosMobilidade),
    { ...conclusoes, enviar: meu(enviarSessoesConcluidas) },
    meu(enviarAgua),
    meu(enviarNotasDeExercicio),
    meu(enviarMarcacoesDaDieta),
    meu(enviarPreferenciaDeMarcacao),
    meu(enviarPreferenciaDeAgua),
    meu(enviarAparelhosDoAluno),
    meu(enviarCardios),
    meu(relatarDor),
  );
}
