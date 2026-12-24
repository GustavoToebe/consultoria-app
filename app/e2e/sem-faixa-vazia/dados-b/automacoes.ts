import type { EntregaDeAutomacao, MensagemDoAluno, ProximosDestinatarios, RegraDeAutomacao } from '../../../src/api/automacoes';
import { json, type RespostasApi } from '../../api-falsa';

/** Automações (grupo B): regras ligadas e desligadas, avisos para revisar, conversas e a caixa do aluno. Só dados fictícios. */
const dois = (n: number) => String(n).padStart(2, '0');

export const REGRAS: RegraDeAutomacao[] = [
  { id: 'rg1', nome: 'Aluno sem treinar', evento: 'SEM_TREINO', dias: 7, diaDaSemana: null, hora: 9, modo: 'REVISAR', publico: 'TODOS', tagId: null, alunos: [],
    texto: 'Oi, {primeiro_nome}! Não vi treino seu nos últimos {dias} dias. Está tudo bem?', ativa: true, versao: 1, falhouEm: null },
  { id: 'rg2', nome: 'Boas-vindas', evento: 'BOAS_VINDAS', dias: null, diaDaSemana: null, hora: 9, modo: 'AUTOMATICO', publico: 'TODOS', tagId: null, alunos: [],
    texto: 'Oi, {primeiro_nome}! Que bom ter você aqui na {consultoria}.', ativa: false, versao: 0, falhouEm: null },
  { id: 'rg3', nome: 'Pergunta da semana', evento: 'PERGUNTA_SEMANAL', dias: null, diaDaSemana: 5, hora: 18, modo: 'AUTOMATICO', publico: 'TODOS', tagId: null, alunos: [],
    texto: '{primeiro_nome}, como foi sua semana de treino?', ativa: true, versao: 2, falhouEm: null },
];

const entrega = (i: number, parte: Partial<EntregaDeAutomacao>): EntregaDeAutomacao => ({
  id: `en${i}`, alunoId: `a0000000-0000-4000-8000-${String(i).padStart(12, '0')}`, aluno: `Aluno Fictício ${dois(i)}`, telefone: '(11) 98888-7777',
  regra: 'Aluno sem treinar', evento: 'SEM_TREINO', situacao: 'PENDENTE', motivo: null, texto: `Oi, Aluno! Não vi treino seu nos últimos ${7 + i} dias. Está tudo bem?`,
  criadaEm: `2026-10-${dois(18 - i)}T12:00:00Z`, enviadaEm: null, aguardaEquipe: false, respostas: [], ...parte,
});

const CONVERSA = entrega(3, {
  regra: 'Pergunta da semana', evento: 'PERGUNTA_SEMANAL', situacao: 'ENVIADA', texto: 'Como foi sua semana de treino?', enviadaEm: '2026-10-16T21:00:00Z',
  aguardaEquipe: true, respostas: [{ id: 'rp1', doAluno: true, texto: 'Consegui treinar três vezes.', criadaEm: '2026-10-17T13:00:00Z' }],
});

export const PARA_REVISAR: EntregaDeAutomacao[] = [CONVERSA, entrega(1, {}), entrega(2, { telefone: null })];
export const HISTORICO: EntregaDeAutomacao[] = [
  CONVERSA,
  entrega(4, { situacao: 'ENVIADA', enviadaEm: '2026-10-14T12:00:00Z' }),
  entrega(5, { situacao: 'MANUAL' }),
  entrega(6, { situacao: 'DESCARTADA' }),
  entrega(8, { situacao: 'CANCELADA', motivo: 'VOLTOU_A_TREINAR' }),
];
export const MENSAGENS: MensagemDoAluno[] = [
  { id: 'en3', texto: 'Como foi sua semana de treino?', enviadaEm: '2026-10-16T21:00:00Z', lida: false, respostas: CONVERSA.respostas },
  { id: 'en7', texto: 'Feliz aniversário! Um abraço da equipe.', enviadaEm: '2026-10-02T12:00:00Z', lida: true, respostas: [] },
];

export const PROXIMOS: ProximosDestinatarios = {
  total: 7,
  itens: Array.from({ length: 7 }, (_, i) => ({ alunoId: `p${i}`, aluno: `Aluno Previsto ${dois(i + 1)}`, quando: `2026-10-${dois(20 + i)}` })),
  fora: [{ motivo: 'SEM_ACESSO', total: 2 }],
};

export const ROTAS_AUTOMACOES: RespostasApi = {
  'GET /automacoes/regras/rg1/proximos': { corpo: PROXIMOS },
  'GET /automacoes/regras/rg2/proximos': { corpo: { total: 0, itens: [], fora: [{ motivo: 'JA_ENTROU', total: 3 }] } },
  'GET /automacoes/regras/rg3/proximos': { corpo: PROXIMOS },
  'GET /reengajamento/configuracao': { corpo: { ligado: true, dias: 7, texto: 'Oi, {primeiro_nome}!', versao: 1 } },
  'GET /automacoes/regras': { corpo: REGRAS },
  'GET /automacoes/revisar': (_p, r) => json(r, { itens: PARA_REVISAR, total: PARA_REVISAR.length }),
  'GET /automacoes/historico': (_p, r) => json(r, { itens: HISTORICO, total: HISTORICO.length }),
  'GET /tags-de-alunos': { corpo: [{ id: 't1', nome: 'Turma da manhã', cor: 'AZUL', totalAlunos: 4, versao: 0 }] },
};
