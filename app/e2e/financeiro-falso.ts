import type { Page, Route } from '@playwright/test';

import type { AlunoDetalhe, AlunoResumo, ResultadoLote, UsoDasCategorias } from '../src/api/tipos';
import type {
  AjusteDaCobranca, Categoria, CategoriaRequest, ContaFinanceira, ContaRequest, Contas, DadosDaConta, LancamentoRequest, PadraoDoRecebimento, Transferencia, TransferenciaRequest, CobrancaAvulsaRequest, CobrancaAvulsaResponse, CobrancaDoAluno, CobrancaResponse, ConferenciaDePagamento, ContratacaoResponse, FinanceiroDoAluno, FormaDeRecebimento,
  ContasAPagar, ItemDoExtrato, ItensSemConta, PagarRequest, PaginaDoExtrato, ResultadoDoFinanceiro, TotaisDoResultado,
  FormasDeRecebimento, FormasDeRecebimentoRequest, Inadimplente, JurosDoParcelamento, EncerrarContratacaoRequest, LancamentoResponse, Lembretes,
  LembretesDaCobranca, Painel, PlanoResponse, PreviaDoEncerramento, RecebimentoOnline, ResumoDaSaidaDoAluno, ResumoDoContrato, TipoDeChavePix, VisaoGeralDoFinanceiro,
} from '../src/api/financeiroTipos';
import type { PreviaDeGeracao } from '../src/api/financeiroF1';
import type { ResponsavelFinanceiro, ResponsavelFinanceiroRequest } from '../src/api/financeiroResponsavel';
import type { PreviaDaRenegociacao, PreviaDaRenegociacaoRequest, RenegociacaoResponse, RenegociarRequest } from '../src/api/financeiroRenegociar';
import type {
  ContratarContratoRequest, ModoFechado, PagamentoDoSaldoRequest, PagamentoDoSaldoResponse, PreviaDoContrato, PreviaDoContratoRequest,
} from '../src/api/financeiroContrato';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, TREINADOR, type PedidoFalso, type RespostasApi } from './api-falsa';

/**
 * API falsa do financeiro (pagamentos do aluno ao treinador), com estado em memória: criar plano, contratar (gera a
 * primeira cobrança), dar baixa manual, lançamentos avulsos, painel e a visão do aluno (`GET /aluno/financeiro`).
 * Mesmos contratos de `PagamentosDtos`. Dinheiro em centavos; o valor da cobrança sai do plano ou da contratação,
 * nunca do corpo da baixa. Recebimento online (InfinitePay): configuração em memória (a API Key nunca é devolvida),
 * links de pagamento fictícios (`LINK_DE_PAGAMENTO`) e a lista de pagamentos para conferir. Só dados fictícios.
 */

/** O link que as rotas de link devolvem: `https` válido, mas o domínio `.invalid` nunca resolve (nenhuma rede de verdade). */
export const LINK_DE_PAGAMENTO = 'https://pagamento.exemplo.invalid/abc';

export const ALUNO_FINANCEIRO_ID = 'a0000000-0000-4000-8000-000000000002';

/** Permissões do financeiro (e a das Regras de atenção, que o aviso de atraso pede); o módulo ligado vai em `pagamentosHabilitados` do `/eu`. */
export const PERMISSOES_FINANCEIRO = ['FINANCEIRO_LER', 'FINANCEIRO_ALTERAR', 'REGRA_ATENCAO_ALTERAR'];

/**
 * Sessão do treinador com o módulo de pagamentos ligado e as permissões do financeiro. `recebimentoOnline` liga também a
 * InfinitePay (`recebimentoOnlineHabilitado` do `/eu`); desligado, a aba e o cartão de conferência não existem.
 */
export function sessaoComFinanceiro(
  page: Page, permissoes: string[] = PERMISSOES_FINANCEIRO, recebimentoOnline = true,
): Promise<RespostasApi> {
  return sessao(page, TREINADOR, {
    pagamentosHabilitados: true,
    recebimentoOnlineHabilitado: recebimentoOnline,
    permissoes: [...PERMISSOES_TREINADOR, ...permissoes],
  });
}

export const RECEBIMENTO_NAO_CONFIGURADO: RecebimentoOnline = {
  habilitado: true, configurado: false, infiniteTag: null, apiKeyConfigurada: false, jurosDoParcelamento: null, versao: null,
  linksDeInteressadosAbertos: 0,
};

/** Recebimento online já configurado (Tag e chave), como a API devolve: a chave nunca vem, só `apiKeyConfigurada`. */
export const RECEBIMENTO_CONFIGURADO: RecebimentoOnline = {
  habilitado: true, configurado: true, infiniteTag: 'saraiva.team', apiKeyConfigurada: true, jurosDoParcelamento: 'ALUNO', versao: 0,
  linksDeInteressadosAbertos: 0,
};

/** Um pagamento que a InfinitePay avisou com valor diferente do da cobrança. */
export const CONFERENCIA_VALOR_DIFERENTE: ConferenciaDePagamento = {
  id: 'f0000000-0000-4000-8000-0000000000a1', alunoId: 'a0000000-0000-4000-8000-0000000000bb', alunoNome: 'Aluna Conferir',
  cobrancaId: 'c0000000-0000-4000-8000-0000000000aa', competencia: '2026-10-05', valorCobrancaCentavos: 15_000, valorPagoCentavos: 10_000,
  motivo: 'VALOR_DIFERENTE', recebidoEm: '2026-10-19T15:30:00Z',
};

/** Um pagamento já baixado que a InfinitePay informou estornado: a cobrança continua paga e o treinador decide. */
export const CONFERENCIA_ESTORNO_INFORMADO: ConferenciaDePagamento = {
  id: 'f0000000-0000-4000-8000-0000000000a3', alunoId: 'a0000000-0000-4000-8000-0000000000bb', alunoNome: 'Aluna Estorno',
  cobrancaId: 'c0000000-0000-4000-8000-0000000000ab', competencia: '2026-10-05', valorCobrancaCentavos: 15_000, valorPagoCentavos: 15_000,
  motivo: 'ESTORNO_INFORMADO', recebidoEm: '2026-10-19T16:00:00Z',
};

/** Um pagamento que não casou com nenhuma cobrança: como a API devolve, aluno, cobrança, competência e valor da cobrança nulos. */
export const CONFERENCIA_SEM_COBRANCA: ConferenciaDePagamento = {
  id: 'f0000000-0000-4000-8000-0000000000a2', alunoId: null, alunoNome: null,
  cobrancaId: null, competencia: null, valorCobrancaCentavos: null, valorPagoCentavos: 9_000,
  motivo: 'COBRANCA_NAO_ENCONTRADA', recebidoEm: '2026-10-18T12:00:00Z',
};

const ROTULO_RESULTADO = 'Resultado do mês (entradas − saídas registradas)';

/**
 * Painel de consulta válida e vazia, como a API devolve numa consultoria nova: somas e contagens em 0; nulo só onde não há
 * base (valor médio sem pagante, percentual sem nada vencido, líquido).
 */
export const PAINEL_VAZIO: Painel = {
  periodo: { de: '2026-05-01', ate: '2026-10-31' },
  somenteMeus: false,
  cartoes: {
    recebidoCentavos: 0, aReceberCentavos: 0, vencidas: { valorCentavos: 0, cobrancas: 0 }, venceuNoPeriodo: { valorCentavos: 0, cobrancas: 0 }, receitaRecorrenteMensalCentavos: 0,
    alunosPagantes: 0, valorMedioPorAlunoCentavos: null,
  },
  serie: [],
  inadimplencia: { percentual: null, vencidoCentavos: null, cobradoCentavos: null },
  porForma: [],
  porPlano: [],
  movimentoDeAlunos: [],
  proximosRecebimentos: { fonte: 'VENCIMENTO', em7Dias: { valorCentavos: 0, cobrancas: 0 }, em30Dias: { valorCentavos: 0, cobrancas: 0 } },
  resultadoDoMes: {
    rotulo: ROTULO_RESULTADO, mes: '2026-10', recebidoCentavos: 0, entradasAvulsasCentavos: 0, saidasAvulsasCentavos: 0, resultadoCentavos: 0,
  },
  liquido: { disponivel: false, motivo: null, brutoCentavos: null, liquidoCentavos: null, cobrancasSemLiquido: 0 },
};

/** O que um lançamento simples (pago, sem conta, sem repetição) traz além do básico. */
export const LANCAMENTO_SIMPLES = {
  categoriaId: null, contaId: null, situacao: 'PAGO', vencimento: null, paraQuem: null, forma: null, observacao: null, temComprovante: false,
  repeticao: null, parcela: null, parcelas: null,
} as const;

const categoriaPronta = (n: number, nome: string, grupo: Categoria['grupo']): Categoria => ({
  id: `ca000000-0000-4000-8000-${String(n).padStart(12, '0')}`, nome, grupo, codigo: `PRONTA_${n}`, arquivada: false, usada: true, versao: 0,
});
/** As que toda consultoria já tem. */
export const CATEGORIAS_PRONTAS: Categoria[] = [
  ...['Consultoria', 'Avulsos', 'Outras receitas'].map((n, i) => categoriaPronta(i + 1, n, 'RECEITA')),
  ...['Equipe', 'Marketing', 'Ferramentas', 'Aluguel', 'Taxas', 'Impostos', 'Outras despesas'].map((n, i) => categoriaPronta(i + 11, n, 'DESPESA')),
  categoriaPronta(21, 'Retirada', 'RETIRADA'),
];

const SEM_DADOS: Pick<ContaFinanceira, 'bancoCodigo' | 'dados'> = { bancoCodigo: null, dados: { temTitular: false, temAgencia: false, finalDaConta: null, modalidade: null } };
export const CONTA_BANCO: ContaFinanceira = {
  id: 'cb000000-0000-4000-8000-000000000001', nome: 'Banco Fictício', tipo: 'BANCO', saldoInicialCentavos: 100_000, dataInicial: '2026-01-01', arquivada: false,
  saldoCentavos: 482_000, temMovimentacao: true, versao: 1, ...SEM_DADOS,
};
export const CONTA_CAIXA: ContaFinanceira = {
  id: 'cb000000-0000-4000-8000-000000000002', nome: 'Dinheiro em mãos', tipo: 'DINHEIRO', saldoInicialCentavos: 0, dataInicial: '2026-10-01', arquivada: false,
  saldoCentavos: 30_000, temMovimentacao: false, versao: 0, ...SEM_DADOS,
};

/** Painel com números fictícios (seis meses até outubro de 2026). */
export const PAINEL_COM_DADOS: Painel = {
  ...PAINEL_VAZIO,
  cartoes: {
    recebidoCentavos: 120_000, aReceberCentavos: 45_000, vencidas: { valorCentavos: 30_000, cobrancas: 2 }, venceuNoPeriodo: { valorCentavos: 30_000, cobrancas: 2 },
    receitaRecorrenteMensalCentavos: 90_000, alunosPagantes: 6, valorMedioPorAlunoCentavos: 15_000,
  },
  serie: [
    { mes: '2026-08', parcial: false, recebidoCentavos: 30_000, previstoCentavos: null, entradasAvulsasCentavos: 0, saidasAvulsasCentavos: 10_000, resultadoCentavos: 20_000 },
    { mes: '2026-09', parcial: false, recebidoCentavos: 45_000, previstoCentavos: null, entradasAvulsasCentavos: 0, saidasAvulsasCentavos: 0, resultadoCentavos: 45_000 },
    { mes: '2026-10', parcial: true, recebidoCentavos: 45_000, previstoCentavos: 45_000, entradasAvulsasCentavos: 5_000, saidasAvulsasCentavos: 20_000, resultadoCentavos: 30_000 },
  ],
  inadimplencia: { percentual: 12.5, vencidoCentavos: 30_000, cobradoCentavos: 240_000 },
  porForma: [{ forma: 'PIX_DIRETO', cobrancas: 6, valorCentavos: 90_000 }, { forma: 'DINHEIRO', cobrancas: 2, valorCentavos: 30_000 }],
  porPlano: [{ planoId: 'b0000000-0000-4000-8000-0000000000f1', nome: 'Consultoria mensal', cobrancas: 8, valorCentavos: 120_000 }],
  movimentoDeAlunos: [{ mes: '2026-10', contratacoesNovas: 2, contratacoesEncerradas: 1 }],
  proximosRecebimentos: { fonte: 'VENCIMENTO', em7Dias: { valorCentavos: 15_000, cobrancas: 1 }, em30Dias: { valorCentavos: 45_000, cobrancas: 3 } },
  resultadoDoMes: {
    rotulo: ROTULO_RESULTADO, mes: '2026-10', recebidoCentavos: 45_000, entradasAvulsasCentavos: 5_000, saidasAvulsasCentavos: 20_000, resultadoCentavos: 30_000,
  },
  liquido: { disponivel: false, motivo: null, brutoCentavos: 120_000, liquidoCentavos: null, cobrancasSemLiquido: 0 },
};

export const INADIMPLENTE: Inadimplente = {
  alunoId: 'a0000000-0000-4000-8000-0000000000bb', alunoNome: 'Aluna Atrasada',
  totalCentavos: 15_000, cobrancasEmAberto: 1, maiorAtrasoDias: 14,
  cobrancaMaisAntigaId: 'c0000000-0000-4000-8000-0000000000aa', ultimoLembreteEm: null,
};

/** A cobrança do `INADIMPLENTE`, como a ficha e a lista de cobranças a devolvem (versão 0, vencida há 14 dias). */
export const COBRANCA_ATRASADA: CobrancaResponse = {
  id: INADIMPLENTE.cobrancaMaisAntigaId, contratacaoId: 'e0000000-0000-4000-8000-0000000000cc', alunoId: INADIMPLENTE.alunoId, alunoNome: INADIMPLENTE.alunoNome,
  planoNome: 'Consultoria mensal', competencia: '2026-10-05', vencimento: '2026-10-05', valorCentavos: INADIMPLENTE.totalCentavos,
  situacao: 'ABERTA', vencida: true, diasDeAtraso: INADIMPLENTE.maiorAtrasoDias, forma: null, provedor: null, pagoEm: null, baixaPor: null,
  baixaPorNome: null, observacao: null, motivo: null, versao: 0, tipo: 'MENSALIDADE', descricao: null,
};

/** Estado em memória do financeiro falso: o mesmo objeto serve à página do treinador e à do aluno no mesmo teste. */
export interface EstadoFinanceiro {
  planos: PlanoResponse[];
  contratacoes: ContratacaoResponse[];
  cobrancas: CobrancaResponse[];
  lancamentos: LancamentoResponse[];
  /** O que cada `pedidoId` criou: o reenvio devolve o mesmo, sem gravar de novo, como a API. */
  pedidosDeLancamento: Record<string, LancamentoResponse>;
  /** Contas de Movimentações, com o saldo pronto (o falso não calcula). */
  contas: ContaFinanceira[];
  /** Os dados inteiros por id da conta, que só `/dados` devolve, e o pedido que criou cada uma. */
  dadosDasContas: Record<string, DadosDaConta>;
  pedidosDeConta: Record<string, { corpo: string; id: string }>;
  padroes: PadraoDoRecebimento[];
  semConta: { pagamentos: number; lancamentos: number };
  comprovanteDisponivel: boolean;
  categorias: Categoria[];
  transferencias: Transferencia[];
  inadimplentes: Inadimplente[];
  painel: Painel;
  /** Recebimento online do treinador; sem `versao` = ainda não configurado. */
  recebimento: RecebimentoOnline;
  /** A API Key recebida no último PUT. Fica só aqui, no falso: nenhuma resposta a devolve. */
  chaveGuardada: string | null;
  conferencias: ConferenciaDePagamento[];
  /** O que `GET /aluno/financeiro` diz: a consultoria tem recebimento online configurado e ligado. */
  pagamentoOnline: boolean;
  /** O que `POST /aluno/financeiro/retorno-pagamento` recebeu (a volta do navegador depois do pagamento). */
  retornos: unknown[];
  /** Configuração dos lembretes de cobrança por e-mail (sem `versao` = nunca salva). */
  lembretes: Lembretes;
  /** O que `GET /cobrancas/{id}/lembretes` devolve por cobrança; sem entrada = nenhum lembrete e sem WhatsApp. */
  lembretesDasCobrancas: Record<string, LembretesDaCobranca>;
  /** O que `GET /aluno/lembretes-de-cobranca` diz (o aluno quer receber os lembretes?) e os `PUT` recebidos. */
  alunoRecebeLembretes: boolean;
  /** Se preenchido, o `PUT /aluno/lembretes-de-cobranca` responde 503 com esta mensagem (o interruptor tem de voltar). */
  falhaAoDefinirLembretesDoAluno: string | null;
  pedidosDeLembretesDoAluno: unknown[];
  /** O que `GET /financeiro/visao-geral` devolve (renovações próximas); nulo = 404, e o cartão não aparece. */
  renovacoes: VisaoGeralDoFinanceiro | null;
  /** O mesmo com `?meus=true` (só os alunos do responsável); nulo = a rota devolve `renovacoes`. */
  renovacoesMeus: VisaoGeralDoFinanceiro | null;
  /**
   * Cobranças que o `POST /cobrancas/baixa-em-lote` recusa, com o código (falha parcial); as outras são baixadas como na
   * baixa manual. Os corpos recebidos ficam em `lotesRecebidos`.
   */
  recusasDoLote: Record<string, string>;
  lotesRecebidos: unknown[];
  /**
   * O que `GET /contratacoes/{id}/previa-de-encerramento` devolve por contratação; sem entrada, a prévia sem mínimo montada
   * das cobranças abertas (`previaSemMinimo`).
   */
  previas: Record<string, PreviaDoEncerramento>;
  /**
   * Preenchida: o próximo `POST /contratacoes/{id}/encerrar` com `saida` responde 409 `VALOR_DA_SAIDA_MUDOU` uma vez e a
   * prévia da contratação passa a ser esta (a conta mudou enquanto a folha estava aberta).
   */
  previaQueMuda: PreviaDoEncerramento | null;
  /** Os corpos recebidos pelo encerrar, na ordem (inclusive os recusados). */
  encerramentos: EncerrarContratacaoRequest[];
  /** O que `GET /alunos/{id}/resumo-da-saida` devolve (o painel de inativar). */
  resumoDaSaida: ResumoDaSaidaDoAluno;
  /**
   * Os alunos de `GET /alunos` (a escolha da cobrança avulsa): a lista só devolve os ativos, como o padrão da API. O
   * `POST /financeiro/cobrancas-avulsas` confere cada id aqui: fora da lista = 404, inativo = 409 `ALUNO_INATIVO`.
   */
  alunos: AlunoResumo[];
  /** Os corpos recebidos pelo `POST /financeiro/cobrancas-avulsas`, na ordem (inclusive os recusados). */
  avulsasRecebidas: CobrancaAvulsaRequest[];
  /** Os pedidos já gerados (D11), com a resposta dada: o mesmo `pedidoId` de novo responde 200 com ela, sem gerar nada. */
  avulsasGeradas: Record<string, CobrancaAvulsaResponse>;
  /** O que `GET /financeiro/formas-de-recebimento` devolve (sem `versao` = nunca gravadas: o padrão do servidor). */
  formas: FormasDeRecebimento;
  /** A chave Pix gravada (canônica). Fica só aqui, no falso: nenhuma resposta a devolve, só a máscara. */
  chavePixGuardada: string | null;
  /** Os corpos recebidos pelo `PUT /financeiro/formas-de-recebimento`, na ordem (inclusive os recusados). */
  formasRecebidas: FormasDeRecebimentoRequest[];
  /** Preenchida: o próximo `PUT` das formas responde 422 `FORMAS_INVALIDAS` com estes campos (uma vez), como o servidor faria. */
  recusaDasFormas: { field: string; message: string }[] | null;
  /** Os ids recebidos pelo `POST /aluno/financeiro/cobrancas/{id}/pix`. */
  pixPedidos: string[];
  /** O que `POST /contratacoes/previa-de-geracao` devolve (D10); a API calcula, o falso só devolve o que o teste pôs. */
  previaDeGeracao: PreviaDeGeracao;
  /** Quantas das próximas prévias respondem 500 (o "Tentar de novo"). */
  falhasDaPrevia: number;
  /** Espera antes de responder a prévia, em ms (o "Contratar plano" fica desabilitado enquanto ela carrega). */
  atrasoDaPreviaMs: number;
  /** Os corpos recebidos pela prévia, na ordem (inclusive os que falharam). */
  previasRecebidas: unknown[];
  /** Os `versao` recebidos pelo `POST /financeiro/formas-de-recebimento/pix/apagar` (D12). */
  apagarPixRecebidos: unknown[];
  /** Os corpos recebidos pela prévia e pelo confirmar do Renegociar (D14), na ordem (inclusive os recusados). */
  previasDaRenegociacao: PreviaDaRenegociacaoRequest[];
  renegociacoesRecebidas: RenegociarRequest[];
  /** Os pedidos de renegociação já feitos (idempotência): o mesmo `pedidoId` de novo responde 200 com a mesma resposta. */
  renegociacoesFeitas: Record<string, RenegociacaoResponse>;
  /** Preenchida: a próxima chamada daquela rota do Renegociar responde este erro (uma vez). */
  recusaDaRenegociacao: { rota: 'previa' | 'confirmar' | 'desfazer'; status: number; codigo: string; fieldErrors?: { field: string; message: string }[] } | null;
  /** Os ids de acordo recebidos pelo desfazer. */
  acordosDesfeitos: string[];
  /**
   * Contrato fechado (`api/financeiroContrato.ts`): o modo e o total de cada contratação fechada; o bloco `contrato` da
   * resposta é calculado aqui, das cobranças ligadas a ela (o falso faz o papel do servidor). Sem entrada = recorrente.
   */
  contratos: Record<string, { modo: ModoFechado; valorTotalCentavos: number }>;
  /** Os corpos recebidos pela prévia do contrato, na ordem. */
  previasDoContrato: PreviaDoContratoRequest[];
  /** Espera antes de responder a prévia do contrato, em ms (o "Criar contrato" fica desabilitado enquanto ela carrega). */
  atrasoDaPreviaDoContratoMs: number;
  /** Os corpos recebidos pelo `POST /contratacoes/{id}/pagamentos-do-saldo` e os pedidos já feitos (idempotência). */
  pagamentosDoSaldo: PagamentoDoSaldoRequest[];
  pagamentosDoSaldoFeitos: Record<string, { assinatura: string; resposta: PagamentoDoSaldoResponse }>;
  /** Verdadeiro: o próximo pagamento do saldo responde 409 `PEDIDO_JA_USADO` uma vez (o pedido já existia com outros dados). */
  pedidoDoSaldoJaUsado: boolean;
}

const SEM_ABERTAS = { quantidade: 0, valorCentavos: 0 };
export const RESUMO_DA_SAIDA_VAZIO: ResumoDaSaidaDoAluno = { aCancelar: SEM_ABERTAS, emAberto: SEM_ABERTAS, minimoAte: null, mesesQueFaltam: 0, contratoFechadoVigente: null };

/** Os lembretes como a API devolve numa consultoria que nunca os configurou. */
export const LEMBRETES_PADRAO: Lembretes = {
  ligado: false, diasAntes: 3, noDia: true, diasDepois: 3, versao: null, emailDisponivel: true,
  atrasoAvisoLigado: false, atrasoAvisoDias: 3, pausaAutomaticaLigada: false, pausaAutomaticaDias: 10,
};

/** As formas como a API devolve numa consultoria que nunca as gravou: InfinitePay e Manual ligados, sem Pix. */
export const FORMAS_PADRAO: FormasDeRecebimento = { infinitePay: true, linkProprio: false, pix: false, manual: true, pixConfig: null, versao: null };

/** Chave Pix fictícia (e-mail de exemplo) e a máscara que a API devolveria para ela. */
export const CHAVE_PIX_FALSA = 'treinador@exemplo.invalid';
export const CHAVE_PIX_FALSA_MASCARADA = 't***@exemplo.invalid';

/** Formas já gravadas com o Pix ligado (chave de e-mail fictícia), como a API devolve: só a máscara da chave. */
export const FORMAS_COM_PIX: FormasDeRecebimento = {
  infinitePay: true, linkProprio: true, pix: true, manual: true, versao: 2,
  pixConfig: { tipoChave: 'EMAIL', chaveConfigurada: true, chaveMascarada: CHAVE_PIX_FALSA_MASCARADA, nomeRecebedor: 'Treino Exemplo', cidade: 'Cascavel' },
};

/** O "código Pix" que a rota do aluno devolve: só o formato, sem chave de verdade (nenhum banco o aceitaria). */
export const CODIGO_PIX_FALSO = '00020126450014br.gov.bcb.pix0123chave-ficticia-do-teste5204000053039865406150.005802BR5914Treino Exemplo6008Cascavel62290525abcdef0123456789abcdef0126304ABCD';

/** A máscara da chave como a API (`ChavePix.mascarar`): nunca a chave inteira. */
function mascararChave(tipo: TipoDeChavePix, chave: string): string {
  const fim = (n: number) => chave.slice(-n);
  if (tipo === 'CPF') return `***.***.***-${fim(2)}`;
  if (tipo === 'CNPJ') return `**.***.***/****-${fim(2)}`;
  if (tipo === 'TELEFONE') return `+55 ** *****-${fim(4)}`;
  if (tipo === 'ALEATORIA') return `****-${fim(4)}`;
  const arroba = chave.indexOf('@');
  return arroba < 1 ? '***' : `${chave[0]}***${chave.slice(arroba)}`;
}

/** A chave canônica vale para o tipo? (O app já confere; aqui é a segunda barreira, como o servidor.) */
function chaveValida(tipo: string, chave: string): boolean {
  switch (tipo) {
    case 'CPF': return /^\d{11}$/.test(chave);
    case 'CNPJ': return /^[0-9A-Z]{12}\d{2}$/.test(chave);
    case 'EMAIL': return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(chave) && chave.length <= 77;
    case 'TELEFONE': return /^\+55\d{10,11}$/.test(chave);
    case 'ALEATORIA': return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(chave);
    default: return false;
  }
}

const TIPOS_DE_CHAVE: readonly string[] = ['CPF', 'CNPJ', 'EMAIL', 'TELEFONE', 'ALEATORIA'];

/** Como o `LinksExternos` do servidor: https, com host, sem usuário no endereço e na porta 443. */
function linkAceito(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !!u.hostname && !u.username && !u.password && (u.port === '' || u.port === '443');
  } catch {
    return false;
  }
}

const linkRecusado = (route: Route) => json(route, {
  status: 422, message: 'Confira os dados do plano.', codigo: 'PLANO_INVALIDO',
  fieldErrors: [{ field: 'linkDePagamento', message: 'Link não aceito. Use um link https completo.' }],
}, 422);

/**
 * As formas que se aplicam ao aluno, como o servidor (`FormasDePagamentoDoAluno.decidir`): InfinitePay com a forma ligada e o
 * recebimento online pronto; link próprio com a forma ligada e alguma mensalidade no preço do plano com link; Pix ligado e configurado com alguma aberta.
 */
function formasDoAluno(estado: EstadoFinanceiro, algumaAceitaLink: boolean): FormaDeRecebimento[] {
  const f = estado.formas;
  const algumaAberta = estado.cobrancas.some((c) => c.situacao === 'ABERTA');
  return [
    ...(f.infinitePay && estado.pagamentoOnline ? ['INFINITEPAY' as const] : []),
    ...(f.linkProprio && algumaAceitaLink ? ['LINK_PROPRIO' as const] : []),
    ...(f.pix && f.pixConfig && algumaAberta ? ['PIX' as const] : []),
    'MANUAL' as const,
  ];
}

export function estadoFinanceiro(parcial: Partial<EstadoFinanceiro> = {}): EstadoFinanceiro {
  return {
    planos: [], contratacoes: [], cobrancas: [], lancamentos: [], inadimplentes: [], painel: PAINEL_COM_DADOS,
    pedidosDeLancamento: {}, contas: [], dadosDasContas: {}, pedidosDeConta: {}, padroes: [], semConta: { pagamentos: 0, lancamentos: 0 }, comprovanteDisponivel: true, categorias: CATEGORIAS_PRONTAS.map((c) => ({ ...c })), transferencias: [],
    recebimento: { ...RECEBIMENTO_NAO_CONFIGURADO }, chaveGuardada: null, conferencias: [], pagamentoOnline: false, retornos: [],
    lembretes: { ...LEMBRETES_PADRAO }, lembretesDasCobrancas: {}, alunoRecebeLembretes: true, falhaAoDefinirLembretesDoAluno: null,
    pedidosDeLembretesDoAluno: [], renovacoes: null, renovacoesMeus: null, recusasDoLote: {}, lotesRecebidos: [], previas: {}, previaQueMuda: null,
    encerramentos: [], resumoDaSaida: RESUMO_DA_SAIDA_VAZIO, alunos: [], avulsasRecebidas: [], avulsasGeradas: {}, formas: { ...FORMAS_PADRAO }, chavePixGuardada: null,
    formasRecebidas: [], recusaDasFormas: null, pixPedidos: [],
    previaDeGeracao: { quantidade: 0, totalCentavos: 0, primeiraCompetencia: null, ultimaCompetencia: null }, falhasDaPrevia: 0, atrasoDaPreviaMs: 0,
    previasRecebidas: [], apagarPixRecebidos: [], previasDaRenegociacao: [], renegociacoesRecebidas: [], renegociacoesFeitas: {},
    recusaDaRenegociacao: null, acordosDesfeitos: [], contratos: {}, previasDoContrato: [], atrasoDaPreviaDoContratoMs: 0, pagamentosDoSaldo: [],
    pagamentosDoSaldoFeitos: {}, pedidoDoSaldoJaUsado: false, ...parcial,
  };
}

function ultimoDia(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

let sequencia = 0;
function idFalso(prefixo: string): string {
  sequencia += 1;
  return `${prefixo}0000000-0000-4000-8000-${String(sequencia).padStart(12, '0')}`;
}

/** O relógio fixo dos testes (`fixarHoje`) é 19/10/2026 em São Paulo. */
const HOJE = '2026-10-19';

/**
 * A prévia de uma contratação sem tempo mínimo, como a API: as abertas vencidas e as a vencer ficam (nenhuma opção cancela),
 * "Meses que faltam" e "Mês vigente" indisponíveis, "Outro valor" só em contratação recorrente.
 */
function previaSemMinimo(estado: EstadoFinanceiro, contratacao: ContratacaoResponse): PreviaDoEncerramento {
  const abertas = estado.cobrancas.filter((c) => c.contratacaoId === contratacao.id && c.situacao === 'ABERTA');
  const grupo = (lista: CobrancaResponse[]) => ({ quantidade: lista.length, valorCentavos: lista.reduce((s, c) => s + c.valorCentavos, 0) });
  const recorrente = contratacao.periodicidade !== 'PARCELA_UNICA';
  return {
    contratacaoId: contratacao.id, periodicidade: contratacao.periodicidade, situacao: contratacao.situacao, minimoAte: null, mesesQueFaltam: 0,
    regraDeSaida: null, vencidas: grupo(abertas.filter((c) => c.vencida)), aVencerNoMinimo: SEM_ABERTAS, aVencerQueFicam: grupo(abertas.filter((c) => !c.vencida)),
    cobrancasACancelar: [], comLinkVivo: 0, mesesNaoGerados: 0, valorDosNaoGeradosCentavos: 0,
    opcoes: [
      { opcao: 'FALTAM', disponivel: false, valorCentavos: null, motivo: 'A contratação não tem tempo mínimo.' },
      { opcao: 'VIGENTE', disponivel: false, valorCentavos: null, motivo: 'A contratação não tem tempo mínimo.' },
      { opcao: 'OUTRO', disponivel: recorrente, valorCentavos: null, motivo: recorrente ? null : 'Só em contratação recorrente.' },
      { opcao: 'NAO_COBRAR', disponivel: true, valorCentavos: null, motivo: null },
    ],
  };
}

/** `AAAA-MM-DD` + `meses`, com o dia preso ao último do mês (31/01 + 1 = 28/02), sempre contado do primeiro vencimento. */
function somarMesesNoFalso(iso: string, meses: number): string {
  const [ano, mes, dia] = iso.split('-').map(Number);
  const indice = mes - 1 + meses;
  const a = ano + Math.floor(indice / 12);
  const m = (indice % 12) + 1;
  return `${a}-${String(m).padStart(2, '0')}-${String(Math.min(dia, ultimoDia(a, m))).padStart(2, '0')}`;
}

/** Diferença em dias entre duas datas `AAAA-MM-DD` (dias de atraso das cobranças criadas no falso). */
const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);

/**
 * Os totais do `GET /financeiro/cobrancas` sobre o filtro inteiro, como o contrato: cancelada e estornada fora; vencido =
 * aberta com vencimento antes de hoje; em aberto inclui a vencida. CONTESTADA entra só no total (como a API: "pago" é
 * só PAGA, a mesma regra do recebido do painel), então total ≠ pago + em aberto.
 */
function totaisDoFalso(itens: readonly CobrancaResponse[]) {
  const validas = itens.filter((c) => c.situacao !== 'CANCELADA' && c.situacao !== 'ESTORNADA' && c.situacao !== 'RENEGOCIADA');
  const soma = (lista: readonly CobrancaResponse[]) => lista.reduce((s, c) => s + c.valorCentavos, 0);
  const abertas = validas.filter((c) => c.situacao === 'ABERTA');
  return {
    totalCentavos: soma(validas),
    pagoCentavos: soma(validas.filter((c) => c.situacao === 'PAGA')),
    emAbertoCentavos: soma(abertas),
    vencidoCentavos: soma(abertas.filter((c) => c.vencimento < HOJE)),
  };
}

/**
 * Os filtros do `GET /financeiro/cobrancas` (e do CSV dele), como a API: várias situações em OU (VENCIDA = aberta já vencida,
 * A_VENCER = aberta ainda no prazo), a busca pelo nome do aluno e vencimento, emissão (dia de `criadoEm`) e pagamento
 * (`pagoEm`) em dias inclusivos. As contagens dos segmentos usam os mesmos filtros, menos a situação.
 */
export function filtrarCobrancasFalsas(estado: Pick<EstadoFinanceiro, 'cobrancas'>, p: PedidoFalso) {
  const q = (k: string) => p.busca.get(k);
  const situacoes = p.busca.getAll('situacao');
  const busca = (q('busca') ?? '').toLowerCase();
  const entre = (dia: string | null | undefined, de: string | null, ate: string | null) =>
    (!de && !ate) || (!!dia && (!de || dia >= de) && (!ate || dia <= ate));
  const semSituacao = estado.cobrancas.filter((c) => (!busca || (c.alunoNome ?? '').toLowerCase().includes(busca))
    && (!q('alunoId') || c.alunoId === q('alunoId'))
    && entre(c.vencimento, q('de'), q('ate'))
    && entre(c.criadoEm?.slice(0, 10), q('emissaoDe'), q('emissaoAte'))
    && entre(c.pagoEm, q('pagoDe'), q('pagoAte')));
  const da = (s: string) => (c: CobrancaResponse) => (s === 'VENCIDA' ? c.situacao === 'ABERTA' && c.vencida
    : s === 'A_VENCER' ? c.situacao === 'ABERTA' && !c.vencida : c.situacao === s);
  return {
    itens: semSituacao.filter((c) => !situacoes.length || situacoes.some((s) => da(s)(c))),
    contagens: {
      aReceber: semSituacao.filter(da('ABERTA')).length, inadimplentes: semSituacao.filter(da('VENCIDA')).length,
      pagas: semSituacao.filter(da('PAGA')).length, todas: semSituacao.length,
    },
  };
}

/** O CSV de cobranças, com as colunas da exportação por período (só dados fictícios). */
function csvDasCobrancas(route: Route, cobrancas: readonly CobrancaResponse[]) {
  const linhas = cobrancas
    .map((c) => `COBRANCA;${c.vencimento};${c.descricao ?? c.planoNome ?? ''};${c.alunoNome ?? ''};${c.situacao};;;${c.tipo};;${(c.valorCentavos / 100).toFixed(2).replace('.', ',')};false`);
  const cabecalho = 'registro;data;descricao;aluno;situacao;forma;pago_em;tipo;categoria;valor;historico_financeiro_parcial';
  return route.fulfill({ status: 200, contentType: 'text/csv; charset=utf-8', body: [cabecalho, ...linhas].join('\n') });
}

const avulsaInvalida = (route: Route, fieldErrors: { field: string; message: string }[]) =>
  json(route, { status: 422, message: 'Confira os dados da cobrança avulsa.', codigo: 'COBRANCA_AVULSA_INVALIDA', fieldErrors }, 422);

/** Os `cobrancaIds` dos lotes de link e de exportação: 1 a 100, sem repetir (senão 400, como a API). */
const idsDoLoteValidos = (ids: unknown): ids is string[] =>
  Array.isArray(ids) && ids.length > 0 && ids.length <= 100 && new Set(ids).size === ids.length;

const conflito = (route: Route) => json(route, erroApi(409, 'Alguém alterou este registro.', 'CONFLITO_EDICAO').corpo, 409);

/** Contestar, estornar e manter paga: muda a situação se a atual permite, como a API (motivo e versão no corpo). */
function marcarSituacao(estado: EstadoFinanceiro, p: PedidoFalso, route: Route, de: CobrancaResponse['situacao'][],
                        para: CobrancaResponse['situacao'], codigo: string) {
  const id = p.caminho.split('/')[2];
  const c = p.corpo as { motivo: string; versao: number };
  const cobranca = estado.cobrancas.find((x) => x.id === id);
  if (!cobranca) return json(route, erroApi(404, 'Cobrança não encontrada.', 'NAO_ENCONTRADO').corpo, 404);
  if (cobranca.situacao === para) return json(route, cobranca);
  if (!de.includes(cobranca.situacao)) return json(route, erroApi(409, 'Não vale nesta situação.', codigo).corpo, 409);
  if (cobranca.versao !== c.versao) return conflito(route);
  Object.assign(cobranca, { situacao: para, motivo: c.motivo, versao: cobranca.versao + 1 });
  return json(route, cobranca);
}

type PlanoDoCorpo = {
  nome: string; valorCentavos: number; periodicidade: PlanoResponse['periodicidade']; tempoMinimoMeses?: number | null; regraDeSaida?: string | null;
  linkDePagamento?: string | null; incluiTreino?: boolean; incluiDieta?: boolean; kiwifyAssinatura?: boolean; kiwifyProdutoId?: string | null;
};
/**
 * Kiwify (D17, `financeiroKiwify.ts`): só no mensal (422 em `kiwifyAssinatura`), ligado com produto e o produto em um plano só
 * entre os não arquivados (422 em `kiwifyProdutoId`). `outros` = os planos da consultoria menos o que está sendo salvo.
 */
function recusaDaKiwify(c: PlanoDoCorpo, route: Route, outros: readonly PlanoResponse[]) {
  const repetido = !!c.kiwifyAssinatura && outros.some((o) => !o.arquivado && o.kiwifyAssinatura && o.kiwifyProdutoId === c.kiwifyProdutoId?.trim());
  const campo = c.kiwifyAssinatura && c.periodicidade !== 'MENSAL' ? { field: 'kiwifyAssinatura', message: 'A assinatura pela Kiwify só vale em plano mensal.' }
    : c.kiwifyAssinatura && !c.kiwifyProdutoId?.trim() ? { field: 'kiwifyProdutoId', message: 'Informe o produto da Kiwify.' }
      : repetido ? { field: 'kiwifyProdutoId', message: 'Outro plano já usa este produto da Kiwify.' } : null;
  return campo ? json(route, { status: 422, message: 'Confira os dados do plano.', codigo: 'PLANO_INVALIDO', fieldErrors: [campo] }, 422) : null;
}
const kiwifyDoCorpo = (c: PlanoDoCorpo) => ({ kiwifyAssinatura: c.kiwifyAssinatura === true, kiwifyProdutoId: c.kiwifyAssinatura ? (c.kiwifyProdutoId ?? null) : null });
/** Como a API (D13, V091): ausente vale `true`; os dois `false` = 422 `PLANO_INVALIDO` no campo `incluiTreino`. */
const semNadaIncluido = (c: PlanoDoCorpo) => c.incluiTreino === false && c.incluiDieta === false;
const nadaIncluido = (route: Route) => json(route, {
  status: 422, message: 'Confira os dados do plano.', codigo: 'PLANO_INVALIDO',
  fieldErrors: [{ field: 'incluiTreino', message: 'Marque pelo menos um: treino ou dieta.' }],
}, 422);
const minimoForaDoMensal = (c: PlanoDoCorpo) => c.periodicidade !== 'MENSAL' && (c.tempoMinimoMeses != null || c.regraDeSaida != null);
const minimoSoNoMensal = (route: Route) => json(route, {
  status: 422, message: 'Confira os dados do plano.', codigo: 'PLANO_INVALIDO',
  fieldErrors: [{ field: 'tempoMinimoMeses', message: 'O tempo mínimo só vale em plano mensal.' }],
}, 422);

type ErroDoFalso = { status: number; codigo: string; mensagem: string; fieldErrors?: { field: string; message: string }[] };

/**
 * O Renegociar (D14) como o servidor: confere o corpo (422 `RENEGOCIACAO_INVALIDA`), as originais (404, 409 não aberta, tipo,
 * versão, alunos diferentes) e calcula total = soma + acréscimo − desconto, em parcelas iguais com a sobra na última e o
 * vencimento contado do primeiro (dia preso ao fim do mês). Só o falso calcula: ele faz o papel do servidor.
 */
function contaDaRenegociacao(estado: EstadoFinanceiro, c: PreviaDaRenegociacaoRequest, comMotivo?: string):
  { erro: ErroDoFalso } | { originais: CobrancaResponse[]; previa: PreviaDaRenegociacao } {
  const campos: { field: string; message: string }[] = [];
  const ajusteValido = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 1_000_000_000;
  if (!Array.isArray(c.itens) || c.itens.length < 1 || c.itens.length > 100) campos.push({ field: 'itens', message: 'Escolha de 1 a 100 cobranças.' });
  else if (new Set(c.itens.map((i) => i.cobrancaId)).size !== c.itens.length) campos.push({ field: 'itens', message: 'Há cobrança repetida.' });
  if (!ajusteValido(c.acrescimoCentavos)) campos.push({ field: 'acrescimoCentavos', message: 'Acréscimo fora da faixa.' });
  if (!ajusteValido(c.descontoCentavos)) campos.push({ field: 'descontoCentavos', message: 'Desconto fora da faixa.' });
  if (!Number.isInteger(c.parcelas) || c.parcelas < 1 || c.parcelas > 12) campos.push({ field: 'parcelas', message: 'As parcelas vão de 1 a 12.' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.primeiroVencimento ?? '')) campos.push({ field: 'primeiroVencimento', message: 'Data inválida.' });
  if (comMotivo !== undefined && (!comMotivo.trim() || comMotivo.trim().length > 300)) campos.push({ field: 'motivo', message: 'Informe o motivo, até 300 caracteres.' });
  const invalida = (fieldErrors: { field: string; message: string }[]) => ({ erro: { status: 422, codigo: 'RENEGOCIACAO_INVALIDA', mensagem: 'Confira os dados da renegociação.', fieldErrors } });
  if (campos.length) return invalida(campos);
  const originais: CobrancaResponse[] = [];
  for (const item of c.itens) {
    const cobranca = estado.cobrancas.find((x) => x.id === item.cobrancaId);
    if (!cobranca) return { erro: { status: 404, codigo: 'COBRANCA_NAO_ENCONTRADA', mensagem: 'Cobrança não encontrada.' } };
    if (cobranca.situacao !== 'ABERTA') return { erro: { status: 409, codigo: 'COBRANCA_NAO_ABERTA', mensagem: 'A cobrança não está em aberto.' } };
    if (cobranca.tipo !== 'MENSALIDADE' && cobranca.tipo !== 'AVULSA') return { erro: { status: 409, codigo: 'COBRANCA_NAO_RENEGOCIAVEL', mensagem: 'Esta cobrança não se renegocia.' } };
    // D3 (18/11): qualquer automática no lote barra o pedido todo, na prévia e no confirmar, com esta mensagem fixa.
    if (cobranca.cobrancaAutomatica === 'KIWIFY') {
      return { erro: { status: 409, codigo: 'RENEGOCIACAO_COBRANCA_AUTOMATICA', mensagem: 'Esta cobrança é cobrada automaticamente pela Kiwify e não pode ser renegociada.' } };
    }
    if (cobranca.versao !== item.versao) return { erro: { status: 409, codigo: 'CONFLITO_EDICAO', mensagem: 'Alguém alterou este registro.' } };
    originais.push(cobranca);
  }
  if (new Set(originais.map((o) => o.alunoId)).size > 1) return { erro: { status: 409, codigo: 'COBRANCAS_DE_ALUNOS_DIFERENTES', mensagem: 'Alunos diferentes.' } };
  const soma = originais.reduce((t, o) => t + o.valorCentavos, 0);
  const total = soma + c.acrescimoCentavos - c.descontoCentavos;
  if (total < c.parcelas) return invalida([{ field: 'descontoCentavos', message: 'O desconto não pode zerar o total.' }]);
  const base = Math.floor(total / c.parcelas);
  const parcelas = Array.from({ length: c.parcelas }, (_, i) => ({
    numero: i + 1, vencimento: somarMesesNoFalso(c.primeiroVencimento, i),
    valorCentavos: i === c.parcelas - 1 ? total - base * (c.parcelas - 1) : base,
    descricao: c.parcelas > 1 ? `Renegociação (Parcela ${i + 1}/${c.parcelas})` : 'Renegociação',
  }));
  return {
    originais,
    previa: {
      alunoId: originais[0].alunoId, quantidadeDeOriginais: originais.length, somaDosOriginaisCentavos: soma, acrescimoCentavos: c.acrescimoCentavos,
      descontoCentavos: c.descontoCentavos, totalCentavos: total, parcelas,
    },
  };
}

const respostaDeErro = (route: Route, e: ErroDoFalso) => json(route, erroApi(e.status, e.mensagem, e.codigo, e.fieldErrors ?? []).corpo, e.status);

/** A recusa forçada do teste para a rota (uma vez). */
function recusaForcada(estado: EstadoFinanceiro, rota: 'previa' | 'confirmar' | 'desfazer', route: Route) {
  const r = estado.recusaDaRenegociacao;
  if (!r || r.rota !== rota) return null;
  estado.recusaDaRenegociacao = null;
  return respostaDeErro(route, { ...r, mensagem: 'Recusado pelo servidor.' });
}

/** O bloco `contrato` como o servidor (D5): pago = PAGA; saldo = total − pago; limite = total − PAGA − ABERTA − CONTESTADA. */
function resumoDoContratoFalso(estado: EstadoFinanceiro, contratacao: ContratacaoResponse): ResumoDoContrato | null {
  const contrato = estado.contratos[contratacao.id];
  if (!contrato) return null;
  const doContrato = estado.cobrancas.filter((c) => c.contratacaoId === contratacao.id && ehDoContratoFalso(estado, c) && c.situacao !== 'CANCELADA' && c.situacao !== 'ESTORNADA');
  const soma = (lista: CobrancaResponse[]) => lista.reduce((t, c) => t + c.valorCentavos, 0);
  const pagas = doContrato.filter((c) => c.situacao === 'PAGA');
  const reservam = doContrato.filter((c) => c.situacao === 'PAGA' || c.situacao === 'ABERTA' || c.situacao === 'CONTESTADA');
  const vencidas = doContrato.filter((c) => c.situacao === 'ABERTA' && c.vencida).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const antiga = vencidas[0];
  return {
    modo: contrato.modo, valorTotalCentavos: contrato.valorTotalCentavos, pagoCentavos: soma(pagas),
    saldoCentavos: Math.max(0, contrato.valorTotalCentavos - soma(pagas)), limiteDeLancamentoCentavos: Math.max(0, contrato.valorTotalCentavos - soma(reservam)),
    cobrancasPagas: pagas.length, cobrancasTotal: doContrato.length, vencidas: vencidas.length, valorVencidoCentavos: soma(vencidas),
    maisAntigaVencida: antiga ? { cobrancaId: antiga.id, descricao: antiga.descricao ?? '', vencimento: antiga.vencimento, diasDeAtraso: antiga.diasDeAtraso ?? 0 } : null,
  };
}

const MESES_DO_PERIODO: Record<PlanoResponse['periodicidade'], number> = { MENSAL: 1, TRIMESTRAL: 3, SEMESTRAL: 6, ANUAL: 12, PARCELA_UNICA: 1 };
const MENSAGEM_CONTRATO_FECHADO_VIGENTE = 'Encerre o contrato antes de inativar (com ou sem multa).';

/** A contratação ATIVA de contrato fechado do aluno (D13: trava o inativar), ou nula. */
const contratoFechadoVigenteFalso = (estado: EstadoFinanceiro, alunoId: string) =>
  estado.contratacoes.find((c) => c.alunoId === alunoId && c.situacao === 'ATIVA' && !!estado.contratos[c.id]) ?? null;

/** Como a API: as parcelas por vencimento (estável) antes de conferir e de rotular "Parcela k/n"; os índices dos erros são desta ordem. */
const ordenadasPorVencimento = <T extends { vencimento: string }>(parcelas: readonly T[]): T[] =>
  parcelas.map((p, i) => ({ p, i })).sort((a, b) => a.p.vencimento.localeCompare(b.p.vencimento) || a.i - b.i).map((x) => x.p);

/** Cobrança de contrato fechado, como a API (`CobrancaAluno.DO_CONTRATO`): AVULSA/RENEGOCIACAO ligadas; a multa SAIDA fica fora. */
const ehDoContratoFalso = (estado: EstadoFinanceiro, c: CobrancaResponse) =>
  !!c.contratacaoId && !!estado.contratos[c.contratacaoId] && (c.tipo === 'AVULSA' || c.tipo === 'RENEGOCIACAO');

/**
 * A prévia do contrato como o servidor: sem parcelas divide o restante (sobra na última, um mês por parcela); com parcelas
 * só soma. A Entrada vem como primeira linha (`numero` nulo); soma errada das parcelas é 200 com `fecha: false`; entrada
 * acima do total é 422 `CONTRATO_INVALIDO` em `entrada.valorCentavos`. Parcela depois do fim da vigência passa (a API não trava).
 */
function previaDoContratoFalsa(c: PreviaDoContratoRequest): PreviaDoContrato | ErroDoFalso {
  const invalido = (field: string, message: string): ErroDoFalso => ({ status: 422, codigo: 'CONTRATO_INVALIDO', mensagem: 'Confira os dados do contrato.', fieldErrors: [{ field, message }] });
  if (!Number.isInteger(c.valorTotalCentavos) || c.valorTotalCentavos < 1) return invalido('valorTotalCentavos', 'Informe o valor total.');
  const entrada = c.entrada?.valorCentavos ?? 0;
  // Como a API (nos dois modos): entrada acima do total é 422 no campo (não `fecha: false`).
  if (entrada > c.valorTotalCentavos) return invalido('entrada.valorCentavos', 'A entrada não pode passar do valor total.');
  let parcelas: PreviaDoContrato['parcelas'];
  if (c.modoCobranca === 'SALDO_ABERTO') {
    parcelas = [];
  } else if (c.parcelas) {
    if (c.parcelas.length < 1 || c.parcelas.length > 12) return invalido('parcelas', 'Escolha de 1 a 12 parcelas.');
    parcelas = ordenadasPorVencimento(c.parcelas).map((p, i, todas) => ({ ...p, numero: i + 1, descricao: `Parcela ${i + 1}/${todas.length}` }));
  } else {
    const n = c.quantidade ?? 0;
    if (!Number.isInteger(n) || n < 1 || n > 12) return invalido('quantidade', 'Escolha de 1 a 12 parcelas.');
    const restante = c.valorTotalCentavos - entrada;
    if (restante === 0) return invalido('entrada.valorCentavos', 'A entrada já é o valor total: não sobra nada para parcelar. Use Entrada + saldo livre ou um plano de parcela única.');
    if (restante < n) return invalido('valorTotalCentavos', 'O valor total precisa cobrir a entrada e ao menos 1 centavo por parcela.');
    const base = Math.floor(restante / n);
    parcelas = Array.from({ length: n }, (_, i) => ({
      vencimento: somarMesesNoFalso(c.primeiroVencimento ?? HOJE, i), valorCentavos: i === n - 1 ? restante - base * (n - 1) : base, numero: i + 1, descricao: `Parcela ${i + 1}/${n}`,
    }));
  }
  const somaCentavos = entrada + parcelas.reduce((t, p) => t + p.valorCentavos, 0);
  const linhas = c.entrada ? [{ numero: null, descricao: 'Entrada', vencimento: c.entrada.data, valorCentavos: c.entrada.valorCentavos }, ...parcelas] : parcelas;
  const fecha = c.modoCobranca === 'SALDO_ABERTO' ? somaCentavos <= c.valorTotalCentavos : somaCentavos === c.valorTotalCentavos;
  // Como a API: total − entrada nos dois modos, sem olhar as parcelas.
  return { parcelas: linhas, somaCentavos, fecha, diferencaCentavos: c.valorTotalCentavos - somaCentavos, restanteCentavos: c.valorTotalCentavos - entrada };
}

/** A prévia de encerramento do contrato fechado (D7): só "Não cobrar" e "Outro valor" (a multa); as de hoje em diante são canceladas. */
function previaDoContratoFechado(estado: EstadoFinanceiro, contratacao: ContratacaoResponse): PreviaDoEncerramento {
  const base = previaSemMinimo(estado, contratacao);
  const abertas = estado.cobrancas.filter((c) => c.contratacaoId === contratacao.id && c.situacao === 'ABERTA')
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const item = (c: CobrancaResponse) => ({ cobrancaId: c.id, descricao: c.descricao ?? '', vencimento: c.vencimento, valorCentavos: c.valorCentavos });
  const motivo = 'O contrato fechado não tem tempo mínimo.';
  return {
    ...base,
    opcoes: [
      { opcao: 'FALTAM', disponivel: false, valorCentavos: null, motivo },
      { opcao: 'VIGENTE', disponivel: false, valorCentavos: null, motivo },
      { opcao: 'OUTRO', disponivel: true, valorCentavos: null, motivo: null },
      { opcao: 'NAO_COBRAR', disponivel: true, valorCentavos: null, motivo: null },
    ],
    aCancelar: abertas.filter((c) => c.vencimento >= HOJE).map(item),
    vencidasQueFicam: abertas.filter((c) => c.vencimento < HOJE).map(item),
    cobrancasACancelar: abertas.filter((c) => c.vencimento >= HOJE).map((c) => c.id),
    comLinkVivo: 0,
  };
}

/**
 * Contratar no modo fechado, como o servidor: plano da Kiwify recusado (D11), soma conferida (parcelas) ou entrada até o
 * total (saldo livre); nasce a entrada AVULSA "Entrada" (paga ou aberta) e, nas fixas, as parcelas RENEGOCIACAO "Parcela k/n".
 */
function contratarContratoFalso(estado: EstadoFinanceiro, c: ContratarContratoRequest, plano: PlanoResponse, route: Route) {
  const invalido = (field: string, message: string) => respostaDeErro(route, { status: 422, codigo: 'CONTRATO_INVALIDO', mensagem: 'Confira o contrato.', fieldErrors: [{ field, message }] });
  if (plano.kiwifyAssinatura) return invalido('modoCobranca', 'Plano com assinatura pela Kiwify só aceita cobrança recorrente.');
  const entrada = c.entrada?.valorCentavos ?? 0;
  if (c.modoCobranca === 'PARCELADO_FIXO') {
    const soma = entrada + (c.parcelas ?? []).reduce((t, x) => t + x.valorCentavos, 0);
    if (!c.parcelas?.length || soma !== c.valorTotalCentavos) return invalido('parcelas', 'A soma das cobranças não fecha com o valor total.');
  } else if (entrada > c.valorTotalCentavos) return invalido('entrada.valorCentavos', 'A entrada não pode passar do valor total.');
  const contratacao: ContratacaoResponse = {
    id: idFalso('e'), alunoId: ALUNO_FINANCEIRO_ID, planoComercialId: plano.id, planoNome: plano.nome, periodicidade: plano.periodicidade,
    valorCentavos: c.valorTotalCentavos, motivoValor: null, inicio: c.inicio, diaVencimento: Number(c.inicio.slice(8)), situacao: 'ATIVA', encerradaEm: null,
    criadoEm: '2026-10-19T12:00:00Z', versao: 0, minimoAte: null, terminoVigencia: somarMesesNoFalso(c.inicio, MESES_DO_PERIODO[plano.periodicidade]),
  };
  estado.contratacoes.push(contratacao);
  estado.contratos[contratacao.id] = { modo: c.modoCobranca, valorTotalCentavos: c.valorTotalCentavos };
  const nova = (extra: Partial<CobrancaResponse>): CobrancaResponse => ({
    ...COBRANCA_ATRASADA, id: idFalso('c'), contratacaoId: contratacao.id, alunoId: ALUNO_FINANCEIRO_ID, alunoNome: ALUNO.nome, planoNome: plano.nome,
    competencia: null, vencida: false, diasDeAtraso: null, criadoEm: '2026-10-19T12:00:00Z', ...extra,
  });
  if (c.entrada) {
    estado.cobrancas.push(nova({
      vencimento: c.entrada.data, valorCentavos: c.entrada.valorCentavos, tipo: 'AVULSA', descricao: 'Entrada',
      ...(c.entrada.jaPaga ? { situacao: 'PAGA', forma: c.entrada.forma ?? null, provedor: 'MANUAL', pagoEm: c.entrada.data } : { situacao: 'ABERTA' }),
    }));
  }
  const acordoId = idFalso('f');
  ordenadasPorVencimento(c.parcelas ?? []).forEach((x, i, todas) => estado.cobrancas.push(nova({
    vencimento: x.vencimento, valorCentavos: x.valorCentavos, situacao: 'ABERTA', tipo: 'RENEGOCIACAO', descricao: `Parcela ${i + 1}/${todas.length}`, acordoId,
  })));
  return json(route, { ...contratacao, contrato: resumoDoContratoFalso(estado, contratacao) }, 201);
}

/** O conteúdo de um lançamento como a API o grava: a categoria digitada vira cadastro e o vencimento só existe no que está a pagar. */
function conteudoDoLancamento(estado: EstadoFinanceiro, c: LancamentoRequest) {
  let categoria = estado.categorias.find((x) => (c.categoriaId ? x.id === c.categoriaId : x.nome === c.categoria));
  if (!categoria && c.categoria) {
    categoria = { id: idFalso('ca'), nome: c.categoria, grupo: c.tipo === 'ENTRADA' ? 'RECEITA' : 'DESPESA', codigo: null, arquivada: false, usada: true, versao: 0 };
    estado.categorias.push(categoria);
  }
  const situacao = c.situacao ?? 'PAGO';
  return {
    data: c.data, descricao: c.descricao, valorCentavos: c.valorCentavos, tipo: c.tipo, categoria: categoria?.nome ?? null, categoriaId: categoria?.id ?? null, contaId: c.contaId ?? null,
    situacao, vencimento: situacao === 'A_PAGAR' ? c.data : null, paraQuem: c.paraQuem ?? null, forma: c.forma ?? null, observacao: c.observacao ?? null,
  };
}

const naPosicao = (p: PedidoFalso, n: number) => p.caminho.split('/')[n] ?? '';

/**
 * `GET /financeiro/extrato` como a API: os lançamentos realizados, as cobranças pagas e as transferências, filtrados, somados e em
 * páginas de 50. A transferência só entra nos totais com uma conta escolhida.
 */
function extratoFalso(estado: EstadoFinanceiro, p: PedidoFalso): PaginaDoExtrato {
  const [de, ate, conta, categoria, tipo, busca] = ['de', 'ate', 'conta', 'categoria', 'tipo', 'busca'].map((c) => p.busca.get(c));
  const vazio = { categoria: null, grupo: null, descricao: null, alunoNome: null, cobranca: null, lancamento: null, transferencia: null, destinoId: null };
  const todos: ItemDoExtrato[] = [
    ...estado.lancamentos.filter((l) => l.situacao === 'PAGO').map((l) => ({
      ...vazio, origem: 'LANCAMENTO' as const, id: l.id, data: l.data, tipo: l.tipo, valorCentavos: l.valorCentavos, contaId: l.contaId, categoria: l.categoria,
      grupo: estado.categorias.find((c) => c.id === l.categoriaId)?.grupo ?? null, descricao: l.descricao, lancamento: l,
    })),
    ...estado.cobrancas.filter((c) => c.situacao === 'PAGA').map((c) => ({
      ...vazio, origem: 'COBRANCA' as const, id: c.id, data: c.pagoEm!, tipo: 'ENTRADA' as const, valorCentavos: c.valorCentavos, contaId: null, categoria: 'Consultoria',
      grupo: 'RECEITA' as const, alunoNome: c.alunoNome, cobranca: c,
      descricao: c.tipo === 'MENSALIDADE' ? 'Mensalidade' : c.tipo === 'SAIDA' ? 'Saída antes do prazo' : c.descricao ?? 'Cobrança avulsa',
    })),
    ...estado.transferencias.map((t) => ({
      ...vazio, origem: 'TRANSFERENCIA' as const, id: t.id, data: t.data, tipo: conta === t.destinoId ? 'ENTRADA' as const : conta === t.origemId ? 'SAIDA' as const : null,
      valorCentavos: t.valorCentavos, contaId: t.origemId, destinoId: t.destinoId, descricao: t.descricao, transferencia: t,
    })),
  ];
  const itens = todos.filter((i) => (!de || i.data >= de) && (!ate || i.data <= ate)
    && (!conta || (conta === 'SEM' ? !i.contaId : i.contaId === conta || i.destinoId === conta))
    && (!categoria || categoriaDoItem(estado, i) === categoria)
    && (!tipo || (tipo === 'TRANSFERENCIA' ? i.origem === tipo : i.tipo === tipo))
    && (!busca || `${i.descricao ?? ''} ${i.alunoNome ?? ''}`.toLowerCase().includes(busca.toLowerCase())))
    .sort((a, b) => b.data.localeCompare(a.data));
  const soma = (t: 'ENTRADA' | 'SAIDA') => itens.filter((i) => i.tipo === t).reduce((total, i) => total + i.valorCentavos, 0);
  const pagina = Number(p.busca.get('pagina') ?? 0);
  return {
    itens: itens.slice(pagina * 50, (pagina + 1) * 50), total: itens.length, pagina,
    entrouCentavos: soma('ENTRADA'), saiuCentavos: soma('SAIDA'), diferencaCentavos: soma('ENTRADA') - soma('SAIDA'),
  };
}

/** Antes deste mês a consultoria fictícia não existia: sem nada registrado, é sem dado. */
const MES_DA_CONSULTORIA = '2026-06';
const mesAntes = (mes: string) => { const [ano, m] = mes.split('-').map(Number); return new Date(Date.UTC(ano, m - 2, 1)).toISOString().slice(0, 7); };

/** `GET /financeiro/resultado`: o mesmo recorte do extrato somado por categoria, com o mês anterior inteiro (hoje = 19/10/2026); mês futuro é nulo (400). */
export function resultadoFalso(estado: EstadoFinanceiro, p: PedidoFalso): ResultadoDoFinanceiro | null {
  const mes = p.busca.get('mes') ?? '2026-10';
  if (mes > '2026-10') return null;
  const antes = p.busca.get('comparar') ?? mesAntes(mes);
  const periodo = { de: `${mes}-01`, ate: mes === '2026-10' ? '2026-10-19' : fimDoMes(mes) };
  const periodoAnterior = { de: `${antes}-01`, ate: fimDoMes(antes) };
  const itens = (de: string, ate: string) => extratoFalso(estado, { ...p, busca: new URLSearchParams({ de, ate }) }).itens.filter((i) => i.tipo)
    .map((i) => ({ grupo: i.grupo ?? (i.tipo === 'ENTRADA' ? 'RECEITA' as const : 'DESPESA' as const), categoria: i.categoria, valor: i.valorCentavos }));
  const [noMes, noAnterior] = [itens(periodo.de, periodo.ate), itens(periodoAnterior.de, periodoAnterior.ate)];
  type Item = (typeof noMes)[number];
  const soma = (lista: Item[], quais: (i: Item) => boolean) => lista.filter(quais).reduce((total, i) => total + i.valor, 0);
  const semDado = (m: string, lista: Item[]) => m < MES_DA_CONSULTORIA && lista.length === 0;
  const totais = (lista: Item[]): TotaisDoResultado => {
    const [receitas, despesas, retiradas] = (['RECEITA', 'DESPESA', 'RETIRADA'] as const).map((g) => soma(lista, (i) => i.grupo === g));
    return { receitasCentavos: receitas, despesasCentavos: despesas, resultadoCentavos: receitas - despesas, retiradasCentavos: retiradas };
  };
  const chaves = [...new Map([...noMes, ...noAnterior].map((i) => [`${i.grupo}|${i.categoria}`, i])).values()];
  const ordem = ['RECEITA', 'DESPESA', 'RETIRADA'];
  const semAnterior = semDado(antes, noAnterior);
  return {
    mes, parcial: mes === '2026-10', periodo, periodoAnterior,
    totais: semDado(mes, noMes) ? null : totais(noMes), totaisAnteriores: semAnterior ? null : totais(noAnterior),
    categorias: semDado(mes, noMes) ? [] : chaves.map(({ grupo, categoria }) => {
      const desta = (i: Item) => i.grupo === grupo && i.categoria === categoria;
      return {
        categoriaId: estado.categorias.find((c) => c.nome === categoria && c.grupo === grupo)?.id ?? null, categoria, grupo,
        valorCentavos: soma(noMes, desta), anteriorCentavos: semAnterior ? null : soma(noAnterior, desta),
      };
    }).sort((a, b) => ordem.indexOf(a.grupo) - ordem.indexOf(b.grupo) || b.valorCentavos - a.valorCentavos),
  };
}
const fimDoMes = (mes: string) => { const [ano, m] = mes.split('-').map(Number); return new Date(Date.UTC(ano, m, 0)).toISOString().slice(0, 10); };

const categoriaDoItem = (estado: EstadoFinanceiro, i: ItemDoExtrato) =>
  (i.lancamento ? i.lancamento.categoriaId : i.cobranca ? estado.categorias.find((c) => c.codigo === 'PRONTA_1')?.id : null);

/** `GET /financeiro/categorias/uso`: do dia 1 até hoje (19/10/2026), pelo mesmo extrato; a que só tem movimento anterior vem zerada. */
function usoFalso(estado: EstadoFinanceiro): UsoDasCategorias {
  const [de, ate] = ['2026-10-01', '2026-10-19'];
  const doExtrato = (id: string, filtro: Record<string, string>) => extratoFalso(estado, { metodo: 'GET', caminho: '', corpo: null, busca: new URLSearchParams({ categoria: id, ate, ...filtro }) });
  return {
    de, ate,
    categorias: estado.categorias.filter((c) => doExtrato(c.id, {}).total > 0).map((c) => {
      const mes = doExtrato(c.id, { de });
      return { categoriaId: c.id, quantidade: mes.total, valorCentavos: mes.entrouCentavos + mes.saiuCentavos };
    }),
  };
}

/** `GET /financeiro/a-pagar`: as saídas a pagar, com os totais por vencimento (hoje = 19/10/2026, o relógio dos testes). */
function aPagarFalso(estado: EstadoFinanceiro): ContasAPagar {
  const itens = estado.lancamentos.filter((l) => l.situacao === 'A_PAGAR' && l.tipo === 'SAIDA').sort((a, b) => a.data.localeCompare(b.data));
  const grupo = (quais: LancamentoResponse[]) => ({ quantidade: quais.length, valorCentavos: quais.reduce((total, l) => total + l.valorCentavos, 0) });
  return {
    itens,
    atrasadas: grupo(itens.filter((l) => l.data < '2026-10-19')),
    hoje: grupo(itens.filter((l) => l.data === '2026-10-19')),
    proximos7: grupo(itens.filter((l) => l.data > '2026-10-19' && l.data <= '2026-10-26')),
    depois: grupo(itens.filter((l) => l.data > '2026-10-26')),
  };
}

/** Lançamento existente, comprovante, contas, transferências e categorias. */
function rotasDeMovimentacoes(estado: EstadoFinanceiro): RespostasApi {
  const recusa = (route: Route, status: number, mensagem: string, codigo: string) => json(route, erroApi(status, mensagem, codigo).corpo, status);
  const lancamento = (p: PedidoFalso) => estado.lancamentos.find((l) => l.id === naPosicao(p, 3));
  const conta = (p: PedidoFalso) => estado.contas.find((c) => c.id === naPosicao(p, 3));
  const categoria = (p: PedidoFalso) => estado.categorias.find((c) => c.id === naPosicao(p, 3));
  /** O nome é único por grupo, sem caixa nem acento, também contra as arquivadas. */
  const semAcento = (nome: string) => nome.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const repetida = (c: CategoriaRequest, menos?: Categoria) => estado.categorias.some((x) => x !== menos && x.grupo === c.grupo && semAcento(x.nome) === semAcento(c.nome));
  /** Muda o item e devolve com a versão seguinte; versão velha = 409, como a API. */
  const mudar = <T extends { versao: number }>(route: Route, item: T | undefined, mudanca: Partial<T>, versao?: number | null) => {
    if (!item) return recusa(route, 404, 'Não encontrado.', 'NAO_ENCONTRADO');
    if (versao !== undefined && versao !== item.versao) return recusa(route, 409, 'Outra pessoa alterou.', 'CONFLITO_EDICAO');
    Object.assign(item, mudanca, { versao: item.versao + 1 });
    return json(route, item);
  };
  const tirar = <T extends { id: string }>(route: Route, lista: T[], id: string) => { lista.splice(lista.findIndex((x) => x.id === id), 1); return route.fulfill({ status: 204 }); };
  /** Como a API: omitido mantém, vazio apaga, `removerDados` apaga os quatro e "Em mãos" apaga tudo; a lista só diz o que há. */
  const final = (numero: string | null) => { const n = (numero ?? '').replace(/[^0-9Xx]/g, ''); return n ? n.slice(-Math.min(4, Math.floor(n.length / 2))) : null; };
  const conteudoDaConta = (c: ContaRequest, id: string, bancoAntes: string | null) => {
    const some = c.removerDados || c.tipo === 'DINHEIRO';
    const antes = (!some && estado.dadosDasContas[id]) || { titular: null, agencia: null, numero: null, modalidade: null };
    const novo = <V extends string>(v: V | '' | undefined, guardado: V | null) => (v === undefined ? guardado : v || null);
    const d: DadosDaConta = {
      titular: novo(c.dados?.titular, antes.titular), agencia: novo(c.dados?.agencia, antes.agencia), numero: novo(c.dados?.numero, antes.numero), modalidade: novo(c.dados?.modalidade, antes.modalidade),
    };
    estado.dadosDasContas[id] = d;
    return {
      nome: c.nome, tipo: c.tipo, saldoInicialCentavos: c.saldoInicialCentavos, dataInicial: c.dataInicial, bancoCodigo: c.tipo === 'DINHEIRO' ? null : novo(c.bancoCodigo, bancoAntes),
      dados: { temTitular: !!d.titular, temAgencia: !!d.agencia, finalDaConta: final(d.numero), modalidade: d.modalidade },
    };
  };
  const dadosDaTransferencia = (c: TransferenciaRequest) => ({ origemId: c.origemId, destinoId: c.destinoId, valorCentavos: c.valorCentavos, data: c.data, descricao: c.descricao ?? null });
  return {
    'GET /financeiro/extrato': (p, route) => json(route, extratoFalso(estado, p)),
    'GET /financeiro/a-pagar': (_p, route) => json(route, aPagarFalso(estado)),
    'GET /financeiro/resultado': (p, route) => {
      const r = resultadoFalso(estado, p);
      return r ? json(route, r) : recusa(route, 400, 'Mês inválido.', 'REQUISICAO_INVALIDA');
    },
    'GET /financeiro/exportacao/resultado': (p, route) => route.fulfill({
      status: 200, contentType: 'text/csv; charset=utf-8', body: `\uFEFFmes;grupo;categoria;valor;valor_mes_anterior;historico_financeiro_parcial\r\n${p.busca.get('mes')};TOTAL;Receitas;150,00;;false\r\n`,
    }),
    'POST /financeiro/lancamentos/{id}/pagar': (p, route) => {
      const c = p.corpo as PagarRequest;
      return mudar(route, lancamento(p), { situacao: 'PAGO', data: c.data, valorCentavos: c.valorCentavos, contaId: c.contaId }, c.versao);
    },
    'POST /financeiro/lancamentos/{id}/desfazer-pagamento': (p, route) => {
      const l = lancamento(p);
      return mudar(route, l, { situacao: 'A_PAGAR', data: l?.vencimento ?? l?.data }, (p.corpo as { versao: number }).versao);
    },
    'POST /financeiro/contas/{id}/definir-sem-conta-itens': (p, route) => {
      const c = p.corpo as ItensSemConta;
      const contaId = naPosicao(p, 3);
      estado.lancamentos.filter((l) => c.lancamentoIds.includes(l.id)).forEach((l) => { l.contaId = contaId; });
      return json(route, { pagamentos: c.cobrancaIds.length, lancamentos: c.lancamentoIds.length });
    },
    'PUT /financeiro/lancamentos/{id}': (p, route) => {
      const c = p.corpo as LancamentoRequest;
      return mudar(route, lancamento(p), conteudoDoLancamento(estado, c), c.versao);
    },
    'DELETE /financeiro/lancamentos/{id}': (p, route) => tirar(route, estado.lancamentos, naPosicao(p, 3)),
    'POST /financeiro/lancamentos/{id}/comprovante': (p, route) => mudar(route, lancamento(p), { temComprovante: true }),
    'DELETE /financeiro/lancamentos/{id}/comprovante': (p, route) => mudar(route, lancamento(p), { temComprovante: false }),
    'GET /financeiro/lancamentos/{id}/comprovante': (_p, route) => json(route, { url: 'https://arquivos.exemplo.invalid/comprovante.pdf', expiraEm: '2026-10-19T12:05:00Z' }),
    'GET /financeiro/contas': (_p, route) => json(route, {
      contas: estado.contas, saldoSomadoCentavos: estado.contas.filter((c) => !c.arquivada).reduce((soma, c) => soma + c.saldoCentavos, 0),
      padroes: estado.padroes, semConta: estado.semConta, comprovanteDisponivel: estado.comprovanteDisponivel,
    } satisfies Contas),
    'POST /financeiro/contas': (p, route) => {
      const { pedidoId, ...c } = p.corpo as ContaRequest;
      const ja = estado.pedidosDeConta[pedidoId ?? ''];
      if (ja) {
        return ja.corpo === JSON.stringify(c) ? json(route, estado.contas.find((x) => x.id === ja.id), 201) : recusa(route, 409, 'Este pedido já foi usado em outra conta.', 'PEDIDO_JA_USADO');
      }
      const id = idFalso('cb');
      if (pedidoId) estado.pedidosDeConta[pedidoId] = { corpo: JSON.stringify(c), id };
      const nova: ContaFinanceira = { id, ...conteudoDaConta(c, id, null), saldoCentavos: c.saldoInicialCentavos, arquivada: false, temMovimentacao: false, versao: 0 };
      estado.contas.push(nova);
      return json(route, nova, 201);
    },
    'PUT /financeiro/contas/padroes': (p, route) => {
      const novo = p.corpo as PadraoDoRecebimento;
      estado.padroes = [...estado.padroes.filter((x) => x.origem !== novo.origem), ...(novo.contaId ? [novo] : [])];
      return route.fulfill({ status: 204 });
    },
    'PUT /financeiro/contas/{id}': (p, route) => { const c = p.corpo as ContaRequest; return mudar(route, conta(p), conteudoDaConta(c, naPosicao(p, 3), conta(p)?.bancoCodigo ?? null), c.versao); },
    'POST /financeiro/contas/{id}/dados': (p, route) => json(route, estado.dadosDasContas[naPosicao(p, 3)]),
    'DELETE /financeiro/contas/{id}': (p, route) => tirar(route, estado.contas, naPosicao(p, 3)),
    'POST /financeiro/contas/{id}/arquivar': (p, route) => mudar(route, conta(p), { arquivada: true }),
    'POST /financeiro/contas/{id}/desarquivar': (p, route) => mudar(route, conta(p), { arquivada: false }),
    'POST /financeiro/contas/{id}/definir-sem-conta': (_p, route) => {
      const feito = estado.semConta;
      estado.semConta = { pagamentos: 0, lancamentos: 0 };
      return json(route, feito);
    },
    'GET /financeiro/transferencias': (_p, route) => json(route, { itens: estado.transferencias, total: estado.transferencias.length, pagina: 0 }),
    'POST /financeiro/transferencias': (p, route) => {
      const nova: Transferencia = { id: idFalso('ce'), ...dadosDaTransferencia(p.corpo as TransferenciaRequest), versao: 0 };
      estado.transferencias.push(nova);
      return json(route, nova, 201);
    },
    'PUT /financeiro/transferencias/{id}': (p, route) => {
      const c = p.corpo as TransferenciaRequest;
      return mudar(route, estado.transferencias.find((t) => t.id === naPosicao(p, 3)), dadosDaTransferencia(c), c.versao);
    },
    'DELETE /financeiro/transferencias/{id}': (p, route) => tirar(route, estado.transferencias, naPosicao(p, 3)),
    'GET /financeiro/categorias': (_p, route) => json(route, estado.categorias),
    'GET /financeiro/categorias/uso': (_p, route) => json(route, usoFalso(estado)),
    'POST /financeiro/categorias': (p, route) => {
      const c = p.corpo as CategoriaRequest;
      if (repetida(c)) return recusa(route, 409, 'Já existe uma categoria com esse nome neste grupo.', 'CATEGORIA_REPETIDA');
      const nova: Categoria = { id: idFalso('ca'), nome: c.nome, grupo: c.grupo, codigo: null, arquivada: false, usada: false, versao: 0 };
      estado.categorias.push(nova);
      return json(route, nova, 201);
    },
    'PUT /financeiro/categorias/{id}': (p, route) => {
      const c = p.corpo as CategoriaRequest;
      if (repetida(c, categoria(p))) return recusa(route, 409, 'Já existe uma categoria com esse nome neste grupo.', 'CATEGORIA_REPETIDA');
      const id = categoria(p)?.id;
      // O nome é copiado no lançamento, como na API.
      if (c.versao === categoria(p)?.versao) estado.lancamentos.filter((l) => l.categoriaId === id).forEach((l) => { l.categoria = c.nome; });
      return mudar(route, categoria(p), { nome: c.nome, grupo: c.grupo }, c.versao);
    },
    'POST /financeiro/categorias/{id}/arquivar': (p, route) => mudar(route, categoria(p), { arquivada: true }),
    'POST /financeiro/categorias/{id}/desarquivar': (p, route) => mudar(route, categoria(p), { arquivada: false }),
  };
}

/** Rotas do financeiro para somar ao mapa de `simularApi`. */
export function rotasDoFinanceiro(estado: EstadoFinanceiro): RespostasApi {
  const marcar = (p: PedidoFalso, route: Route, de: CobrancaResponse['situacao'][], para: CobrancaResponse['situacao'], codigo: string) =>
    marcarSituacao(estado, p, route, de, para, codigo);
  return {
    'GET /financeiro/planos': (p, route) =>
      json(route, estado.planos.filter((x) => p.busca.get('arquivados') === 'true' || !x.arquivado)),
    'GET /financeiro/planos/alunos-ativos': { corpo: [] },
    'POST /financeiro/planos': (p, route) => {
      const c = p.corpo as PlanoDoCorpo;
      if (minimoForaDoMensal(c)) return minimoSoNoMensal(route);
      if (c.linkDePagamento && !linkAceito(c.linkDePagamento)) return linkRecusado(route);
      if (semNadaIncluido(c)) return nadaIncluido(route);
      const recusaKiwify = recusaDaKiwify(c, route, estado.planos);
      if (recusaKiwify) return recusaKiwify;
      const plano: PlanoResponse = {
        id: idFalso('b'), nome: c.nome, valorCentavos: c.valorCentavos, periodicidade: c.periodicidade,
        arquivado: false, criadoEm: '2026-10-19T12:00:00Z', versao: 0, tempoMinimoMeses: c.tempoMinimoMeses ?? null, regraDeSaida: c.regraDeSaida ?? null,
        linkDePagamento: c.linkDePagamento ?? null, incluiTreino: c.incluiTreino !== false, incluiDieta: c.incluiDieta !== false, ...kiwifyDoCorpo(c),
      };
      estado.planos.push(plano);
      return json(route, plano, 201);
    },
    // O `PUT` substitui inteiro, como a API: tempo mínimo e regra de saída só no plano mensal (422 no campo).
    'PUT /financeiro/planos/{id}': (p, route) => {
      const id = p.caminho.split('/')[3];
      const c = p.corpo as PlanoDoCorpo & { versao: number };
      const plano = estado.planos.find((x) => x.id === id);
      if (!plano) return json(route, erroApi(404, 'Plano comercial não encontrado.', 'NAO_ENCONTRADO').corpo, 404);
      if (plano.versao !== c.versao) return conflito(route);
      if (minimoForaDoMensal(c)) return minimoSoNoMensal(route);
      if (c.linkDePagamento && !linkAceito(c.linkDePagamento)) return linkRecusado(route);
      if (semNadaIncluido(c)) return nadaIncluido(route);
      const recusaKiwify = recusaDaKiwify(c, route, estado.planos.filter((x) => x.id !== id));
      if (recusaKiwify) return recusaKiwify;
      // Substitui inteiro, como a API: o link ausente ou nulo APAGA o que havia (os campos da Kiwify, ausentes, ficam: chave desligada).
      Object.assign(plano, {
        nome: c.nome, valorCentavos: c.valorCentavos, periodicidade: c.periodicidade, tempoMinimoMeses: c.tempoMinimoMeses ?? null,
        regraDeSaida: c.regraDeSaida ?? null, linkDePagamento: c.linkDePagamento ?? null, incluiTreino: c.incluiTreino !== false,
        incluiDieta: c.incluiDieta !== false, versao: plano.versao + 1, ...('kiwifyAssinatura' in c ? kiwifyDoCorpo(c) : {}),
      });
      return json(route, plano);
    },
    'PUT /contratacoes/{id}': (p, route) => {
      const id = p.caminho.split('/')[2];
      const c = p.corpo as { valorCentavos: number; motivoValor: string | null; diaVencimento: number; minimoAte: string | null; versao: number };
      const contratacao = estado.contratacoes.find((x) => x.id === id);
      if (!contratacao) return json(route, erroApi(404, 'Contratação não encontrada.', 'NAO_ENCONTRADO').corpo, 404);
      if (contratacao.versao !== c.versao) return conflito(route);
      Object.assign(contratacao, {
        valorCentavos: c.valorCentavos, motivoValor: c.motivoValor, diaVencimento: c.diaVencimento, minimoAte: c.minimoAte, versao: contratacao.versao + 1,
      });
      return json(route, contratacao);
    },
    'GET /contratacoes/{id}/previa-de-encerramento': (p, route) => {
      const id = p.caminho.split('/')[2];
      const contratacao = estado.contratacoes.find((x) => x.id === id);
      if (!contratacao) return json(route, erroApi(404, 'Contratação não encontrada.', 'NAO_ENCONTRADO').corpo, 404);
      if (contratacao.situacao === 'ENCERRADA') return json(route, erroApi(409, 'A contratação já foi encerrada.', 'CONTRATACAO_ENCERRADA').corpo, 409);
      return json(route, estado.previas[id] ?? (estado.contratos[id] ? previaDoContratoFechado(estado, contratacao) : previaSemMinimo(estado, contratacao)));
    },
    // Encerrar com a saída opcional: a conta é a da prévia (o valor de FALTAM e VIGENTE é conferido), cancela as a vencer do
    // FALTAM e cria a cobrança `tipo=SAIDA`. Sem `saida`, encerra como antes (as abertas ficam).
    'POST /contratacoes/{id}/encerrar': (p, route) => {
      const id = p.caminho.split('/')[2];
      const c = p.corpo as EncerrarContratacaoRequest;
      estado.encerramentos.push(c);
      const contratacao = estado.contratacoes.find((x) => x.id === id);
      if (!contratacao) return json(route, erroApi(404, 'Contratação não encontrada.', 'NAO_ENCONTRADO').corpo, 404);
      if (contratacao.versao !== c.versao) return conflito(route);
      const previa = estado.previas[id] ?? (estado.contratos[id] ? previaDoContratoFechado(estado, contratacao) : previaSemMinimo(estado, contratacao));
      const saida = c.saida;
      if (estado.contratos[id]) {
        // Contrato fechado: `saida` obrigatória, só NAO_COBRAR ou OUTRO, com os mesmos ids de `cobrancasACancelar` da prévia.
        if (saida && saida.opcao !== 'NAO_COBRAR' && saida.opcao !== 'OUTRO') {
          return respostaDeErro(route, { status: 422, codigo: 'SAIDA_INVALIDA', mensagem: 'Confira a saída.', fieldErrors: [{ field: 'saida.opcao', message: 'O contrato fechado não tem tempo mínimo.' }] });
        }
        const esperados = [...previa.cobrancasACancelar].sort().join(',');
        if (!saida || [...(saida.cobrancasACancelar ?? [])].sort().join(',') !== esperados) {
          return json(route, erroApi(409, 'A conta da saída mudou.', 'VALOR_DA_SAIDA_MUDOU').corpo, 409);
        }
      }
      const da = saida ? previa.opcoes.find((o) => o.opcao === saida.opcao) : undefined;
      const calculada = !!saida && (saida.opcao === 'FALTAM' || saida.opcao === 'VIGENTE');
      if (saida && (estado.previaQueMuda !== null || (calculada && da?.valorCentavos !== saida.valorCentavos))) {
        if (estado.previaQueMuda) estado.previas[id] = estado.previaQueMuda;
        estado.previaQueMuda = null;
        return json(route, erroApi(409, 'A conta da saída mudou.', 'VALOR_DA_SAIDA_MUDOU').corpo, 409);
      }
      Object.assign(contratacao, { situacao: 'ENCERRADA', encerradaEm: HOJE, versao: contratacao.versao + 1 });
      // Contrato fechado (D7): encerrar sempre cancela as abertas de hoje em diante; as vencidas e as pagas ficam.
      for (const item of estado.contratos[id] ? (previa.aCancelar ?? []) : []) {
        const cobranca = estado.cobrancas.find((x) => x.id === item.cobrancaId);
        if (cobranca) Object.assign(cobranca, { situacao: 'CANCELADA', motivo: 'Contrato encerrado', versao: cobranca.versao + 1 });
      }
      if (saida?.opcao === 'FALTAM') {
        for (const cobranca of estado.cobrancas) {
          if (saida.cobrancasACancelar?.includes(cobranca.id)) Object.assign(cobranca, { situacao: 'CANCELADA', motivo: 'Cobrança de saída', versao: cobranca.versao + 1 });
        }
      }
      if (saida && saida.opcao !== 'NAO_COBRAR' && saida.valorCentavos) {
        estado.cobrancas.push({
          ...COBRANCA_ATRASADA, id: idFalso('c'), contratacaoId: contratacao.id, alunoId: contratacao.alunoId, alunoNome: ALUNO.nome,
          planoNome: contratacao.planoNome, competencia: HOJE, vencimento: saida.vencimento ?? HOJE, valorCentavos: saida.valorCentavos,
          vencida: false, diasDeAtraso: null, criadoEm: '2026-10-19T12:00:00Z', tipo: 'SAIDA',
        });
      }
      return json(route, contratacao);
    },
    // Como a API (D13): o resumo traz o contrato fechado vigente do aluno; inativar com ele é 409 e o lote o pula (`recusados`).
    'GET /alunos/{id}/resumo-da-saida': (p, route) => {
      const vigente = contratoFechadoVigenteFalso(estado, p.caminho.split('/')[2]);
      return json(route, { ...estado.resumoDaSaida, contratoFechadoVigente: vigente ? { contratacaoId: vigente.id } : null });
    },
    'PATCH /alunos/{id}/situacao': (p, route) => {
      const alunoId = p.caminho.split('/')[2];
      const { ativo } = p.corpo as { ativo: boolean };
      if (!ativo && contratoFechadoVigenteFalso(estado, alunoId)) {
        return json(route, erroApi(409, MENSAGEM_CONTRATO_FECHADO_VIGENTE, 'CONTRATO_FECHADO_VIGENTE').corpo, 409);
      }
      const ficha: AlunoDetalhe = {
        id: alunoId, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null, ativo, temAcesso: ativo,
        conviteExpiraEm: null, versao: 2, diasAtualizacao: null, anonimizado: false, emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
      };
      return json(route, ficha);
    },
    'POST /alunos/lote/desativar': (p, route) => {
      const { alunoIds } = p.corpo as { alunoIds: string[] };
      const recusados = alunoIds.filter((id) => contratoFechadoVigenteFalso(estado, id))
        .map((alunoId) => ({ alunoId, codigo: 'CONTRATO_FECHADO_VIGENTE', mensagem: MENSAGEM_CONTRATO_FECHADO_VIGENTE }));
      const mudam = estado.alunos.filter((a) => a.ativo && alunoIds.includes(a.id) && !recusados.some((r) => r.alunoId === a.id));
      for (const a of mudam) a.ativo = false;
      const resposta: ResultadoLote = { selecionados: alunoIds.length, alterados: mudam.length, recusados };
      return json(route, resposta);
    },
    'GET /financeiro/cobrancas': (p, route) => {
      const { itens, contagens } = filtrarCobrancasFalsas(estado, p);
      return json(route, { itens, total: itens.length, pagina: 0, totais: totaisDoFalso(itens), contagens });
    },
    // Como a API: os filtros da lista menos o vencimento, só os meses com cobrança, em ordem.
    'GET /financeiro/cobrancas/meses': (p, route) => {
      const quantos = new Map<string, number>();
      for (const c of filtrarCobrancasFalsas(estado, p).itens) quantos.set(c.vencimento.slice(0, 7), (quantos.get(c.vencimento.slice(0, 7)) ?? 0) + 1);
      return json(route, [...quantos].sort().map(([mes, quantidade]) => ({ mes, quantidade })));
    },
    'GET /financeiro/exportacao/cobrancas': (p, route) => csvDasCobrancas(route, filtrarCobrancasFalsas(estado, p).itens),
    // Como a API: a situação (padrão ATIVO), busca no nome e páginas de `tamanho` (padrão 30, de 1 a 100).
    'GET /alunos': (p, route) => {
      const busca = (p.busca.get('busca') ?? '').toLowerCase();
      const pagina = Number(p.busca.get('pagina') ?? 0);
      const tamanho = Math.min(100, Math.max(1, Number(p.busca.get('tamanho') ?? 30)));
      const situacao = p.busca.get('situacao') ?? 'ATIVO';
      const daSituacao = (a: AlunoResumo) => situacao === 'TODOS' || (situacao === 'ATIVO') === a.ativo;
      const lista = estado.alunos.filter((a) => daSituacao(a) && (!busca || a.nome.toLowerCase().includes(busca)));
      return json(route, { itens: lista.slice(pagina * tamanho, pagina * tamanho + tamanho), total: lista.length });
    },
    // Avulsa, tudo ou nada: 422 por campo, 404 aluno que não existe, 409 inativo; a parcela k vence no primeiro + (k-1) meses.
    // Idempotente pelo `pedidoId` (D11): o pedido já gerado responde 200 com a mesma resposta e nada novo; só o sucesso o guarda.
    'POST /financeiro/cobrancas-avulsas': (p, route) => {
      const c = p.corpo as CobrancaAvulsaRequest;
      estado.avulsasRecebidas.push(c);
      const jaGerado = estado.avulsasGeradas[c.pedidoId];
      if (jaGerado) return json(route, jaGerado, 200);
      const erros: { field: string; message: string }[] = [];
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c.pedidoId ?? '')) erros.push({ field: 'pedidoId', message: 'Pedido inválido.' });
      if (!Array.isArray(c.alunoIds) || c.alunoIds.length < 1 || c.alunoIds.length > 100) erros.push({ field: 'alunoIds', message: 'Escolha de 1 a 100 alunos.' });
      else if (new Set(c.alunoIds).size !== c.alunoIds.length) erros.push({ field: 'alunoIds', message: 'Há aluno repetido.' });
      const descricao = (c.descricao ?? '').trim();
      if (!descricao || descricao.length > 120) erros.push({ field: 'descricao', message: 'A descrição vai de 1 a 120 caracteres.' });
      if (!Number.isInteger(c.valorCentavos) || c.valorCentavos < 1 || c.valorCentavos > 1_000_000_000) erros.push({ field: 'valorCentavos', message: 'Valor fora da faixa.' });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(c.primeiroVencimento ?? '')) erros.push({ field: 'primeiroVencimento', message: 'Data inválida.' });
      if (!Number.isInteger(c.parcelas) || c.parcelas < 1 || c.parcelas > 12) erros.push({ field: 'parcelas', message: 'As parcelas vão de 1 a 12.' });
      if (erros.length) return avulsaInvalida(route, erros);
      const alunos = c.alunoIds.map((id) => estado.alunos.find((a) => a.id === id));
      if (alunos.some((a) => !a)) return json(route, erroApi(404, 'Aluno não encontrado.', 'NAO_ENCONTRADO').corpo, 404);
      if (alunos.some((a) => !a?.ativo)) return json(route, erroApi(409, 'O aluno está inativo.', 'ALUNO_INATIVO').corpo, 409);
      for (const aluno of alunos) {
        if (!aluno) continue;
        for (let k = 1; k <= c.parcelas; k += 1) {
          const vencimento = somarMesesNoFalso(c.primeiroVencimento, k - 1);
          const vencida = vencimento < HOJE;
          estado.cobrancas.push({
            ...COBRANCA_ATRASADA, id: idFalso('c'), contratacaoId: null, alunoId: aluno.id, alunoNome: aluno.nome, planoNome: null,
            competencia: null, vencimento, valorCentavos: c.valorCentavos, vencida, diasDeAtraso: vencida ? diasEntre(vencimento, HOJE) : null,
            criadoEm: '2026-10-19T12:00:00Z', tipo: 'AVULSA', descricao: c.parcelas > 1 ? `${descricao} (Parcela ${k}/${c.parcelas})` : descricao,
          });
        }
      }
      const resposta = { alunos: alunos.length, cobrancas: alunos.length * c.parcelas };
      estado.avulsasGeradas[c.pedidoId] = resposta;
      return json(route, resposta, 201);
    },
    // Lotes de cancelar e de link: cada item em separado, na ordem do pedido; `recusasDoLote` força a recusa de um item.
    'POST /cobrancas/cancelar-em-lote': (p, route) => {
      const c = p.corpo as { itens: { cobrancaId: string; versao: number }[]; motivo?: string | null };
      if (!c.itens?.length || c.itens.length > 100 || new Set(c.itens.map((i) => i.cobrancaId)).size !== c.itens.length) {
        return json(route, erroApi(400, 'Lote inválido.', 'LOTE_INVALIDO').corpo, 400);
      }
      const resultados = c.itens.map(({ cobrancaId, versao }) => {
        const cobranca = estado.cobrancas.find((x) => x.id === cobrancaId);
        const recusa = estado.recusasDoLote[cobrancaId];
        if (recusa) return { cobrancaId, ok: false, codigo: recusa };
        if (!cobranca) return { cobrancaId, ok: false, codigo: 'COBRANCA_NAO_ENCONTRADA' };
        if (cobranca.situacao !== 'ABERTA') return { cobrancaId, ok: false, codigo: 'COBRANCA_NAO_ABERTA' };
        if (cobranca.versao !== versao) return { cobrancaId, ok: false, codigo: 'CONFLITO_EDICAO' };
        Object.assign(cobranca, { situacao: 'CANCELADA', motivo: c.motivo ?? null, vencida: false, diasDeAtraso: null, versao: cobranca.versao + 1 });
        return { cobrancaId, ok: true, codigo: null };
      });
      return json(route, { resultados });
    },
    'POST /cobrancas/link-em-lote': (p, route) => {
      const ids = (p.corpo as { cobrancaIds?: unknown }).cobrancaIds;
      if (!idsDoLoteValidos(ids)) return json(route, erroApi(400, 'Lote inválido.', 'LOTE_INVALIDO').corpo, 400);
      const resultados = ids.map((cobrancaId) => {
        const cobranca = estado.cobrancas.find((x) => x.id === cobrancaId);
        const recusa = estado.recusasDoLote[cobrancaId];
        if (recusa) return { cobrancaId, ok: false, codigo: recusa, url: null };
        if (!cobranca) return { cobrancaId, ok: false, codigo: 'COBRANCA_NAO_ENCONTRADA', url: null };
        if (cobranca.situacao !== 'ABERTA') return { cobrancaId, ok: false, codigo: 'COBRANCA_NAO_ABERTA', url: null };
        if (cobranca.tipo === 'SAIDA') return { cobrancaId, ok: false, codigo: 'COBRANCA_SEM_LINK', url: null };
        if (cobranca.cobrancaAutomatica === 'KIWIFY') return { cobrancaId, ok: false, codigo: 'COBRANCA_AUTOMATICA', url: null };
        if (!estado.recebimento.configurado) return { cobrancaId, ok: false, codigo: 'RECEBIMENTO_ONLINE_NAO_CONFIGURADO', url: null };
        return { cobrancaId, ok: true, codigo: null, url: `${LINK_DE_PAGAMENTO}-${cobrancaId.slice(-4)}` };
      });
      return json(route, { resultados });
    },
    // O CSV das selecionadas, com as colunas da exportação por período (só dados fictícios).
    'POST /financeiro/exportacao/selecionadas': (p, route) => {
      const ids = (p.corpo as { cobrancaIds?: unknown }).cobrancaIds;
      if (!idsDoLoteValidos(ids)) return json(route, erroApi(400, 'Lote inválido.', 'LOTE_INVALIDO').corpo, 400);
      return csvDasCobrancas(route, estado.cobrancas.filter((c) => ids.includes(c.id)));
    },
    'GET /financeiro/inadimplentes/por-aluno': (_p, route) => json(route, {
      itens: estado.inadimplentes,
      total: estado.inadimplentes.length,
      cobrancas: estado.inadimplentes.length,
      valorTotalCentavos: estado.inadimplentes.length ? estado.inadimplentes.reduce((s, i) => s + i.totalCentavos, 0) : 0,
      pagina: 0,
    }),
    'GET /financeiro/painel': (p, route) => json(route, { ...estado.painel, somenteMeus: p.busca.get('meus') === 'true' }),
    'GET /financeiro/visao-geral': (p, route) => {
      const dados = p.busca.get('meus') === 'true' ? estado.renovacoesMeus ?? estado.renovacoes : estado.renovacoes;
      return dados ? json(route, dados) : json(route, erroApi(404, 'Não encontrado.', 'NAO_ENCONTRADO').corpo, 404);
    },
    ...rotasDeMovimentacoes(estado),
    'POST /financeiro/lancamentos': (p, route) => {
      const c = p.corpo as LancamentoRequest;
      const repetido = c.pedidoId ? estado.pedidosDeLancamento[c.pedidoId] : undefined;
      if (repetido) return json(route, repetido, 201);
      const novo: LancamentoResponse = {
        id: idFalso('d'), criadoEm: '2026-10-19T12:00:00Z', versao: 0, ...LANCAMENTO_SIMPLES, ...conteudoDoLancamento(estado, c),
        repeticao: c.repeticao ?? null, parcela: c.repeticao === 'PARCELADO' ? 1 : null, parcelas: c.parcelas ?? null,
      };
      if (c.pedidoId) estado.pedidosDeLancamento[c.pedidoId] = novo;
      estado.lancamentos.push(novo);
      // O resultado do mês acompanha o lançamento, como o painel de verdade.
      const r = estado.painel.resultadoDoMes;
      const saidas = (r.saidasAvulsasCentavos ?? 0) + (c.tipo === 'SAIDA' ? c.valorCentavos : 0);
      const entradas = (r.entradasAvulsasCentavos ?? 0) + (c.tipo === 'ENTRADA' ? c.valorCentavos : 0);
      estado.painel = {
        ...estado.painel,
        resultadoDoMes: {
          ...r, saidasAvulsasCentavos: saidas, entradasAvulsasCentavos: entradas, resultadoCentavos: (r.recebidoCentavos ?? 0) + entradas - saidas,
        },
      };
      return json(route, novo, 201);
    },
    'GET /alunos/{id}/contratacoes': (_p, route) => json(route, estado.contratacoes.map((c) => ({ ...c, contrato: resumoDoContratoFalso(estado, c) }))),
    'POST /contratacoes/previa-do-contrato': async (p, route) => {
      const c = p.corpo as PreviaDoContratoRequest;
      estado.previasDoContrato.push(c);
      if (estado.atrasoDaPreviaDoContratoMs > 0) await new Promise((r) => setTimeout(r, estado.atrasoDaPreviaDoContratoMs));
      const r = previaDoContratoFalsa(c);
      return 'status' in r ? respostaDeErro(route, r) : json(route, r);
    },
    // D4: só SALDO_ABERTO ATIVA (409); acima do limite 422 `SALDO_INVALIDO` no campo; o mesmo `pedidoId` = 200 com a mesma
    // resposta (`{cobrancaId, contratacao}`), ou 409 `PEDIDO_JA_USADO` se valor, vencimento, jaPaga ou forma mudaram.
    'POST /contratacoes/{id}/pagamentos-do-saldo': (p, route) => {
      const id = p.caminho.split('/')[2];
      const c = p.corpo as PagamentoDoSaldoRequest;
      estado.pagamentosDoSaldo.push(c);
      const feito = estado.pagamentosDoSaldoFeitos[c.pedidoId];
      const assinatura = JSON.stringify([c.valorCentavos, c.vencimento, c.jaPaga, c.forma ?? null]);
      const jaUsado = estado.pedidoDoSaldoJaUsado;
      estado.pedidoDoSaldoJaUsado = false;
      if (jaUsado || (feito && feito.assinatura !== assinatura)) {
        return json(route, erroApi(409, 'Este pedido já foi usado em outra cobrança.', 'PEDIDO_JA_USADO').corpo, 409);
      }
      if (feito) return json(route, feito.resposta, 200);
      const contratacao = estado.contratacoes.find((x) => x.id === id);
      if (!contratacao) return json(route, erroApi(404, 'Contratação não encontrada.', 'NAO_ENCONTRADO').corpo, 404);
      if (contratacao.situacao === 'ENCERRADA') return json(route, erroApi(409, 'A contratação já foi encerrada.', 'CONTRATACAO_ENCERRADA').corpo, 409);
      if (estado.contratos[id]?.modo !== 'SALDO_ABERTO' || contratacao.situacao !== 'ATIVA') {
        return json(route, erroApi(409, 'Esta contratação não recebe pagamento do saldo.', 'CONTRATO_NAO_ACEITA_SALDO').corpo, 409);
      }
      const resumo = resumoDoContratoFalso(estado, contratacao);
      if (!resumo || !Number.isInteger(c.valorCentavos) || c.valorCentavos < 1 || c.valorCentavos > resumo.limiteDeLancamentoCentavos) {
        return respostaDeErro(route, { status: 422, codigo: 'SALDO_INVALIDO', mensagem: 'Confira o valor.', fieldErrors: [{ field: 'valorCentavos', message: 'O valor passa do que falta pagar no contrato.' }] });
      }
      const vencida = !c.jaPaga && c.vencimento < HOJE;
      const cobranca: CobrancaResponse = {
        ...COBRANCA_ATRASADA, id: idFalso('c'), contratacaoId: id, alunoId: contratacao.alunoId, alunoNome: ALUNO.nome, planoNome: contratacao.planoNome,
        competencia: null, vencimento: c.vencimento, valorCentavos: c.valorCentavos, situacao: c.jaPaga ? 'PAGA' : 'ABERTA', vencida,
        diasDeAtraso: vencida ? diasEntre(c.vencimento, HOJE) : null, forma: c.jaPaga ? (c.forma ?? null) : null, provedor: c.jaPaga ? 'MANUAL' : null,
        pagoEm: c.jaPaga ? HOJE : null, criadoEm: '2026-10-19T12:00:00Z', tipo: 'AVULSA', descricao: 'Pagamento do saldo',
      };
      estado.cobrancas.push(cobranca);
      const resposta: PagamentoDoSaldoResponse = { cobrancaId: cobranca.id, contratacao: { ...contratacao, contrato: resumoDoContratoFalso(estado, contratacao) } };
      estado.pagamentosDoSaldoFeitos[c.pedidoId] = { assinatura, resposta };
      return json(route, resposta, 201);
    },
    // Só leitura, como a API: o falso não conta mensalidade nenhuma, devolve a prévia que o teste montou.
    'POST /contratacoes/previa-de-geracao': async (p, route) => {
      estado.previasRecebidas.push(p.corpo);
      if (estado.atrasoDaPreviaMs > 0) await new Promise((r) => setTimeout(r, estado.atrasoDaPreviaMs));
      if (estado.falhasDaPrevia > 0) {
        estado.falhasDaPrevia -= 1;
        return json(route, erroApi(500, 'Erro inesperado.', 'ERRO_INTERNO').corpo, 500);
      }
      return json(route, estado.previaDeGeracao);
    },
    'POST /alunos/{id}/contratacoes': (p, route) => {
      const c = p.corpo as { planoComercialId: string; valorCentavos?: number | null; motivoValor?: string | null; inicio: string; diaVencimento: number; gerarMesesAnteriores?: boolean };
      const plano = estado.planos.find((x) => x.id === c.planoComercialId);
      if (!plano) return json(route, erroApi(404, 'Plano comercial não encontrado.', 'NAO_ENCONTRADO').corpo, 404);
      if (estado.contratacoes.some((x) => x.situacao !== 'ENCERRADA')) {
        return json(route, erroApi(409, 'O aluno já tem um plano vigente.', 'CONTRATACAO_VIGENTE').corpo, 409);
      }
      const fechado = p.corpo as Partial<ContratarContratoRequest>;
      if (fechado.modoCobranca) return contratarContratoFalso(estado, p.corpo as ContratarContratoRequest, plano, route);
      const valorCentavos = c.valorCentavos ?? plano.valorCentavos;
      const contratacao: ContratacaoResponse = {
        id: idFalso('e'), alunoId: ALUNO_FINANCEIRO_ID, planoComercialId: plano.id, planoNome: plano.nome, periodicidade: plano.periodicidade,
        valorCentavos, motivoValor: c.motivoValor ?? null, inicio: c.inicio, diaVencimento: Number(c.inicio.slice(8)), situacao: 'ATIVA', encerradaEm: null,
        criadoEm: '2026-10-19T12:00:00Z', versao: 0, minimoAte: null,
      };
      estado.contratacoes.push(contratacao);
      // D10: sem gerar os meses anteriores, a primeira cobrança é a do mês corrente (o início fica gravado como veio).
      const competencia = !c.gerarMesesAnteriores && c.inicio.slice(0, 7) < HOJE.slice(0, 7) ? `${HOJE.slice(0, 7)}-01` : c.inicio;
      const [ano, mes] = competencia.split('-').map(Number);
      const dia = Math.min(c.diaVencimento, ultimoDia(ano, mes));
      const vencimento = `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
      const vencida = vencimento < HOJE;
      estado.cobrancas.push({
        id: idFalso('c'), contratacaoId: contratacao.id, alunoId: ALUNO_FINANCEIRO_ID, alunoNome: ALUNO.nome, planoNome: plano.nome,
        competencia, vencimento, valorCentavos, situacao: 'ABERTA', vencida, diasDeAtraso: vencida ? 1 : null, forma: null, provedor: null,
        pagoEm: null, baixaPor: null, baixaPorNome: null, observacao: null, motivo: null, versao: 0, tipo: 'MENSALIDADE', descricao: null,
      });
      return json(route, contratacao, 201);
    },
    'GET /alunos/{id}/cobrancas': (_p, route) => json(route, estado.cobrancas),
    'POST /cobrancas/{id}/baixa-manual': (p, route) => {
      const id = p.caminho.split('/')[2];
      const c = p.corpo as { data: string; forma: CobrancaResponse['forma']; observacao?: string | null; versao: number };
      const cobranca = estado.cobrancas.find((x) => x.id === id);
      if (!cobranca) return json(route, erroApi(404, 'Cobrança não encontrada.', 'NAO_ENCONTRADO').corpo, 404);
      if (cobranca.versao !== c.versao) return conflito(route);
      estado.inadimplentes = estado.inadimplentes.filter((i) => i.cobrancaMaisAntigaId !== id);
      Object.assign(cobranca, {
        situacao: 'PAGA', forma: c.forma, provedor: 'MANUAL', pagoEm: c.data, baixaPorNome: TREINADOR.nome, observacao: c.observacao ?? null,
        vencida: false, diasDeAtraso: null, versao: cobranca.versao + 1,
      });
      return json(route, cobranca);
    },
    'POST /cobrancas/baixa-em-lote': (p, route) => {
      // Como a API: cada item em separado, na ordem do pedido; já paga é ok; recusa só pelo código, sem mensagem.
      const c = p.corpo as { itens: { cobrancaId: string; versao: number }[]; data: string; forma: CobrancaResponse['forma']; observacao?: string | null };
      estado.lotesRecebidos.push(c);
      if (!c.itens.length || c.itens.length > 100 || new Set(c.itens.map((i) => i.cobrancaId)).size !== c.itens.length) {
        return json(route, erroApi(400, 'Lote inválido.', 'LOTE_INVALIDO').corpo, 400);
      }
      const resultados = c.itens.map(({ cobrancaId, versao }) => {
        const cobranca = estado.cobrancas.find((x) => x.id === cobrancaId);
        const recusa = estado.recusasDoLote[cobrancaId];
        if (recusa) return { cobrancaId, ok: false, codigo: recusa };
        if (!cobranca) return { cobrancaId, ok: false, codigo: 'COBRANCA_NAO_ENCONTRADA' };
        if (cobranca.situacao === 'PAGA') return { cobrancaId, ok: true, codigo: null };
        if (cobranca.situacao !== 'ABERTA') return { cobrancaId, ok: false, codigo: 'COBRANCA_NAO_ABERTA' };
        if (cobranca.versao !== versao) return { cobrancaId, ok: false, codigo: 'CONFLITO_EDICAO' };
        estado.inadimplentes = estado.inadimplentes.filter((i) => i.cobrancaMaisAntigaId !== cobrancaId);
        Object.assign(cobranca, {
          situacao: 'PAGA', forma: c.forma, provedor: 'MANUAL', pagoEm: c.data, baixaPorNome: TREINADOR.nome, observacao: c.observacao ?? null,
          vencida: false, diasDeAtraso: null, versao: cobranca.versao + 1,
        });
        return { cobrancaId, ok: true, codigo: null };
      });
      return json(route, { resultados });
    },
    'POST /cobrancas/renegociar/previa': (p, route) => {
      const c = p.corpo as PreviaDaRenegociacaoRequest;
      estado.previasDaRenegociacao.push(c);
      const forcada = recusaForcada(estado, 'previa', route);
      if (forcada) return forcada;
      const r = contaDaRenegociacao(estado, c);
      return 'erro' in r ? respostaDeErro(route, r.erro) : json(route, r.previa);
    },
    // Tudo ou nada; o mesmo `pedidoId` de novo devolve 200 com a mesma resposta, sem mexer em nada (como a D11).
    'POST /cobrancas/renegociar': (p, route) => {
      const c = p.corpo as RenegociarRequest;
      estado.renegociacoesRecebidas.push(c);
      const feita = estado.renegociacoesFeitas[c.pedidoId];
      if (feita) return json(route, feita, 200);
      const forcada = recusaForcada(estado, 'confirmar', route);
      if (forcada) return forcada;
      const r = contaDaRenegociacao(estado, c, c.motivo ?? '');
      if ('erro' in r) return respostaDeErro(route, r.erro);
      const acordoId = idFalso('f');
      for (const o of r.originais) Object.assign(o, { situacao: 'RENEGOCIADA', acordoId, motivo: c.motivo.trim(), vencida: false, diasDeAtraso: null, versao: o.versao + 1 });
      estado.inadimplentes = estado.inadimplentes.filter((i) => !r.originais.some((o) => o.id === i.cobrancaMaisAntigaId));
      const modelo = r.originais[0];
      for (const parcela of r.previa.parcelas) {
        const vencida = parcela.vencimento < HOJE;
        estado.cobrancas.push({
          ...modelo, id: idFalso('c'), contratacaoId: null, planoNome: null, competencia: null, vencimento: parcela.vencimento,
          valorCentavos: parcela.valorCentavos, situacao: 'ABERTA', vencida, diasDeAtraso: vencida ? diasEntre(parcela.vencimento, HOJE) : null,
          forma: null, provedor: null, pagoEm: null, baixaPor: null, baixaPorNome: null, observacao: null, motivo: null, versao: 0,
          criadoEm: '2026-10-19T12:00:00Z', tipo: 'RENEGOCIACAO', descricao: parcela.descricao, acordoId,
        });
      }
      const resposta: RenegociacaoResponse = { acordoId, renegociadas: r.originais.length, parcelas: r.previa.parcelas.length, totalCentavos: r.previa.totalCentavos };
      estado.renegociacoesFeitas[c.pedidoId] = resposta;
      return json(route, resposta, 201);
    },
    // Desfazer: só sem parcela paga, contestada ou estornada; as originais voltam a abertas e as parcelas abertas são canceladas.
    'POST /cobrancas/acordos/{id}/desfazer': (p, route) => {
      const acordoId = p.caminho.split('/')[3];
      estado.acordosDesfeitos.push(acordoId);
      const forcada = recusaForcada(estado, 'desfazer', route);
      if (forcada) return forcada;
      const doAcordo = estado.cobrancas.filter((x) => x.acordoId === acordoId);
      if (!doAcordo.length) return json(route, erroApi(404, 'Acordo não encontrado.', 'NAO_ENCONTRADO').corpo, 404);
      const parcelas = doAcordo.filter((x) => x.tipo === 'RENEGOCIACAO');
      if (parcelas.some((x) => x.situacao === 'PAGA' || x.situacao === 'CONTESTADA' || x.situacao === 'ESTORNADA')) {
        return json(route, erroApi(409, 'Alguma parcela do acordo já foi paga, contestada ou estornada.', 'ACORDO_NAO_DESFAZIVEL').corpo, 409);
      }
      const { motivo } = p.corpo as { motivo: string };
      const originais = doAcordo.filter((x) => x.situacao === 'RENEGOCIADA');
      for (const o of originais) {
        const vencida = o.vencimento < HOJE;
        Object.assign(o, { situacao: 'ABERTA', acordoId: null, motivo: null, vencida, diasDeAtraso: vencida ? diasEntre(o.vencimento, HOJE) : null, versao: o.versao + 1 });
      }
      for (const x of parcelas) Object.assign(x, { situacao: 'CANCELADA', motivo, vencida: false, diasDeAtraso: null, versao: x.versao + 1 });
      return json(route, { acordoId, reabertas: originais.length, canceladas: parcelas.length });
    },
    'POST /cobrancas/{id}/contestar': (p, route) => marcar(p, route, ['PAGA'], 'CONTESTADA', 'COBRANCA_NAO_PAGA'),
    'POST /cobrancas/{id}/estornar': (p, route) => marcar(p, route, ['PAGA', 'CONTESTADA'], 'ESTORNADA', 'COBRANCA_NAO_PAGA'),
    'POST /cobrancas/{id}/manter-paga': (p, route) => marcar(p, route, ['CONTESTADA'], 'PAGA', 'COBRANCA_NAO_CONTESTADA'),
    'GET /aluno/financeiro': (_p, route) => {
      const vigente = estado.contratacoes.find((x) => x.situacao !== 'ENCERRADA') ?? null;
      const plano = estado.planos.find((x) => x.id === vigente?.planoComercialId);
      const linkDoPlano = plano?.linkDePagamento ?? null;
      // O link cobra o preço do plano: com parcial, desconto ou valor combinado a API não o oferece.
      const aceitaLink = (c: CobrancaResponse) => !!linkDoPlano && c.situacao === 'ABERTA' && c.tipo === 'MENSALIDADE' && !c.cobrancaAutomatica && c.valorCentavos === plano?.valorCentavos;
      const doAluno = (c: CobrancaResponse): CobrancaDoAluno => ({
        aceitaLinkProprio: aceitaLink(c),
        id: c.id, competencia: c.competencia, vencimento: c.vencimento, valorCentavos: c.valorCentavos, situacao: c.situacao, vencida: c.vencida,
        forma: c.forma, pagoEm: c.pagoEm, tipo: c.tipo, descricao: c.descricao,
        // Contrato fechado: a API marca a cobrança dele (sem selo de tipo para o aluno).
        doContrato: ehDoContratoFalso(estado, c),
        // Kiwify (D18): a marca vem da cobrança, como a API calcula na leitura.
        ...(c.cobrancaAutomatica ? { cobrancaAutomatica: c.cobrancaAutomatica } : {}),
      });
      const corpo: FinanceiroDoAluno = {
        plano: vigente
          ? {
              contratacaoId: vigente.id, planoNome: vigente.planoNome, valorCentavos: vigente.valorCentavos, periodicidade: vigente.periodicidade,
              situacao: vigente.situacao, proximoVencimento: estado.cobrancas.find((c) => c.situacao === 'ABERTA')?.vencimento ?? null,
              linkDePagamento: linkDoPlano, contratoFechado: !!estado.contratos[vigente.id],
            }
          : null,
        abertas: estado.cobrancas.filter((c) => c.situacao === 'ABERTA').map(doAluno),
        historico: estado.cobrancas.filter((c) => c.situacao !== 'ABERTA').map(doAluno),
        pagamentoOnline: estado.pagamentoOnline,
        formasDePagamento: formasDoAluno(estado, estado.cobrancas.some(aceitaLink)),
      };
      return json(route, corpo);
    },
    // O Pix da cobrança do aluno: 404 se não existe (ou é de outro aluno); 409 `PIX_INDISPONIVEL` se não está aberta ou o Pix não vale.
    'POST /aluno/financeiro/cobrancas/{id}/pix': (p, route) => {
      const id = p.caminho.split('/')[4];
      estado.pixPedidos.push(id);
      const cobranca = estado.cobrancas.find((x) => x.id === id);
      if (!cobranca) return json(route, erroApi(404, 'Cobrança não encontrada.', 'NAO_ENCONTRADO').corpo, 404);
      if (cobranca.situacao !== 'ABERTA' || !estado.formas.pix || !estado.formas.pixConfig) {
        return json(route, erroApi(409, 'O Pix não está disponível para esta cobrança.', 'PIX_INDISPONIVEL').corpo, 409);
      }
      return json(route, { codigo: CODIGO_PIX_FALSO });
    },
    'GET /financeiro/formas-de-recebimento': (_p, route) => json(route, estado.formas),
    // Mesmas regras do servidor: `versao` igual à gravada (nula na primeira vez), Manual sempre ligado, Pix ligado exige
    // `pixConfig` completo; a chave omitida mantém a gravada (só com o mesmo tipo); `pix: false` mantém o Pix gravado.
    'PUT /financeiro/formas-de-recebimento': (p, route) => {
      const c = p.corpo as FormasDeRecebimentoRequest;
      estado.formasRecebidas.push(c);
      if ((c.versao ?? null) !== estado.formas.versao) return conflito(route);
      const invalidas = (fieldErrors: { field: string; message: string }[]) =>
        json(route, { status: 422, message: 'Confira as formas de recebimento.', codigo: 'FORMAS_INVALIDAS', fieldErrors }, 422);
      if (estado.recusaDasFormas) {
        const campos = estado.recusaDasFormas;
        estado.recusaDasFormas = null;
        return invalidas(campos);
      }
      const erros: { field: string; message: string }[] = [];
      if (c.manual !== true) erros.push({ field: 'manual', message: 'O Manual fica sempre ligado.' });
      const px = c.pixConfig;
      const gravado = estado.formas.pixConfig;
      if (c.pix && !px) erros.push({ field: 'pixConfig', message: 'Informe os dados do Pix.' });
      if (px) {
        if (!TIPOS_DE_CHAVE.includes(px.tipoChave)) erros.push({ field: 'pixConfig.tipoChave', message: 'Escolha o tipo da chave.' });
        else if (px.chave !== undefined && !chaveValida(px.tipoChave, px.chave)) erros.push({ field: 'pixConfig.chave', message: 'A chave não vale para o tipo escolhido.' });
        else if (px.chave === undefined && (!estado.chavePixGuardada || gravado?.tipoChave !== px.tipoChave)) erros.push({ field: 'pixConfig.chave', message: 'Informe a chave Pix.' });
        const nome = (px.nomeRecebedor ?? '').trim();
        const cidade = (px.cidade ?? '').trim();
        if (!nome || nome.length > 25) erros.push({ field: 'pixConfig.nomeRecebedor', message: 'O nome do recebedor vai de 1 a 25 caracteres.' });
        if (!cidade || cidade.length > 15) erros.push({ field: 'pixConfig.cidade', message: 'A cidade vai de 1 a 15 caracteres.' });
      }
      if (erros.length) return invalidas(erros);
      if (px?.chave !== undefined) estado.chavePixGuardada = px.chave;
      const pixConfig = px && estado.chavePixGuardada
        ? { tipoChave: px.tipoChave, chaveConfigurada: true, chaveMascarada: mascararChave(px.tipoChave, estado.chavePixGuardada), nomeRecebedor: px.nomeRecebedor.trim(), cidade: px.cidade.trim() }
        : gravado;
      estado.formas = {
        infinitePay: c.infinitePay, linkProprio: c.linkProprio, pix: c.pix, manual: true, pixConfig,
        versao: estado.formas.versao === null ? 0 : estado.formas.versao + 1,
      };
      return json(route, estado.formas);
    },
    // D12: zera chave, nome e cidade e desliga o Pix; a resposta é o corpo do `GET`. Versão diferente da gravada = 409.
    'POST /financeiro/formas-de-recebimento/pix/apagar': (p, route) => {
      const { versao } = p.corpo as { versao: number };
      estado.apagarPixRecebidos.push(versao);
      if (versao !== estado.formas.versao) return conflito(route);
      estado.chavePixGuardada = null;
      estado.formas = { ...estado.formas, pix: false, pixConfig: null, versao: (estado.formas.versao ?? 0) + 1 };
      return json(route, estado.formas);
    },
    'GET /financeiro/recebimento-online': (_p, route) => json(route, estado.recebimento),

    // Mesmas regras do servidor: sem credencial a `versao` tem de vir nula; com ela, tem de ser a atual.
    'PUT /financeiro/recebimento-online': (p, route) => {
      const c = p.corpo as {
        infiniteTag: string; apiKey?: string; removerApiKey?: boolean; jurosDoParcelamento?: JurosDoParcelamento; versao?: number | null;
      };
      const atual = estado.recebimento;
      if (atual.configurado ? c.versao !== atual.versao : c.versao !== null && c.versao !== undefined) return conflito(route);
      const tag = c.infiniteTag.trim().replace(/^[$]/, '').trim().toLowerCase();
      if (!/^[a-z0-9_.-]{3,40}$/.test(tag)) {
        return json(route, {
          status: 422, message: 'Confira os dados do recebimento online.', codigo: 'RECEBIMENTO_ONLINE_INVALIDO',
          fieldErrors: [{ field: 'infiniteTag', message: 'Use a InfiniteTag sem o cifrão: de 3 a 40 letras, números, ponto, hífen ou sublinhado.' }],
        }, 422);
      }
      // Mesmas regras do servidor: omitido na criação = ALUNO, omitido na alteração = não muda; TREINADOR exige a chave (a que
      // fica depois deste PUT), senão 422 no campo `jurosDoParcelamento`.
      const temChave = c.apiKey ? true : c.removerApiKey ? false : atual.apiKeyConfigurada;
      const juros: JurosDoParcelamento = c.jurosDoParcelamento ?? (atual.configurado ? (atual.jurosDoParcelamento ?? 'ALUNO') : 'ALUNO');
      if (juros === 'TREINADOR' && !temChave) {
        return json(route, {
          status: 422, message: 'Confira os dados do recebimento online.', codigo: 'RECEBIMENTO_ONLINE_INVALIDO',
          fieldErrors: [{ field: 'jurosDoParcelamento', message: 'Para absorver os juros, configure a API Key.' }],
        }, 422);
      }
      if (c.apiKey) estado.chaveGuardada = c.apiKey.trim();
      else if (c.removerApiKey) estado.chaveGuardada = null;
      estado.recebimento = {
        habilitado: true, configurado: true, infiniteTag: tag, apiKeyConfigurada: temChave, jurosDoParcelamento: juros,
        versao: atual.configurado ? (atual.versao ?? 0) + 1 : 0, linksDeInteressadosAbertos: 0,
      };
      return json(route, estado.recebimento);
    },
    'DELETE /financeiro/recebimento-online': (p, route) => {
      const versao = p.busca.get('versao');
      if (estado.recebimento.configurado && versao !== null && Number(versao) !== estado.recebimento.versao) return conflito(route);
      estado.recebimento = { ...RECEBIMENTO_NAO_CONFIGURADO };
      estado.chaveGuardada = null;
      return route.fulfill({ status: 204 });
    },
    'POST /cobrancas/{id}/link': (p, route) => {
      const id = p.caminho.split('/')[2];
      const cobranca = estado.cobrancas.find((x) => x.id === id);
      // Mesma ordem do servidor: cobrança (404), aberta (409) e só então a credencial (409).
      if (!cobranca) return json(route, erroApi(404, 'Cobrança não encontrada.', 'NAO_ENCONTRADO').corpo, 404);
      if (cobranca.situacao !== 'ABERTA') return json(route, erroApi(409, 'A cobrança não está em aberto.', 'COBRANCA_NAO_ABERTA').corpo, 409);
      if (!estado.recebimento.configurado) {
        return json(route, erroApi(409, 'Configure o recebimento online antes de gerar o link.', 'RECEBIMENTO_ONLINE_NAO_CONFIGURADO').corpo, 409);
      }
      return json(route, { url: LINK_DE_PAGAMENTO });
    },
    'POST /aluno/financeiro/cobrancas/{id}/link': (p, route) => {
      const id = p.caminho.split('/')[4];
      const cobranca = estado.cobrancas.find((x) => x.id === id);
      if (!cobranca) return json(route, erroApi(404, 'Cobrança não encontrada.', 'NAO_ENCONTRADO').corpo, 404);
      if (cobranca.situacao !== 'ABERTA') return json(route, erroApi(409, 'A cobrança não está em aberto.', 'COBRANCA_NAO_ABERTA').corpo, 409);
      if (!estado.pagamentoOnline) {
        return json(route, erroApi(409, 'O recebimento online não está configurado.', 'RECEBIMENTO_ONLINE_NAO_CONFIGURADO').corpo, 409);
      }
      return json(route, { url: LINK_DE_PAGAMENTO });
    },
    // A volta do navegador: cobrança que não é do aluno (aqui, id que não existe) = 404; senão 204 e o pedido fica guardado.
    'POST /aluno/financeiro/retorno-pagamento': (p, route) => {
      const c = p.corpo as { orderNsu?: string; transactionNsu?: string };
      if (!c.orderNsu || !c.transactionNsu) return json(route, erroApi(400, 'Pedido inválido.', 'REQUISICAO_INVALIDA').corpo, 400);
      estado.retornos.push(p.corpo);
      if (!estado.cobrancas.some((x) => x.id === c.orderNsu)) return json(route, erroApi(404, 'Cobrança não encontrada.', 'NAO_ENCONTRADO').corpo, 404);
      return route.fulfill({ status: 204 });
    },
    'GET /financeiro/lembretes': (_p, route) => json(route, estado.lembretes),
    // Mesmas regras do servidor: versão nula só na criação; dias de 0 a 15 e de 0 a 30 (422 com o campo).
    'PUT /financeiro/lembretes': (p, route) => {
      const c = p.corpo as Omit<Lembretes, 'emailDisponivel'>;
      if (c.versao !== estado.lembretes.versao) return conflito(route);
      const erros = [
        ...(c.diasAntes < 0 || c.diasAntes > 15 ? [{ field: 'diasAntes', message: 'Use de 0 a 15 dias.' }] : []),
        ...(c.diasDepois < 0 || c.diasDepois > 30 ? [{ field: 'diasDepois', message: 'Use de 0 a 30 dias.' }] : []),
      ];
      if (erros.length) {
        return json(route, { status: 422, message: 'Confira os lembretes de cobrança.', codigo: 'LEMBRETES_INVALIDOS', fieldErrors: erros }, 422);
      }
      estado.lembretes = {
        ligado: c.ligado, diasAntes: c.diasAntes, noDia: c.noDia, diasDepois: c.diasDepois,
        versao: estado.lembretes.versao === null ? 0 : estado.lembretes.versao + 1, emailDisponivel: estado.lembretes.emailDisponivel,
        // Ausente mantém o gravado, como na API.
        atrasoAvisoLigado: c.atrasoAvisoLigado ?? estado.lembretes.atrasoAvisoLigado, atrasoAvisoDias: c.atrasoAvisoDias ?? estado.lembretes.atrasoAvisoDias,
        pausaAutomaticaLigada: c.pausaAutomaticaLigada, pausaAutomaticaDias: c.pausaAutomaticaDias,
      };
      return json(route, estado.lembretes);
    },
    'GET /aluno/lembretes-de-cobranca': (_p, route) => json(route, { receber: estado.alunoRecebeLembretes }),
    'PUT /aluno/lembretes-de-cobranca': (p, route) => {
      estado.pedidosDeLembretesDoAluno.push(p.corpo);
      if (estado.falhaAoDefinirLembretesDoAluno) {
        return json(route, erroApi(503, estado.falhaAoDefinirLembretesDoAluno, 'PROVEDOR_INDISPONIVEL').corpo, 503);
      }
      estado.alunoRecebeLembretes = (p.corpo as { receber: boolean }).receber;
      return json(route, { receber: estado.alunoRecebeLembretes });
    },
    'GET /cobrancas/{id}/lembretes': (p, route) => {
      const id = p.caminho.split('/')[2];
      if (!estado.cobrancas.some((x) => x.id === id)) return json(route, erroApi(404, 'Cobrança não encontrada.', 'NAO_ENCONTRADO').corpo, 404);
      return json(route, estado.lembretesDasCobrancas[id] ?? { itens: [], whatsapp: null, motivoSemWhatsapp: null, alunoDesligou: false, paraResponsavel: false });
    },
    'GET /financeiro/conferencias': (_p, route) => json(route, { itens: estado.conferencias }),
    'POST /financeiro/conferencias/{id}/conferido': (p, route) => {
      const id = p.caminho.split('/')[3];
      if (!estado.conferencias.some((x) => x.id === id)) {
        return json(route, erroApi(404, 'Conferência não encontrada.', 'NAO_ENCONTRADO').corpo, 404);
      }
      estado.conferencias = estado.conferencias.filter((x) => x.id !== id);
      return route.fulfill({ status: 204 });
    },
  };
}

/**
 * Responsável financeiro do aluno (D15) em memória, à parte do `EstadoFinanceiro` (some a outra pessoa mudando no meio:
 * o teste troca `responsavel` e a `versao` velha da tela dá 409, como no servidor). `veCpf` imita `ALUNO_SENSIVEL_LER`:
 * sem ela o GET manda `cpf` nulo e o PUT ignora o do corpo. Só dados fictícios.
 */
export interface EstadoDoResponsavel {
  responsavel: ResponsavelFinanceiro;
  veCpf: boolean;
  /** Preenchida: o próximo PUT ou DELETE responde este erro (uma vez). */
  recusa: { status: number; codigo: string; fieldErrors?: { field: string; message: string }[] } | null;
  puts: ResponsavelFinanceiroRequest[];
  deletes: (string | null)[];
}

export const SEM_RESPONSAVEL: ResponsavelFinanceiro = { nome: null, parentesco: null, cpf: null, telefone: null, email: null, versao: null, atualizadoEm: null };

export const estadoDoResponsavel = (parcial: Partial<EstadoDoResponsavel> = {}): EstadoDoResponsavel =>
  ({ responsavel: { ...SEM_RESPONSAVEL }, veCpf: true, recusa: null, puts: [], deletes: [], ...parcial });

export function rotasDoResponsavel(estado: EstadoDoResponsavel): RespostasApi {
  const visto = () => (estado.veCpf ? estado.responsavel : { ...estado.responsavel, cpf: null });
  const recusar = (route: Route) => {
    const r = estado.recusa;
    if (!r) return null;
    estado.recusa = null;
    return json(route, erroApi(r.status, 'Recusado pelo servidor.', r.codigo, r.fieldErrors ?? []).corpo, r.status);
  };
  return {
    'GET /alunos/{id}/responsavel-financeiro': (_p, route) => json(route, visto()),
    'PUT /alunos/{id}/responsavel-financeiro': (p, route) => {
      const c = p.corpo as ResponsavelFinanceiroRequest;
      estado.puts.push(c);
      const recusa = recusar(route);
      if (recusa) return recusa;
      if (c.versao !== estado.responsavel.versao) return conflito(route);
      const cpf = estado.veCpf ? c.cpf : estado.responsavel.cpf;
      estado.responsavel = { ...c, cpf, versao: (estado.responsavel.versao ?? -1) + 1, atualizadoEm: '2026-10-19T15:00:00Z' };
      return json(route, visto());
    },
    'DELETE /alunos/{id}/responsavel-financeiro': (p, route) => {
      estado.deletes.push(p.busca.get('versao'));
      const recusa = recusar(route);
      if (recusa) return recusa;
      const versao = p.busca.get('versao');
      if (versao !== null && Number(versao) !== estado.responsavel.versao && estado.responsavel.versao !== null) return conflito(route);
      estado.responsavel = { ...SEM_RESPONSAVEL };
      return route.fulfill({ status: 204 });
    },
  };
}

/**
 * Ajustes de cobrança (item 5 de `docs/planos/inadimplencia.md`): mudar vencimento, prévia do desconto e dar desconto sobre
 * as cobranças do `EstadoFinanceiro`, à parte dele (o falso faz o papel do servidor: 404, não aberta, `ajuste.permitido`,
 * `versao`, faixas da data e do percentual, valor final de pelo menos 1 centavo). O motivo recebido fica só em `recebidos`:
 * nunca vai para a cobrança, como no servidor. Só dados fictícios.
 */
export type RotaDoAjuste = 'vencimento' | 'previa' | 'desconto';

export interface EstadoDoAjuste {
  /** Os corpos recebidos, na ordem (inclusive os recusados). */
  recebidos: { rota: RotaDoAjuste; cobrancaId: string; corpo: Record<string, unknown> }[];
  /** Preenchida: a próxima chamada daquela rota responde este erro (uma vez). */
  recusa: { rota: RotaDoAjuste; status: number; codigo: string; mensagem: string; fieldErrors?: { field: string; message: string }[] } | null;
  /** Espera de cada prévia, na ordem dos pedidos (o que sobrar responde na hora): resposta fora de ordem. */
  atrasosDaPrevia: number[];
  /** Quantas prévias já responderam (o teste espera a atrasada chegar antes de conferir que foi ignorada). */
  previasRespondidas: number;
}

export const AJUSTE_PERMITIDO: AjusteDaCobranca = { permitido: true, motivo: null, descontoPermitido: true, descontoMotivo: null };

export const estadoDoAjuste = (parcial: Partial<EstadoDoAjuste> = {}): EstadoDoAjuste =>
  ({ recebidos: [], recusa: null, atrasosDaPrevia: [], previasRespondidas: 0, ...parcial });

export function rotasDoAjusteDeCobranca(estado: EstadoFinanceiro, ajuste: EstadoDoAjuste): RespostasApi {
  const invalido = (route: Route, message: string, field?: string) =>
    respostaDeErro(route, { status: 422, codigo: 'AJUSTE_INVALIDO', mensagem: message, fieldErrors: field ? [{ field, message }] : [] });
  /** Recusa forçada, 404, não aberta, ajuste indisponível e versão, nessa ordem; devolve a cobrança se passou. */
  const conferir = (p: PedidoFalso, route: Route, rota: RotaDoAjuste): CobrancaResponse | Promise<void> => {
    const id = p.caminho.split('/')[2];
    const corpo = (p.corpo ?? {}) as Record<string, unknown>;
    ajuste.recebidos.push({ rota, cobrancaId: id, corpo });
    const r = ajuste.recusa;
    if (r && r.rota === rota) {
      ajuste.recusa = null;
      return respostaDeErro(route, r);
    }
    const cobranca = estado.cobrancas.find((x) => x.id === id);
    if (!cobranca) return json(route, erroApi(404, 'Cobrança não encontrada.', 'NAO_ENCONTRADO').corpo, 404);
    if (cobranca.situacao !== 'ABERTA') return json(route, erroApi(409, 'A cobrança não está em aberto.', 'COBRANCA_NAO_ABERTA').corpo, 409);
    // Cada ação com o seu `permitido`: o desconto (prévia e confirmar) olha `descontoPermitido`.
    const a = cobranca.ajuste;
    const [pode, motivo] = rota === 'vencimento' ? [a?.permitido, a?.motivo] : [a?.descontoPermitido, a?.descontoMotivo];
    if (a && !pode) return json(route, erroApi(409, motivo ?? 'Ajuste indisponível.', 'AJUSTE_INDISPONIVEL').corpo, 409);
    if (rota !== 'previa' && corpo.versao !== cobranca.versao) return conflito(route);
    return cobranca;
  };
  /** Exatamente um dos dois; o percentual com 2 casas (0,01 a 100), arredondado como o servidor (meio para cima). */
  const contaDoDesconto = (cobranca: CobrancaResponse, corpo: Record<string, unknown>, route: Route) => {
    const { valorCentavos, percentual } = corpo as { valorCentavos?: number; percentual?: number };
    if ((valorCentavos === undefined) === (percentual === undefined)) return invalido(route, 'Informe o valor ou o percentual do desconto.');
    // Tolerância: 33.33 * 100 dá 3332.9999999999995 em ponto flutuante e não pode virar 422.
    if (percentual !== undefined && (percentual < 0.01 || percentual > 100 || Math.abs(percentual * 100 - Math.round(percentual * 100)) > 1e-9)) {
      return invalido(route, 'O percentual vai de 0,01 a 100, com até 2 casas.', 'percentual');
    }
    if (valorCentavos !== undefined && (!Number.isInteger(valorCentavos) || valorCentavos < 1)) return invalido(route, 'Informe o valor do desconto.', 'valorCentavos');
    const descontoCentavos = valorCentavos ?? Math.round((cobranca.valorCentavos * Math.round((percentual ?? 0) * 100)) / 10_000);
    const valorFinalCentavos = cobranca.valorCentavos - descontoCentavos;
    if (valorFinalCentavos < 1) return invalido(route, 'O valor final precisa ser de pelo menos R$ 0,01.', valorCentavos !== undefined ? 'valorCentavos' : 'percentual');
    return { valorAtualCentavos: cobranca.valorCentavos, descontoCentavos, valorFinalCentavos };
  };
  return {
    'POST /cobrancas/{id}/vencimento': (p, route) => {
      const cobranca = conferir(p, route, 'vencimento');
      if (cobranca instanceof Promise) return cobranca;
      const { vencimento } = p.corpo as { vencimento: string };
      if (!vencimento || vencimento < HOJE) return invalido(route, 'A nova data não pode ser antes de hoje.', 'vencimento');
      if (vencimento === cobranca.vencimento) return invalido(route, 'A nova data é igual ao vencimento atual.', 'vencimento');
      if (vencimento > somarMesesNoFalso(HOJE, 12)) return invalido(route, 'A nova data pode ir até um ano à frente.', 'vencimento');
      // A data nova é de hoje em diante: a cobrança deixa de estar vencida.
      Object.assign(cobranca, {
        vencimentoOriginal: cobranca.vencimentoOriginal ?? cobranca.vencimento, vencimento, vencida: false, diasDeAtraso: null, versao: cobranca.versao + 1,
      });
      estado.inadimplentes = estado.inadimplentes.filter((i) => i.cobrancaMaisAntigaId !== cobranca.id);
      return json(route, cobranca);
    },
    'POST /cobrancas/{id}/desconto/previa': async (p, route) => {
      const espera = ajuste.atrasosDaPrevia.shift() ?? 0;
      const cobranca = conferir(p, route, 'previa');
      if (cobranca instanceof Promise) return cobranca;
      if (espera > 0) await new Promise((r) => setTimeout(r, espera));
      const conta = contaDoDesconto(cobranca, p.corpo as Record<string, unknown>, route);
      await (conta instanceof Promise ? conta : json(route, conta));
      ajuste.previasRespondidas += 1;
    },
    'POST /cobrancas/{id}/desconto': (p, route) => {
      const cobranca = conferir(p, route, 'desconto');
      if (cobranca instanceof Promise) return cobranca;
      const conta = contaDoDesconto(cobranca, p.corpo as Record<string, unknown>, route);
      if (conta instanceof Promise) return conta;
      Object.assign(cobranca, {
        valorOriginalCentavos: cobranca.valorOriginalCentavos ?? cobranca.valorCentavos, valorCentavos: conta.valorFinalCentavos, versao: cobranca.versao + 1,
      });
      return json(route, cobranca);
    },
  };
}

/** Periodicidade no modal do plano (lista suspensa desde 15/12): abre "Periodicidade: <atual>. Escolher." e escolhe a opção. */
export async function escolherPeriodicidade(page: Page, rotulo: string) {
  await page.getByRole('dialog').getByRole('button', { name: /^Periodicidade: .*Escolher\.$/ }).click();
  await page.getByRole('option', { name: rotulo, exact: true }).click();
}
