import type { PaginaInadimplentes } from '../../../src/api/financeiroTipos';
import type { AlunoResumo, AtualizacaoDaLista, NumerosDaConsultoria, PainelTreinador, RecordesDaSemana, SituacaoDaAtualizacao, TagDaConsultoria } from '../../../src/api/tipos';
import { json, TREINADOR, type RespostasApi } from '../../api-falsa';
import { PAINEL_COM_DADOS } from '../../financeiro-falso';

/**
 * Início, lista de alunos, atualizações e Números do teste-guarda "sem faixa vazia" (grupo A), copiados e ampliados de
 * `tela-larga-inicio-alunos.spec.ts`. Relógio em 19/10/2026 (`fixarHoje`). Só dados fictícios.
 */
export const idAluno = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ontem = '2026-10-18';
export const NOMES = Array.from({ length: 24 }, (_, i) => `Aluno fictício ${String(i + 1).padStart(2, '0')}`);

export const TAGS: TagDaConsultoria[] = [
  ['Hipertrofia', '#2B6CD0'], ['Emagrecimento', '#1F8F55'], ['Online', '#9B3FC4'], ['Presencial', '#D9570E'], ['Iniciante', '#B07200'],
  ['Avançado', '#D92D20'], ['Competição', '#C02E93'], ['Retorno', '#138A7E'], ['Família', '#00799E'], ['VIP', '#6B7280'],
  ['Manhã', '#2B6CD0'], ['Noite', '#9B3FC4'],
].map(([nome, cor], i) => ({ id: `t0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, nome, cor, totalAlunos: 3 + i, versao: 1 }));

function situacao(n: number, fase: SituacaoDaAtualizacao['fase'], extra: Partial<SituacaoDaAtualizacao> = {}): SituacaoDaAtualizacao {
  return { id: `b0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, dataAtualizacao: ontem, fase, diasParaData: 0, diasDeAtraso: 0, atrasoAte: null, ...extra };
}
const FASES: SituacaoDaAtualizacao['fase'][] = ['ENVIADA', 'ATRASADA', 'ABERTA', 'REVISADA'];
export const ALUNOS: AlunoResumo[] = NOMES.map((nome, i) => ({
  id: idAluno(i + 1), nome, ativo: true, temAcesso: i % 7 !== 6, planoAtivo: { id: `pl${i}`, titulo: 'Treino de outubro' }, ultimoRegistro: ontem,
  responsavelId: TREINADOR.id, diasDeAtraso: i % 5 === 0 ? 3 + i : null, tags: [TAGS[i % TAGS.length], TAGS[(i + 3) % TAGS.length]].map(({ id, nome: n, cor }) => ({ id, nome: n, cor })),
  atualizacao: situacao(i, FASES[i % 4], FASES[i % 4] === 'ATRASADA' ? { diasParaData: -3, diasDeAtraso: 3 } : FASES[i % 4] === 'ABERTA' ? { diasParaData: 12 } : {}),
}));

const FASE_DA_ABA: Record<string, AtualizacaoDaLista['fase']> = { PARA_REVISAR: 'ENVIADA', ATRASADAS: 'ATRASADA', AVISARAM_ATRASO: 'ATRASADA', PROXIMAS: 'ABERTA' };
const atualizacoesDaAba = (aba: string): AtualizacaoDaLista[] => NOMES.slice(0, 18).map((nome, i) => ({
  id: `b0000000-0000-4000-8000-${String(i).padStart(12, '0')}`, pastaId: `c0000000-0000-4000-8000-${String(i).padStart(12, '0')}`, alunoId: idAluno(i + 1),
  nomeAluno: nome, dataAtualizacao: aba === 'PROXIMAS' ? '2026-10-23' : ontem, fase: FASE_DA_ABA[aba] ?? 'ENVIADA',
  diasParaData: aba === 'PROXIMAS' ? 4 : -1, diasDeAtraso: aba === 'ATRASADAS' || aba === 'AVISARAM_ATRASO' ? 2 + (i % 4) : 0,
  atrasoAte: aba === 'AVISARAM_ATRASO' ? '2026-10-22' : null,
}));

const PAINEL: PainelTreinador = {
  atualizacoesParaRevisar: 18, atualizacoesAtrasadas: 6, atualizacoesAvisaramAtraso: 3, atualizacoesProximas: 9, alunosAtivos: 24,
  alunosSemRegistro: NOMES.slice(10, 16).map((nome, i) => ({ id: idAluno(11 + i), nome, ultimoRegistro: '2026-10-0' + (i + 1) })),
  ultimasExecucoes: NOMES.slice(0, 8).map((nome, i) => ({ aluno: { id: idAluno(i + 1), nome }, data: ontem, sessao: i % 2 ? 'Treino B' : 'Treino A', series: 12 + i })),
  planosTerminando: NOMES.slice(4, 8).map((nome, i) => ({ plano: { id: `pl${4 + i}`, titulo: 'Treino de outubro' }, aluno: { id: idAluno(5 + i), nome }, fim: '2026-10-2' + (i + 1) })),
  pastasARenovar: 4,
  pastasParaRenovar: NOMES.slice(4, 8).map((nome, i) => ({ pasta: { id: `pa${4 + i}`, titulo: 'Pasta de outubro' }, aluno: { id: idAluno(5 + i), nome }, fim: '2026-10-2' + (i + 1) })),
  alunosSemPastaComPeriodo: 2, alunosSemRegistroTotal: 6, alunosSemAcesso: 3, alunosInativos: 3, sessoesConcluidas7Dias: 58,
};
const RECORDES: RecordesDaSemana = {
  de: '2026-10-13', ate: '2026-10-19', total: 5,
  series: NOMES.slice(0, 5).map((nome, i) => ({
    alunoId: idAluno(i + 1), alunoNome: nome, data: ontem, exercicioId: `ex${i}`, exercicioNome: ['Supino reto', 'Agachamento livre', 'Remada curvada', 'Levantamento terra', 'Desenvolvimento'][i],
    recordes: [{ tipo: 'MAIOR_CARGA', carga: 60 + i * 10, repeticoes: 8, valor: 60 + i * 10 }],
  })),
};
const INADIMPLENTES: PaginaInadimplentes = { itens: [], total: 4, cobrancas: 4, valorTotalCentavos: 124_000, pagina: 0 };
export const NUMEROS: NumerosDaConsultoria = {
  meses: ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'].map((mes, i) => ({
    mes, parcial: i === 5, alunosAtivos: 30 + i, atualizacoesNoPrazo: 20 + i, atualizacoesAtrasadas: i,
  })),
  equipe: ['Ana Fictícia', 'Bia Exemplo', 'Caio Teste', 'Duda Modelo', 'Edu Amostra'].map((nome, i) => ({
    usuarioId: `u${i + 1}`, nome, alunosAtivos: 32 - i * 5, limiteDeAlunos: i % 2 ? null : 30, atualizacoesAtrasadas: i, atualizacoesParaRevisar: 5 - i,
  })),
  semResponsavel: { alunosAtivos: 3, atualizacoesAtrasadas: 0, atualizacoesParaRevisar: 1 },
};

/** O que Início, Alunos e Atualizações pedem (um mapa só: as três telas dividem as mesmas fontes). */
export const API_INICIO_E_ALUNOS: RespostasApi = {
  'GET /painel': { corpo: PAINEL },
  'GET /recordes/semana': { corpo: RECORDES },
  'GET /agenda/agendas': { corpo: [] },
  'GET /agenda/compromissos': { corpo: [] },
  'GET /financeiro/painel': { corpo: PAINEL_COM_DADOS },
  'GET /financeiro/inadimplentes/por-aluno': { corpo: INADIMPLENTES },
  'GET /inscricoes/configuracao': { corpo: { aberta: false, codigo: null, link: null, responsavelId: null, texto: null, versao: null } },
  'GET /alunos': { corpo: { itens: ALUNOS, total: ALUNOS.length } },
  'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
  'GET /tags-de-alunos': { corpo: TAGS },
  'GET /atualizacoes/pagina': (p, route) => {
    const itens = atualizacoesDaAba(p.busca.get('situacao') ?? 'PARA_REVISAR');
    return json(route, { itens, total: itens.length });
  },
  'GET /atualizacoes/contagens': { corpo: { PARA_REVISAR: 18, ATRASADAS: 18, AVISARAM_ATRASO: 18, PROXIMAS: 18 } },
  'GET /numeros': { corpo: NUMEROS },
  'GET /notas-de-exercicio/avisos': {
    corpo: {
      avisos: NOMES.slice(0, 4).map((alunoNome, i) => ({
        id: `n${i}`, alunoId: idAluno(i + 1), alunoNome, exercicioNome: 'Supino reto', exercicioUid: 'e1', sessaoUid: 'sa', data: ontem,
        criadoEm: `${ontem}T18:00:00Z`, vistoEm: null, trecho: 'Nota fictícia: banco no furo 4.',
      })),
      totalParaVer: 4,
    },
  },
};
