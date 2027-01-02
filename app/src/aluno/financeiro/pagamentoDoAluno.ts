import { lerOpcoesOvertrainingPay } from '../../api/alunoOvertrainingPay';
import type { CobrancaDoAluno, FinanceiroDoAluno } from '../../api/financeiroTipos';
import {
  acoesDePagamentoDoAluno, comoPagar, type AcaoDePagamento, type ChavesDePagamentoNoCelular, type ComoPagar, type PlataformaDoApp,
} from '../../dominio/financeiro';

type DaCobranca = Pick<CobrancaDoAluno, 'tipo' | 'cobrancaAutomatica' | 'aceitaLinkProprio'>;

export interface PagamentoDoAluno {
  /**
   * Como o aluno vê as cobranças em aberto nesta plataforma (`comoPagar`): botão "Pagar", só informação (celular sem a
   * chave da plataforma) ou "o treinador combina". Uma conta só para a Conta e para as pendências do Início.
   */
  modoDePagamento: ComoPagar;
  /**
   * O mesmo, por cobrança: a de saída nunca tem "Pagar" (só informação), em nenhuma plataforma; a cobrada pela Kiwify é
   * `automatica` (D18).
   */
  modoDaCobranca: (c: DaCobranca) => ComoPagar;
  /**
   * As ações de pagamento de uma cobrança em aberto (`acoesDePagamentoDoAluno`): InfinitePay, link do treinador e Pix, conforme
   * as formas que o servidor diz que se aplicam e o link do plano. Celular sem a chave da plataforma, saída e Kiwify: nenhuma.
   */
  acoesDaCobranca: (c: DaCobranca) => AcaoDePagamento[];
}

/** Como o aluno paga, a partir do `GET /aluno/financeiro`: a mesma conta no "Meu plano", no acesso pausado e na prévia do treinador. */
export function pagamentoDoAluno(dados: FinanceiroDoAluno | undefined, plataforma: PlataformaDoApp, chaves: ChavesDePagamentoNoCelular): PagamentoDoAluno {
  const pagamentoOnline = dados?.pagamentoOnline === true;
  const temLinkProprio = !!dados?.plano?.linkDePagamento;
  const opcoes = { formas: dados?.formasDePagamento, temLinkProprio, ...lerOpcoesOvertrainingPay(dados) };
  // O link do plano cobra um valor fixo: a API diz em qual cobrança ele bate.
  const daCobranca = (c: DaCobranca) => ({ ...opcoes, temLinkProprio: temLinkProprio && c.aceitaLinkProprio === true, cobrancaAutomatica: c.cobrancaAutomatica });
  return {
    modoDePagamento: comoPagar(plataforma, pagamentoOnline, chaves, 'MENSALIDADE', opcoes),
    modoDaCobranca: (c) => comoPagar(plataforma, pagamentoOnline, chaves, c.tipo, daCobranca(c)),
    acoesDaCobranca: (c) => acoesDePagamentoDoAluno(plataforma, pagamentoOnline, chaves, c.tipo, daCobranca(c)),
  };
}
