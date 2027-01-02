import type { ContratoResumo } from '../../../src/api/contratos';
import type { AlunoDetalhe, Atualizacao } from '../../../src/api/tipos';
import { ALUNO, json, type RespostasApi } from '../../api-falsa';
import { estadoFinanceiro, rotasDoFinanceiro } from '../../financeiro-falso';
import { apiDaFicha, ID_DA_FICHA } from './ficha';

/**
 * Ficha do aluno nas variações que o guarda não media até 11/12 (`rotas-ficha.ts`): o aluno recém-cadastrado, sem nada em
 * nenhuma aba (cada busca responde vazio, nunca 404: o erro não é o estado vazio), o aluno com dados mas sem treino, recorde
 * nem troca na semana (o caso do pedido de 11/12) e os contratos com dados. Relógio em 19/10/2026 (`fixarHoje`). Só dados fictícios.
 */
const ID = ID_DA_FICHA;

const FICHA_SEM_DADOS: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, observacoes: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

const SEM_ATUALIZACAO: Atualizacao = {
  id: null, pastaId: null, alunoId: ID, nomeAluno: null, dataAtualizacao: null, fase: 'NENHUMA', diasParaData: 0, diasDeAtraso: 0,
  atrasoAte: null, atrasoMotivo: null, questionarioVersaoNumero: 0, questionarioVersaoId: null, questionarioNome: null, modelo: null,
  respostas: null, enviadaEm: null, feedback: null, versao: null, resumo: null,
};

/** Sem treino concluído, recorde nem troca na janela (o aluno do pedido de 11/12): os três cartões ficam no estado vazio. */
const SEMANA_SEM_TREINO: RespostasApi = {
  [`GET /alunos/${ID}/sessoes-concluidas`]: { corpo: { totalConcluidos: 0, sessoes: [] } },
  [`GET /alunos/${ID}/recordes/semana`]: { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
  [`GET /alunos/${ID}/trocas-de-exercicio`]: { corpo: { de: '2026-10-13', ate: '2026-10-19', trocas: [] } },
};

/** O aluno recém-cadastrado: tudo vazio em todas as abas. */
export function apiDaFichaSemDados(): RespostasApi {
  return {
    ...apiDaFicha(),
    ...rotasDoFinanceiro(estadoFinanceiro()),
    ...SEMANA_SEM_TREINO,
    [`GET /alunos/${ID}`]: { corpo: FICHA_SEM_DADOS },
    [`GET /alunos/${ID}/cuidados`]: { corpo: [] },
    [`GET /alunos/${ID}/pastas`]: { corpo: [] },
    [`GET /alunos/${ID}/pastas/vigente`]: { corpo: { pasta: null } },
    [`GET /alunos/${ID}/planos-treino`]: { corpo: [] },
    [`GET /alunos/${ID}/planos-dieta`]: { corpo: [] },
    [`GET /alunos/${ID}/atualizacao`]: { corpo: SEM_ATUALIZACAO },
    [`GET /alunos/${ID}/atualizacoes`]: { corpo: [] },
    [`GET /alunos/${ID}/atualizacoes/evolucao`]: { corpo: { limite: 12, atualizacoes: 0, series: [] } },
    [`GET /alunos/${ID}/execucoes`]: { corpo: [] },
    [`GET /alunos/${ID}/agua`]: { corpo: [] },
    [`GET /alunos/${ID}/marcacoes-da-dieta`]: { corpo: { ativa: true, dias: [] } },
    [`GET /alunos/${ID}/pesos`]: { corpo: [] },
    [`GET /alunos/${ID}/avaliacoes-fisicas`]: { corpo: [] },
    [`GET /alunos/${ID}/atividade-recente`]: { corpo: { itens: [] } },
    [`GET /alunos/${ID}/contratos`]: { corpo: [] },
    'GET /consultoria/contratos': { corpo: { prazoDias: 7 } },
    'GET /contratos/modelos': { corpo: [] },
  };
}

/** Com dados, mas sem treino, recorde nem troca na semana. */
export const apiDaFichaSemTreinoNaSemana = (): RespostasApi => ({ ...apiDaFicha(), ...SEMANA_SEM_TREINO });

const contrato = (n: number, p: Partial<ContratoResumo>): ContratoResumo => ({
  id: `k0000000-0000-4000-8000-00000000000${n}`, alunoId: ID, titulo: 'Prestação de serviço', origem: 'MODELO', signatario: 'ALUNO',
  situacao: 'PENDENTE', prazoAte: null, vencido: false, contratacaoId: null, geradoEm: '2026-10-10T15:00:00Z',
  assinadoEm: null, canceladoEm: null, versao: 0, grupoId: null, linkExpiraEm: null, ...p,
});
export const CONTRATOS_DA_FICHA: ContratoResumo[] = [
  contrato(1, {}),
  contrato(2, { titulo: 'Contrato trimestral', situacao: 'ASSINADO', geradoEm: '2026-07-01T15:00:00Z', assinadoEm: '2026-07-02T17:03:09Z' }),
  contrato(3, { titulo: 'Termo de uso de imagem', situacao: 'ASSINADO', geradoEm: '2026-05-01T15:00:00Z', assinadoEm: '2026-05-02T10:00:00Z' }),
];

/** A ficha com dados e três contratos (a aba Contratos com a lista e o detalhe do primeiro). */
export const apiDaFichaComContratos = (): RespostasApi => ({
  ...apiDaFicha(),
  [`GET /alunos/${ID}/contratos`]: { corpo: CONTRATOS_DA_FICHA },
  'GET /contratos/{id}': (p, r) => {
    const c = CONTRATOS_DA_FICHA.find((k) => k.id === p.caminho.split('/').at(-1)) ?? CONTRATOS_DA_FICHA[0];
    return json(r, {
      ...c, motivoCancelamento: null, texto: 'Contratante: **Aluno Fictício**.\n\nPlano Trimestral, valor R$ 997,00.', sha256: 'a'.repeat(64),
      formato: 'TEXTO', geradoPorNome: 'Treinador Fictício', link: null,
      assinatura: c.situacao === 'ASSINADO' ? { assinadoEm: c.assinadoEm!, nome: 'Aluno Fictício', cpf: null, ip: '203.0.113.7', agente: 'Navegador de teste' } : null,
    });
  },
});
