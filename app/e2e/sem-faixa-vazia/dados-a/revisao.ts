import type { AlunoDetalhe, Atualizacao, ConteudoDieta, ConteudoQuestionario, ConteudoTreino, EvolucaoRespostas, RegistroPeso, VersaoDetalhe } from '../../../src/api/tipos';
import type { RespostasApi } from '../../api-falsa';

/**
 * Revisão de uma atualização enviada (`/treinador/atualizacoes/[id]`, abas Respostas e Evolução) do teste-guarda "sem faixa
 * vazia" (grupo A), a partir de `revisao-da-atualizacao.spec.ts`, com mais perguntas e histórico. Só dados fictícios.
 */
export const ID_DA_REVISAO = 'e0000000-0000-4000-8000-0000000000d1';
export const NOME_DA_REVISAO = 'Aluna fictícia da revisão';
const ANTERIOR_ID = 'e0000000-0000-4000-8000-0000000000d0';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000d2';
const PASTA_ID = 'f0000000-0000-4000-8000-0000000000d1';

const MODELO: ConteudoQuestionario = {
  formato: 2,
  instrucoes: [],
  secoes: [
    { uid: 's1', titulo: 'Rotina', perguntas: [
      { id: 'peso', tipo: 'PESO', rotulo: 'Peso em jejum', obrigatoria: true },
      { id: 'sono', tipo: 'NOTA', rotulo: 'Como foi o seu sono nas últimas semanas?', rotuloCurto: 'Sono', obrigatoria: true },
      { id: 'disposicao', tipo: 'NOTA', rotulo: 'Como está a sua disposição nos treinos?', rotuloCurto: 'Disposição', obrigatoria: true },
      { id: 'dieta', tipo: 'NOTA', rotulo: 'Quanto você seguiu a dieta?', rotuloCurto: 'Dieta', obrigatoria: true },
      { id: 'dores', tipo: 'SIM_NAO', rotulo: 'Sentiu dores nos treinos?', obrigatoria: true },
      { id: 'obs', tipo: 'TEXTO_LONGO', rotulo: 'Quer contar mais alguma coisa ao treinador?', obrigatoria: false },
    ] },
    { uid: 's2', titulo: 'Treinos', perguntas: [
      { id: 'faltas', tipo: 'TEXTO_LONGO', rotulo: 'Faltou a algum treino? Por quê?', obrigatoria: false },
      { id: 'cardio', tipo: 'TEXTO_LONGO', rotulo: 'Como foi o cardio?', obrigatoria: false },
    ] },
  ],
};

const base = {
  pastaId: PASTA_ID, alunoId: ALUNO_ID, nomeAluno: NOME_DA_REVISAO, diasParaData: -2, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null,
  questionarioVersaoNumero: 1, questionarioVersaoId: 'q0000000-0000-4000-8000-0000000000d1', questionarioNome: 'Padrão', modelo: MODELO, versao: 1,
} satisfies Partial<Atualizacao>;

const ATUALIZACAO: Atualizacao = {
  ...base, id: ID_DA_REVISAO, dataAtualizacao: '2026-10-18', fase: 'ENVIADA', enviadaEm: '2026-10-18T12:00:00Z', feedback: null,
  respostas: {
    peso: 80, sono: 4, disposicao: 7, dieta: 8, dores: true, obs: 'Semana corrida no trabalho, treinei menos do que queria.',
    faltas: 'Faltei na quarta por causa de uma viagem curta.', cardio: 'Fiz 20 minutos de bicicleta depois dos treinos A e B.',
  },
  resumo: { diasComTreino: 9, mediaDiasPorSemana: 2.3, pesoAnterior: 82 },
};
const ANTERIOR: Atualizacao = {
  ...base, id: ANTERIOR_ID, pastaId: 'f0000000-0000-4000-8000-0000000000d0', dataAtualizacao: '2026-09-20', fase: 'REVISADA', enviadaEm: '2026-09-20T12:00:00Z',
  feedback: { texto: 'Bom trabalho.', em: '2026-09-21T10:00:00Z', editadoEm: null, naoLido: false },
  respostas: { peso: 82, sono: 7, disposicao: 6, dieta: 7, dores: false }, resumo: { diasComTreino: 10, mediaDiasPorSemana: 2.5, pesoAnterior: 83 },
};

const serie = (uid: string, min: number, max: number) => ({ uid, tipo: null, repsMin: min, repsMax: max, carga: null, esforco: null, descansoSegundos: 90 });
const exercicio = (uid: string, nome: string, n: number) => ({
  uid, exercicioId: null, nome, modalidade: null, videoUrl: null, observacao: null, progressao: false, unidade: 'kg' as const,
  series: Array.from({ length: n }, (_, i) => serie(`${uid}-${i}`, 8, 10)),
});
const sessao = (uid: string, nome: string, nomes: string[]) => ({
  uid, nome, diaSemana: null, tipo: 'TREINO' as const, frequenciaSemanal: null, observacao: null, cardio: null, grupos: [],
  exercicios: nomes.map((n, i) => exercicio(`${uid}${i}`, n, 3)),
});
const TREINO: ConteudoTreino = {
  objetivo: null, orientacoes: null,
  sessoes: [
    sessao('sa', 'Treino A', ['Supino reto', 'Supino inclinado', 'Crucifixo', 'Tríceps corda']),
    sessao('sb', 'Treino B', ['Remada curvada', 'Puxada alta', 'Rosca direta']),
    sessao('sc', 'Treino C', ['Agachamento livre', 'Leg press', 'Cadeira extensora', 'Panturrilha']),
  ],
};
const item = (uid: string, nome: string, quantidade: number, kcal: number) => ({ uid, alimentoId: null, nome, quantidade, unidade: 'g' as const, kcal, proteina: 10, carboidrato: 20, gordura: 5, manual: true });
const DIETA: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: 3, variacoes: [],
  refeicoes: [
    { uid: 'r1', nome: 'Café da manhã', horario: '07:00', observacao: null, opcoes: [{ uid: 'o1', rotulo: 'A', itens: [item('i1', 'Pão integral', 50, 120), item('i2', 'Ovo cozido', 100, 150)] }] },
    { uid: 'r2', nome: 'Almoço', horario: '12:30', observacao: null, opcoes: [
      { uid: 'o2', rotulo: 'A', itens: [item('i3', 'Arroz branco', 120, 160), item('i4', 'Frango grelhado', 150, 240)] },
      { uid: 'o3', rotulo: 'B', itens: [item('i5', 'Batata-doce', 200, 170)] }] },
    { uid: 'r3', nome: 'Jantar', horario: '19:30', observacao: null, opcoes: [{ uid: 'o4', rotulo: 'A', itens: [item('i6', 'Carne magra', 150, 250), item('i7', 'Legumes', 150, 60)] }] },
  ],
  suplementacao: [{ uid: 's1', nome: 'Creatina fictícia', dose: '5 g', horario: 'Depois do treino', observacao: '', link: null }],
  ergogenicos: [],
};
const versao = <C,>(planoId: string, conteudo: C, titulo: string): VersaoDetalhe<C> => ({
  id: `v-${planoId}`, planoId, numero: 2, titulo, inicio: '2026-09-21', fim: '2026-10-18', publicadoEm: '2026-09-21T10:00:00Z', conteudo,
});

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: NOME_DA_REVISAO, email: 'aluna.revisao@exemplo.invalid', telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: 'aluna.revisao@exemplo.invalid', aguardandoPrimeiroAcesso: false,
};
const PESOS: RegistroPeso[] = ['2026-07-20', '2026-08-05', '2026-08-20', '2026-09-05', '2026-09-20', '2026-10-18'].map((data, i) => ({
  id: `p${i}`, data, pesoKg: 83 - i * 0.6, variacao: i ? -0.6 : null, observacao: null,
}));
const EVOLUCAO: EvolucaoRespostas = {
  limite: 6, atualizacoes: 5,
  series: (['sono', 'disposicao', 'dieta'] as const).map((perguntaId, k) => ({
    perguntaId, tipo: 'NOTA' as const, rotulo: perguntaId, rotuloCurto: ['Sono', 'Disposição', 'Dieta'][k], unidade: null, casas: null, min: 0, max: 10,
    pontos: ['2026-06-20', '2026-07-20', '2026-08-20', '2026-09-20', '2026-10-18'].map((data, i) => ({ atualizacaoId: `at${i}`, data, valor: 4 + ((i + k) % 5) })),
  })),
};

export const API_DA_REVISAO: RespostasApi = {
  [`GET /atualizacoes/${ID_DA_REVISAO}`]: { corpo: ATUALIZACAO },
  [`GET /alunos/${ALUNO_ID}/atualizacoes`]: { corpo: [ATUALIZACAO, ANTERIOR] },
  [`GET /atualizacoes/${ID_DA_REVISAO}/prescricao/treino`]: { corpo: { referencia: ATUALIZACAO.enviadaEm, versao: versao('t1', TREINO, 'Treino de outubro') } },
  [`GET /atualizacoes/${ID_DA_REVISAO}/prescricao/dieta`]: { corpo: { referencia: ATUALIZACAO.enviadaEm, versao: versao('d1', DIETA, 'Dieta de outubro') } },
  [`GET /atualizacoes/${ID_DA_REVISAO}/prescricao/mobilidade`]: { corpo: { referencia: ATUALIZACAO.enviadaEm, versao: null } },
  [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: PESOS },
  [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
  [`GET /alunos/${ALUNO_ID}/atualizacoes/evolucao`]: { corpo: EVOLUCAO },
  [`GET /alunos/${ALUNO_ID}/fotos`]: { corpo: [] },
  [`GET /alunos/${ALUNO_ID}/avaliacoes-fisicas`]: { corpo: [] },
};
