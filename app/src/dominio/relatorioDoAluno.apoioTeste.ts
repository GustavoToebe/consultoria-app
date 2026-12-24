import type { RelatorioDoAluno, SessaoPrescrita, TrechoDoPlano, TreinoFeito } from '../api/relatorioTipos';
import type { DiaDeTreino, SerieFeita } from '../api/tipos';

/** Relatório fictício para os testes do domínio e do PDF. Novembro de 2026: 02/11 é segunda e 30/11, segunda. */

export const sessao = (uid: string, nome: string, diaSemana: number | null, frequenciaSemanal: number | null = null, tipo = 'TREINO'): SessaoPrescrita =>
  ({ uid, nome, tipo, diaSemana, frequenciaSemanal });

export const trecho = (de: string, ate: string, sessoes: SessaoPrescrita[], outros: Partial<TrechoDoPlano> = {}): TrechoDoPlano =>
  ({ de, ate, planoVersaoId: `v-${de}`, titulo: 'Hipertrofia', numero: 1, inicioDoPlano: de, semanas: [sessoes], ...outros });

export const serie = (carga: number | null, repeticoes: number | null, outros: Partial<SerieFeita> = {}): SerieFeita =>
  ({ id: 's', serieUid: 'x', tipo: 'WS', papel: 'TRABALHO', trabalho: true, carga, unidade: 'kg', repeticoes, concluida: true, observacao: null, ...outros });

export const dia = (data: string, sessaoUid: string, series: SerieFeita[] = [serie(30, 10)], exercicio = 'Remada fictícia') => ({
  data, sessoes: [{ sessaoUid, sessao: sessaoUid, planoVersaoId: 'v', exercicios: [{ exercicioUid: exercicio, exercicioId: exercicio, nome: exercicio, grupoMuscular: 'Costas', series }] }],
});

/** O que o servidor manda em `feitos` para estes dias (aqui toda série marcada conta como treino). */
export const feitosDe = (dias: readonly DiaDeTreino[]): TreinoFeito[] => dias.flatMap((d) => d.sessoes
  .filter((s) => s.exercicios.some((e) => e.series.some((x) => x.concluida)))
  .map((s) => ({ data: d.data, planoVersaoId: s.planoVersaoId, sessaoUid: s.sessaoUid, nome: s.sessao })));

export const relatorio = (outros: Partial<RelatorioDoAluno> = {}): RelatorioDoAluno => ({
  de: '2026-11-02', ate: '2026-11-22', geradoEm: '2026-12-22T12:00:00Z', programacao: [], pausas: [], pausasConhecidasDesde: '2025-12-22',
  dias: [], feitos: feitosDe(outros.dias ?? []), recordes: [], avaliacoes: [], pesos: [], ...outros,
});

const ABC = [sessao('a', 'Treino A', 1), sessao('b', 'Treino B', 3), sessao('c', 'Treino C', 5), sessao('off', 'Descanso', 7, null, 'DESCANSO')];

/** Três semanas com três treinos de dia definido: 9 previstos, 7 feitos (um deles em outro dia da semana). */
export const setePorNove = (): RelatorioDoAluno => relatorio({
  programacao: [trecho('2026-11-02', '2026-11-22', ABC)],
  dias: [
    dia('2026-11-02', 'a'), dia('2026-11-05', 'b'), dia('2026-11-06', 'c'),
    dia('2026-11-09', 'a'), dia('2026-11-11', 'b'),
    dia('2026-11-16', 'a'), dia('2026-11-18', 'b'),
  ],
});
