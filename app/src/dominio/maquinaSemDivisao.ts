/**
 * "Minha máquina não divide o peso" (`docs/planos/perfil-de-resistencia.md`, D28): o treinador pediu o peso por ponto e a máquina
 * do aluno não tem isso. A escolha fica no cadastro da máquina (vale nas próximas vezes, em qualquer aparelho) e dá para desfazer;
 * a série se lança pelo peso total, como sempre, com o pedido em texto. Cada série feita assim leva a marca (`montagem.semDivisao`),
 * que é o que o treinador lê: mudar a escolha depois não reescreve o que já foi feito. Regra pura.
 */
import type { PontoDaDivisao, TreinoAtual } from '../api/tipos';
import { lerMontagem, maquinaDoExercicio, temAnilhas, type AjusteDoAparelho, type Aparelho, type MontagemDoAparelho } from './aparelho';
import { perfilDaSerie } from './perfilDeResistencia';
import { cabeNosPontos } from './pesoPorPonto';
import { todasAsSessoes } from './semanasDoTreino';

/**
 * A máquina que a série usa, se o aluno disse que ela não divide o peso; nulo se divide (ou se ele não disse). A série já lançada
 * ponto a ponto continua por ponto: a escolha não apaga peso nenhum.
 */
export function maquinaSemDivisao<T extends Aparelho>(
  aparelhos: readonly T[], exercicioId: string, montagem: MontagemDoAparelho | null | undefined, divisao: readonly PontoDaDivisao[],
): T | null {
  const id = montagem?.aparelhoId ?? maquinaDoExercicio(aparelhos, exercicioId)?.id;
  const maquina = aparelhos.find((a) => a.id === id);
  if (!maquina?.semDivisao) return null;
  return montagem && temAnilhas(montagem) && cabeNosPontos(montagem, divisao) ? null : maquina;
}

/** Os ajustes (banco, encosto) que a máquina já guarda: os da última vez neste exercício, senão os mais recentes dela. */
export const ajustesGuardados = (maquina: Aparelho | undefined, exercicioId: string | null): AjusteDoAparelho[] =>
  (exercicioId ? maquina?.ultimas[exercicioId]?.montagem.ajustes : null) ?? maquina?.ajustes ?? [];

/**
 * O registro com a marca em dia: entra na série que pedia o peso por ponto e foi feita numa máquina que não divide; sai de qualquer
 * outra (a montagem copiada da última vez pode trazê-la). `gravada` é a montagem da série já feita: corrigi-la depois de desfazer a
 * escolha não apaga a marca do dia, a não ser que o peso passe a ser lançado por ponto. Sem o plano da série não se sabe o que ele pedia: fica como veio.
 */
export function comMarcaDeSemDivisao<T extends {
  planoVersaoId: string; exercicioUid: string; serieUid: string; exercicioId: string | null;
  carga: number | null; repeticoes: number | null; concluida: boolean; montagem?: MontagemDoAparelho | null;
}>(dados: T, aparelhos: readonly Aparelho[], treino: Pick<TreinoAtual, 'versaoId' | 'conteudo'> | null | undefined, gravada?: MontagemDoAparelho | null): T {
  if (!dados.exercicioId || treino?.versaoId !== dados.planoVersaoId) return dados;
  const exercicio = todasAsSessoes(treino.conteudo).flatMap((s) => s.exercicios ?? []).find((e) => e.uid === dados.exercicioUid && e.series.some((s) => s.uid === dados.serieUid));
  const serie = exercicio?.series.find((s) => s.uid === dados.serieUid);
  if (!exercicio || !serie) return dados;
  const montagem = lerMontagem(dados.montagem);
  // Alternativa do dia: o pedido é da máquina do exercício do plano.
  const divisao = exercicio.exercicioId === dados.exercicioId ? perfilDaSerie(exercicio, serie)?.divisao : null;
  const temRegistro = dados.concluida || dados.carga != null || dados.repeticoes != null;
  const maquina = divisao?.length && temRegistro ? maquinaSemDivisao(aparelhos, dados.exercicioId, montagem, divisao) : null;
  if (maquina) {
    const base = montagem ?? { aparelhoId: maquina.id, apelido: maquina.apelido, ajustes: ajustesGuardados(maquina, dados.exercicioId), esquerdo: [], direito: [] };
    return { ...dados, montagem: { ...base, semDivisao: true } };
  }
  if (!montagem?.semDivisao) return dados;
  if (divisao?.length && gravada?.semDivisao && gravada.aparelhoId === montagem.aparelhoId && !temAnilhas(montagem)) return dados;
  const { semDivisao: _, ...semMarca } = montagem;
  return { ...dados, montagem: semMarca };
}
