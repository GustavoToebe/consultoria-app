import type { DiaDeTreino, PaginaDeTreinosConcluidos, SerieFeita, TreinoConcluidoDaLista } from '../../../src/api/tipos';
import type { RespostasApi } from '../../api-falsa';
import { idAluno, NOMES, TAGS } from './inicio-e-alunos';

/**
 * Treinos concluídos dos últimos 7 dias (`/treinador/treinos-concluidos`, Frente 5) do teste-guarda "sem faixa vazia" (grupo A):
 * uma página cheia (20 de 40), com e sem selos, sessões com e sem dia fixo. Relógio em 19/10/2026. Só dados fictícios.
 */
const SESSOES = ['Costas', 'Pernas', 'Peito e tríceps', 'Ombros', 'Full body'];

const ITENS: TreinoConcluidoDaLista[] = Array.from({ length: 20 }, (_, i) => ({
  aluno: { id: idAluno(i + 1), nome: NOMES[i] },
  sessao: {
    id: `c0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, planoVersaoId: `v${i}`, sessaoUid: `s${i}`, sessaoNome: SESSOES[i % SESSOES.length],
    data: `2026-10-${String(19 - Math.floor(i / 4)).padStart(2, '0')}`, concluida: true, resultado: i % 5 === 3 ? 'PARCIAL' : 'COMPLETA',
    duracaoSegundos: i % 6 === 5 ? null : 2400 + i * 120, comentario: i === 0 ? 'Observação fictícia: treino rendeu bem hoje.' : null, nome: null, inicioEm: i % 6 === 5 ? null : `2026-10-${String(19 - Math.floor(i / 4)).padStart(2, '0')}T${String(9 + (i % 10)).padStart(2, '0')}:00:00Z`,
    esforco: i === 0 ? 8 : null, comNota: i % 3 === 0, midias: 0, vistoEm: null, restrito: false,
  },
  sessaoDiaSemana: i % 4 === 3 ? null : (i % 7) + 1,
  seriesFeitas: 12 + (i % 5), seriesPrevistas: 16,
  recordes: i % 4 === 0 ? [{ exercicioId: `e${i}`, exercicioNome: 'Supino fictício', recordes: [{ tipo: 'MAIOR_CARGA', carga: 60 + i, repeticoes: 8, valor: 60 + i }] }] : [],
  comObservacao: i % 3 === 0,
}));

const PAGINA: PaginaDeTreinosConcluidos = {
  de: '2026-10-13', ate: '2026-10-19', totalDoPeriodo: 40, total: 40, pagina: 0, tamanho: 20,
  alunos: NOMES.map((nome, i) => ({ id: idAluno(i + 1), nome })), itens: ITENS,
};

export const API_DOS_TREINOS_CONCLUIDOS: RespostasApi = {
  'GET /treinos-concluidos': { corpo: PAGINA },
  'GET /tags-de-alunos': { corpo: TAGS },
};

/**
 * O registro do primeiro treino aberto no modal (11/12; a observação e o esforço estão no item): recorde, exercícios com séries em selos e
 * notas em dois deles. O primeiro da lista é do `idAluno(1)` (sessão `s0` da versão `v0`, 19/10).
 */
const ID = idAluno(1);
const PRIMEIRO = ITENS[0];
const serie = (id: string, tipo: string, papel: SerieFeita['papel'], carga: number, repeticoes: number): SerieFeita =>
  ({ id, serieUid: id, tipo, papel, trabalho: papel === 'TRABALHO', carga, unidade: 'kg', repeticoes, concluida: true, observacao: null });
const EXERCICIOS = ['Supino fictício', 'Crucifixo fictício', 'Desenvolvimento fictício', 'Elevação lateral fictícia', 'Tríceps fictício'];
const DIA: DiaDeTreino[] = [{
  data: PRIMEIRO.sessao.data,
  sessoes: [{
    sessaoUid: PRIMEIRO.sessao.sessaoUid, sessao: SESSOES[0], planoVersaoId: PRIMEIRO.sessao.planoVersaoId,
    exercicios: EXERCICIOS.map((nome, i) => ({
      exercicioUid: `ex${i}`, exercicioId: `e${i}`, nome,
      series: [serie(`${i}a`, 'Feeder', 'PREPARACAO', 20 + i, 10), serie(`${i}b`, 'Working', 'TRABALHO', 40 + i, 8), serie(`${i}c`, 'Back off', 'POS_TRABALHO', 30 + i, 12)],
    })),
  }],
}];
const nota = (i: number, texto: string) => ({
  id: `n${i}`, planoVersaoId: PRIMEIRO.sessao.planoVersaoId, sessaoUid: PRIMEIRO.sessao.sessaoUid, exercicioUid: `ex${i}`, exercicioId: `e${i}`,
  exercicioNome: EXERCICIOS[i], data: PRIMEIRO.sessao.data, texto, vistoEm: null,
});

export const API_DO_REGISTRO: RespostasApi = {
  ...API_DOS_TREINOS_CONCLUIDOS,
  [`GET /alunos/${ID}/execucoes`]: { corpo: DIA },
  [`GET /alunos/${ID}/notas-de-exercicio`]: { corpo: { notas: [nota(1, 'Nota fictícia: fiz em um banco mais baixo.'), nota(3, 'Nota fictícia: senti o ombro.')], regraNotaNoTreino: null } },
  [`GET /alunos/${ID}/trocas-de-exercicio`]: { corpo: { de: '2026-10-13', ate: '2026-10-19', trocas: [] } },
  [`PUT /alunos/${ID}/sessoes-concluidas/${PRIMEIRO.sessao.id}/notas/visto`]: (_p, route) => route.fulfill({ status: 204 }),
};
