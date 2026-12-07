import type { ConsumoDoPlano, MinhaConta } from '../../../src/api/tipos';
import type { RespostasApi } from '../../api-falsa';
import { TERMOS } from '../../termos-falsos';

/**
 * Telas da conta (Assinatura e faturas, Segurança, Termos) do teste-guarda "sem faixa vazia" (grupo A), a partir de
 * `minha-conta-asaas.spec.ts` e `termos-falsos.ts`, com um ano de faturas. Só dados fictícios.
 */
export const NOME_DO_PLANO = 'Plano Profissional fictício';

const CONTA: MinhaConta = {
  previa: false,
  cliente: {
    nome: 'Consultoria Fictícia LTDA',
    documento: '11222333000181',
    endereco: { logradouro: 'Rua Exemplo', numero: '100', complemento: 'Sala 2', bairro: 'Centro', cidade: 'Cascavel', uf: 'PR', cep: '85801000' },
    contatos: [
      { nome: 'Treinadora Teste', email: 'treinadora@exemplo.invalid', telefone: '45999998888', principal: true },
      { nome: 'Financeiro fictício', email: 'financeiro@exemplo.invalid', telefone: '45999997777', principal: false },
    ],
  },
  contratacao: {
    planoNome: NOME_DO_PLANO, valor: 199, periodicidade: 'MENSAL', diaVencimento: 20, inicio: '2025-10-20', vigenteAte: null,
    situacaoComercial: 'ATIVA', nomeInstancia: 'equipe-ficticia',
    adicionais: [{ nome: 'Alunos extras (50)', quantidade: 1 }, { nome: 'Membro de equipe', quantidade: 2 }],
  },
  cobrancas: Array.from({ length: 13 }, (_, i) => {
    const mes = new Date(Date.UTC(2026, 9 - i, 1));
    const ano = mes.getUTCFullYear();
    const m = String(mes.getUTCMonth() + 1).padStart(2, '0');
    return {
      id: `f0000000-0000-4000-8000-0000000005${String(i).padStart(2, '0')}`, competenciaInicio: `${ano}-${m}-01`, competenciaFim: `${ano}-${m}-28`,
      vencimento: `${ano}-${m}-20`, valor: 199, situacao: i === 0 ? 'ABERTA' : 'PAGA', vencida: false, pagoEm: i === 0 ? null : `${ano}-${m}-19T12:00:00Z`,
    };
  }),
};

const CONSUMO: ConsumoDoPlano = {
  planoNome: NOME_DO_PLANO, versaoDireitos: 1, direitosConfirmadosEm: '2026-10-19T12:00:00Z', consultadoEm: '2026-10-19T12:00:00Z',
  itens: [
    { codigo: 'ALUNOS_ATIVOS', nome: 'Alunos ativos', usado: 118, limite: 150, disponivel: 32, unidade: 'alunos', estado: 'DISPONIVEL' },
    { codigo: 'MEMBROS_EQUIPE', nome: 'Membros da equipe', usado: 4, limite: 5, disponivel: 1, unidade: 'membros', estado: 'DISPONIVEL' },
  ],
};

export const API_DA_CONTA: RespostasApi = {
  'GET /minha-conta': { corpo: CONTA },
  'GET /minha-conta/consumo': { corpo: CONSUMO },
  'GET /eu/mfa': { corpo: { ativo: true, configurado: true, codigosRestantes: 8 } },
  'GET /termos': { corpo: TERMOS },
};
