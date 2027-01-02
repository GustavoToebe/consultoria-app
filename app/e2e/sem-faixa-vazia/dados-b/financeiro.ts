import type { CobrancaResponse, Inadimplente, LancamentoResponse, PlanoResponse } from '../../../src/api/financeiroTipos';
import type { RespostasApi } from '../../api-falsa';
import { estadoFinanceiro, FORMAS_COM_PIX, CONTA_BANCO, CONTA_CAIXA, LANCAMENTO_SIMPLES, LEMBRETES_PADRAO, RECEBIMENTO_CONFIGURADO, rotasDoFinanceiro } from '../../financeiro-falso';

/**
 * Financeiro do grupo B: planos, 24 cobranças em situações variadas, 18 lançamentos, 12 inadimplentes e renovações. Datas
 * relativas ao dia 19/10/2026 (`fixarHoje`), como o `financeiro-falso`. Só dados fictícios.
 */
const dois = (n: number) => String(n).padStart(2, '0');
const id = (letra: string, n: number) => `${letra}0000000-0000-4000-8000-0000000b${String(n).padStart(4, '0')}`;
const aluno = (n: number) => ({ alunoId: id('a', n), alunoNome: `Aluno fictício ${dois(n)}` });

export const PLANOS: PlanoResponse[] = Array.from({ length: 8 }, (_, i) => ({
  id: id('f', i + 1), nome: `Plano fictício ${i + 1}`, valorCentavos: 15_000 + i * 2_500, periodicidade: (['MENSAL', 'TRIMESTRAL', 'SEMESTRAL', 'ANUAL'] as const)[i % 4],
  arquivado: false, criadoEm: '2026-09-01T12:00:00Z', versao: 0, tempoMinimoMeses: null, regraDeSaida: null, linkDePagamento: null, incluiTreino: true, incluiDieta: i % 2 === 0,
}));

const SITUACOES = ['ABERTA', 'PAGA', 'ABERTA', 'PAGA', 'CANCELADA', 'ABERTA'] as const;
const COBRANCAS: CobrancaResponse[] = Array.from({ length: 24 }, (_, i) => {
  const situacao = SITUACOES[i % SITUACOES.length];
  const vencida = situacao === 'ABERTA' && i % 2 === 0;
  const dia = dois((i % 27) + 1);
  return {
    id: id('c', i + 1), contratacaoId: id('e', (i % 12) + 1), ...aluno((i % 12) + 1), planoNome: PLANOS[i % 8].nome, competencia: `2026-10-${dia}`,
    vencimento: vencida ? `2026-10-${dois((i % 17) + 1)}` : `2026-10-${dia}`, valorCentavos: PLANOS[i % 8].valorCentavos, situacao, vencida, diasDeAtraso: vencida ? 3 + i : null,
    forma: situacao === 'PAGA' ? 'PIX' : null, provedor: null, pagoEm: situacao === 'PAGA' ? `2026-10-${dia}` : null, baixaPor: null, baixaPorNome: null,
    observacao: null, motivo: null, versao: 0, tipo: 'MENSALIDADE', descricao: null, criadoEm: '2026-09-25T12:00:00Z',
  };
});

const LANCAMENTOS: LancamentoResponse[] = Array.from({ length: 18 }, (_, i) => ({
  id: id('d', i + 1), data: `2026-10-${dois((i % 18) + 1)}`, descricao: `Lançamento fictício ${dois(i + 1)}`, valorCentavos: 4_000 + i * 750,
  tipo: i % 3 === 0 ? 'ENTRADA' : 'SAIDA', categoria: ['Aluguel', 'Equipamento', 'Marketing', 'Outros'][i % 4], criadoEm: '2026-10-01T12:00:00Z', versao: 0, ...LANCAMENTO_SIMPLES,
}));

const INADIMPLENTES: Inadimplente[] = Array.from({ length: 12 }, (_, i) => ({
  ...aluno(i + 1), totalCentavos: 15_000 * ((i % 3) + 1), cobrancasEmAberto: (i % 3) + 1, maiorAtrasoDias: 5 + i * 3, cobrancaMaisAntigaId: id('c', i + 1), ultimoLembreteEm: null,
}));

const RENOVACOES = {
  renovacoesProximasCount: 4, renovacoesProximasCentavos: 90_000, projecaoAnualCentavos: 1_440_000, encerraramSemRenovarCount: 2,
  encerraramSemRenovar: [1, 2].map((n) => ({ contratacaoId: id('e', n), ...aluno(n), terminoVigencia: '2026-10-16', valorCentavos: 70_000, renovavel: true })),
};

/** Planos comerciais com volume (redesenho de 15/12): 30 planos, internos, com link e mínimo, para a tabela longa. */
export const MUITOS_PLANOS: PlanoResponse[] = Array.from({ length: 30 }, (_, i) => ({
  ...PLANOS[i % 8], id: id('f', 100 + i), nome: `Plano fictício extra ${i + 1}`, valorCentavos: 9_000 + i * 1_700,
  tempoMinimoMeses: i % 4 === 0 ? 12 : null, linkDePagamento: i % 3 === 0 ? 'https://pagamento.exemplo.invalid/p' : null, mostrarNaInscricao: i % 5 !== 0,
}));

export function rotasDoFinanceiroB(planos: PlanoResponse[] = PLANOS): RespostasApi {
  return rotasDoFinanceiro(estadoFinanceiro({
    planos, cobrancas: COBRANCAS, lancamentos: LANCAMENTOS, contas: [{ ...CONTA_BANCO }, { ...CONTA_CAIXA }], inadimplentes: INADIMPLENTES, renovacoes: RENOVACOES,
    recebimento: { ...RECEBIMENTO_CONFIGURADO }, lembretes: { ...LEMBRETES_PADRAO, ligado: true, versao: 1 }, formas: { ...FORMAS_COM_PIX }, pagamentoOnline: true,
  }));
}
