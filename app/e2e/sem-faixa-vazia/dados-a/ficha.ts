import type { AvaliacaoFisica } from '../../../src/api/avaliacaoFisicaTipos';
import type { CobrancaResponse, ContratacaoResponse } from '../../../src/api/financeiroTipos';
import type { AlunoDetalhe, Atualizacao, DiaDeTreino, EvolucaoRespostas, ItemDeAtividade, Lesao, MarcacoesDaDieta, PastaResumo, PlanoResumo, RegistroPeso } from '../../../src/api/tipos';
import { SESSOES_COM_DIAS } from '../../aluno';
import { ALUNO, erroApi, type RespostasApi } from '../../api-falsa';
import { BIBLIOTECA } from '../../editor-inspetor.dados';
import { ALUNO_FINANCEIRO_ID, COBRANCA_ATRASADA, estadoDoResponsavel, estadoFinanceiro, rotasDoFinanceiro, rotasDoResponsavel } from '../../financeiro-falso';

/**
 * Ficha do aluno (todas as abas) do teste-guarda "sem faixa vazia" (grupo A), a partir de `tela-larga-ficha.spec.ts`, com
 * mais pastas, lesões, medidas e registros. Relógio em 19/10/2026 (`fixarHoje`). Só dados fictícios.
 */
export const ID_DA_FICHA = ALUNO_FINANCEIRO_ID;
const ID = ID_DA_FICHA;
export const NOME_DA_FICHA = ALUNO.nome;

const FICHA: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: '(45) 90000-0000', objetivo: 'Ganhar força e melhorar o condicionamento.',
  observacoes: 'Prefere treinar de manhã. Viaja a trabalho uma semana por mês.',
  cpf: null, endereco: null, ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: 30, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false, ultimoAcesso: { tipo: 'LOGIN', em: '2026-10-17T15:30:00Z' }, instagram: 'aluno.ficticio',
};

const pasta = (n: number, mes: string, titulo: string, concluida: boolean): PastaResumo => ({
  id: `f0000000-0000-4000-8000-0000000000a${n}`, alunoId: ID, titulo, inicio: `2026-${mes}-01`, fim: `2026-${mes}-28`, concluidaEm: concluida ? `2026-${mes}-28T20:00:00Z` : null,
});
const PASTAS: PastaResumo[] = [
  pasta(1, '10', 'Pasta de outubro', false), pasta(2, '09', 'Pasta de setembro', true), pasta(3, '08', 'Pasta de agosto', true),
  pasta(4, '07', 'Pasta de julho', true), pasta(5, '06', 'Pasta de junho', true), pasta(6, '05', 'Pasta de maio', true),
];
const PASTA_ATUAL = PASTAS[0];
const plano = (id: string, titulo: string, pastaId: string): PlanoResumo => ({
  id, alunoId: ID, pastaId, titulo, inicio: '2026-10-01', fim: '2026-10-30', ativo: pastaId === PASTA_ATUAL.id, versaoPublicada: 1,
  publicadoEm: '2026-10-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 2,
});
const MESES = ['outubro', 'setembro', 'agosto', 'julho', 'junho', 'maio'];

const ATUALIZACAO: Atualizacao = {
  id: 'b0000000-0000-4000-8000-0000000000b1', pastaId: PASTA_ATUAL.id, alunoId: ID, nomeAluno: ALUNO.nome, dataAtualizacao: '2026-10-28',
  fase: 'ENVIADA', diasParaData: 9, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null, questionarioVersaoNumero: 1,
  questionarioVersaoId: null, questionarioNome: null, modelo: null, respostas: null, enviadaEm: '2026-10-18T12:00:00Z', feedback: null, versao: 1, resumo: null,
};

const serie = (n: number, carga: number, reps: number) => ({
  id: `s${n}`, serieUid: `su${n}`, tipo: 'WS', trabalho: true, carga, unidade: 'kg', repeticoes: reps, concluida: true, observacao: null,
});
const dia = (data: string, i: number): DiaDeTreino => ({
  data,
  sessoes: [{
    sessaoUid: `sessao-${i % 2}`, sessao: i % 2 ? 'Treino B' : 'Treino A', planoVersaoId: 'v1',
    exercicios: [
      { exercicioUid: 'e1', exercicioId: 'ex1', nome: 'Supino reto', grupoMuscular: 'Peito', series: [serie(1, 60 + i, 10), serie(2, 60 + i, 8)] },
      { exercicioUid: 'e2', exercicioId: 'ex2', nome: 'Agachamento livre', grupoMuscular: 'Pernas', series: [serie(3, 80 + i, 8)] },
      { exercicioUid: 'e3', exercicioId: 'ex3', nome: 'Remada curvada', grupoMuscular: 'Costas', series: [serie(4, 50 + i, 10), serie(5, 50 + i, 10)] },
    ],
  }],
});
const DIAS = ['2026-09-15', '2026-09-17', '2026-09-22', '2026-09-24', '2026-09-29', '2026-10-01', '2026-10-06', '2026-10-08', '2026-10-13', '2026-10-15', '2026-10-17'].map(dia);

const PESOS: RegistroPeso[] = ['2026-06-01', '2026-06-20', '2026-07-05', '2026-07-20', '2026-08-01', '2026-08-20', '2026-09-05', '2026-09-20', '2026-10-05', '2026-10-17'].map((data, i) => ({
  id: `p${i}`, data, pesoKg: 86 - i * 0.5, variacao: i ? -0.5 : null, observacao: null,
}));

const medidas = (k: number) => ({
  bracoDireito: 36 + k, bracoEsquerdo: 35.5 + k, peitoral: 102 - k, cintura: 88 - k, abdomen: 90 - k, quadril: 101 - k,
  coxaDireita: 58, coxaEsquerda: 57.5, panturrilhaDireita: 38, panturrilhaEsquerda: 37.5,
});
const AVALIACOES: AvaliacaoFisica[] = ['2026-10-05', '2026-09-05', '2026-08-05', '2026-07-05'].map((data, i) => ({
  id: `av${i}`, data, medidas: medidas(3 - i), observacao: null, pesoKg: 81 + i, versao: 1, criadoEm: `${data}T12:00:00Z`, alteradoEm: `${data}T12:00:00Z`,
}));

const EVOLUCAO: EvolucaoRespostas = {
  limite: 12, atualizacoes: 6,
  series: [
    { perguntaId: 'q1', tipo: 'NOTA', rotulo: 'Como foi a semana de treinos?', rotuloCurto: 'Treinos', unidade: null, casas: null, min: 0, max: 10, pontos: [] },
    { perguntaId: 'q2', tipo: 'NOTA', rotulo: 'Qualidade do sono', rotuloCurto: 'Sono', unidade: null, casas: null, min: 0, max: 10, pontos: [] },
    { perguntaId: 'q3', tipo: 'NUMERO', rotulo: 'Passos por dia (média)', rotuloCurto: 'Passos', unidade: 'passos', casas: 0, min: null, max: null, pontos: [] },
    { perguntaId: 'q4', tipo: 'NOTA', rotulo: 'Disposição', rotuloCurto: 'Disposição', unidade: null, casas: null, min: 0, max: 10, pontos: [] },
  ].map((s, k) => ({
    ...s, tipo: s.tipo as 'NOTA' | 'NUMERO',
    pontos: ['2026-05-30', '2026-06-30', '2026-07-30', '2026-08-30', '2026-09-30', '2026-10-15'].map((data, i) => ({ atualizacaoId: `at${i}`, data, valor: k === 2 ? 7000 + i * 600 : 5 + ((i + k) % 4) })),
  })),
};

const agora = new Date('2026-10-19T12:00:00-03:00').getTime();
const ATIVIDADE: ItemDeAtividade[] = [
  ...Array.from({ length: 6 }, (_, i): ItemDeAtividade => ({ tipo: 'TREINO_CONCLUIDO', titulo: 'Treino concluído', quando: new Date(agora - (2 + i * 2) * 86_400_000).toISOString(), destino: null })),
  { tipo: 'PESO_REGISTRADO', titulo: 'Peso registrado', quando: new Date(agora - 2 * 86_400_000).toISOString(), destino: null },
  { tipo: 'PLANO_PUBLICADO', titulo: 'Plano publicado', quando: new Date(agora - 18 * 86_400_000).toISOString(), destino: { tipo: 'PASTA', id: PASTA_ATUAL.id } },
];

const lesao = (id: string, regiao: string, p: Partial<Lesao> = {}): Lesao => ({
  id, regiao, descricao: null, dataInicio: null, dataFim: null, situacao: 'RECUPERADA', observacao: null, ...p,
});
const LESOES = [
  lesao('l1', 'Ombro direito', { descricao: 'Tendinite', situacao: 'ATIVA', dataInicio: '2026-10-01', observacao: 'Evitar desenvolvimento acima da cabeça até a liberação do fisioterapeuta.' }),
  lesao('l2', 'Joelho esquerdo', { descricao: 'Entorse leve', dataInicio: '2026-03-01', dataFim: '2026-05-15' }),
  lesao('l3', 'Lombar', { descricao: 'Desconforto após terra', dataInicio: '2025-11-10', dataFim: '2025-12-20' }),
  lesao('l4', 'Punho esquerdo', { descricao: 'Sobrecarga', dataInicio: '2025-06-01', dataFim: '2025-07-01' }),
];

const CONTRATACAO: ContratacaoResponse = {
  id: 'e0000000-0000-4000-8000-0000000000d1', alunoId: ID, planoComercialId: 'b0000000-0000-4000-8000-0000000000d1',
  planoNome: 'Trimestral', periodicidade: 'TRIMESTRAL', valorCentavos: 99_700, motivoValor: null, inicio: '2026-10-19', diaVencimento: 19,
  situacao: 'ATIVA', encerradaEm: null, criadoEm: '2026-10-19T12:00:00Z', versao: 0, minimoAte: null,
  terminoVigencia: '2027-01-19', diasRestantesVigencia: 92, alertaRenovacao: 'EM_DIA',
};
const COBRANCA: CobrancaResponse = {
  ...COBRANCA_ATRASADA, id: 'c0000000-0000-4000-8000-0000000000e1', contratacaoId: CONTRATACAO.id, alunoId: ID, alunoNome: ALUNO.nome,
  planoNome: 'Trimestral', competencia: '2026-10-19', vencimento: '2026-10-19', valorCentavos: 99_700, situacao: 'ABERTA', vencida: false, diasDeAtraso: null,
  pagoEm: null, forma: null,
};

/** Marcação de alimentos em 4 dos 7 dias (o café da manhã e o jantar ficam em parte em alguns), para o cartão "Adesão da dieta". */
const REFEICOES_MARCADAS = [{ uid: 'r1', nome: 'Café da manhã', itens: 3 }, { uid: 'r2', nome: 'Almoço', itens: 4 }, { uid: 'r3', nome: 'Jantar', itens: 3 }];
const marcados = (porRefeicao: [string, number][]) => porRefeicao.flatMap(([refeicaoUid, n]) => Array.from({ length: n }, (_, i) => ({
  refeicaoUid, opcaoUid: `${refeicaoUid}-o1`, itemUid: `${refeicaoUid}-i${i}`, kcal: 150, proteina: 10, carboidrato: 15, gordura: 5, substituto: null,
})));
export const MARCACOES_DA_DIETA: MarcacoesDaDieta = {
  ativa: true,
  dias: ([['2026-10-14', [['r1', 2], ['r2', 4], ['r3', 3]]], ['2026-10-16', [['r1', 3], ['r2', 4], ['r3', 1]]],
    ['2026-10-17', [['r1', 1], ['r2', 4], ['r3', 3]]], ['2026-10-19', [['r1', 3], ['r2', 4]]]] as [string, [string, number][]][])
    .map(([data, m]) => ({ data, marcados: marcados(m), refeicoes: REFEICOES_MARCADAS })),
};

/** Monta as rotas na hora (o estado do financeiro falso é mutável: cada página recebe o seu). */
export function apiDaFicha(): RespostasApi {
  return {
    ...rotasDoFinanceiro(estadoFinanceiro({ contratacoes: [CONTRATACAO], cobrancas: [COBRANCA] })), ...rotasDoResponsavel(estadoDoResponsavel()),
    'GET /consultoria': { corpo: { marca: null, versao: 1, diasAtualizacaoPadrao: 30 } },
    [`GET /alunos/${ID}`]: { corpo: FICHA },
    [`GET /alunos/${ID}/anamneses`]: { corpo: [] },
    [`GET /alunos/${ID}/lesoes`]: { corpo: LESOES },
    [`GET /alunos/${ID}/pastas`]: { corpo: PASTAS },
    [`GET /alunos/${ID}/pastas/vigente`]: { corpo: { pasta: PASTA_ATUAL } },
    [`GET /alunos/${ID}/planos-treino`]: { corpo: PASTAS.map((p, i) => plano(`t${i}`, `Treino de ${MESES[i]}`, p.id)) },
    [`GET /alunos/${ID}/planos-dieta`]: { corpo: PASTAS.map((p, i) => plano(`d${i}`, `Dieta de ${MESES[i]}`, p.id)) },
    [`GET /alunos/${ID}/planos-mobilidade`]: { corpo: [] },
    'GET /planos-treino/t0/versoes/1': { corpo: { id: 'vt0', planoId: 't0', numero: 1, titulo: 'Treino de outubro', inicio: '2026-10-01', fim: '2026-10-28', publicadoEm: '2026-10-01T12:00:00Z', conteudo: { objetivo: null, orientacoes: null, sessoes: SESSOES_COM_DIAS } } },
    'GET /planos-dieta/d0/versoes/1': { corpo: { id: 'vd0', planoId: 'd0', numero: 1, titulo: 'Dieta de outubro', inicio: null, fim: null, publicadoEm: '2026-10-01T12:00:00Z', conteudo: { aguaLitros: 3 } } },
    [`GET /alunos/${ID}/atualizacao`]: { corpo: ATUALIZACAO },
    [`GET /alunos/${ID}/atualizacoes`]: { corpo: [ATUALIZACAO] },
    [`GET /alunos/${ID}/atualizacoes/evolucao`]: { corpo: EVOLUCAO },
    [`GET /alunos/${ID}/execucoes`]: { corpo: DIAS },
    [`GET /alunos/${ID}/mobilidade/registros`]: { corpo: [] },
    [`GET /alunos/${ID}/agua`]: { corpo: ['2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16', '2026-10-17', '2026-10-18'].map((data, i) => ({ data, aguaMl: 1500 + i * 300 })) },
    [`GET /alunos/${ID}/marcacoes-da-dieta`]: { corpo: MARCACOES_DA_DIETA },
    [`GET /alunos/${ID}/sessoes-concluidas`]: {
      corpo: {
        totalConcluidos: 11,
        sessoes: DIAS.slice(-8).map((d, i) => ({
          id: `sc${i}`, planoVersaoId: 'v1', sessaoUid: `sessao-${i % 2}`, sessaoNome: i % 2 ? 'Treino B' : 'Treino A', data: d.data, concluida: true,
          resultado: 'COMPLETA', duracaoSegundos: 3600 + i * 300, comentario: i === 7 ? 'Senti o ombro no fim do treino.' : null, vistoEm: i < 4 ? `${d.data}T22:00:00Z` : null,
        })),
      },
    },
    [`GET /alunos/${ID}/recordes/semana`]: {
      corpo: { de: '2026-10-13', ate: '2026-10-19', total: 1, series: [{ alunoId: ID, alunoNome: ALUNO.nome, data: '2026-10-17', exercicioId: 'ex2', exercicioNome: 'Agachamento livre', recordes: [{ tipo: 'MAIOR_CARGA', carga: 88, repeticoes: 8, valor: 88 }] }] },
    },
    [`GET /alunos/${ID}/trocas-de-exercicio`]: {
      corpo: {
        de: '2026-10-13', ate: '2026-10-19',
        trocas: [{
          data: '2026-10-17', planoVersaoId: 'v1', sessaoUid: 'sessao-0', sessao: 'Treino A', exercicioUid: 'e1',
          principal: { exercicioId: 'ex1', nome: 'Supino reto' }, alternativa: { exercicioId: 'ex4', nome: 'Supino com halteres' }, series: 3, vistoEm: null,
        }],
      },
    },
    [`GET /alunos/${ID}/pesos`]: { corpo: PESOS },
    [`GET /alunos/${ID}/avaliacoes-fisicas`]: { corpo: AVALIACOES },
    [`GET /alunos/${ID}/fotos`]: { corpo: [] },
    [`GET /alunos/${ID}/atividade-recente`]: { corpo: { itens: ATIVIDADE } },
    [`GET /alunos/${ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ID}/notas-de-exercicio`]: { corpo: { notas: [] } },
    [`GET /alunos/${ID}/regras-de-atencao`]: { corpo: { regras: [] } },
    'GET /exercicios': { corpo: BIBLIOTECA },
    [`GET /alunos/${ID}/contratos`]: { corpo: [] },
    'GET /contratos/modelos': { corpo: [] },
    'GET /responsaveis': { corpo: [] },
    'GET /questionarios/opcoes': { corpo: [] },
  };
}
