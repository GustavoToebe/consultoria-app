import type {
  Categoria,
  ContaFinanceira,
  Contas,
  FormaDePagamento,
  FormaDoLancamento,
  GrupoDeCategoria,
  LancamentoRequest,
  LancamentoResponse,
  OrigemDoRecebimento,
  Repeticao,
  SituacaoDeLancamento,
  TipoDeConta,
  TipoDeLancamento,
} from '../api/financeiroTipos';
import type { RegraDoAnexo } from './exames';
import { LIMITES, validarValor } from './financeiro';
import { centavosDaTela } from './formatos';

/** Regras puras das contas e categorias de Movimentações; o servidor confere tudo de novo. */

export const ROTULO_DA_ORIGEM: Record<OrigemDoRecebimento, string> = {
  OVERTRAINING_PAY: 'Overtraining Pay',
  INFINITEPAY: 'InfinitePay',
  KIWIFY: 'Kiwify',
  PIX_DIRETO: 'Pix copia e cola',
  DINHEIRO: 'Registrado à mão, em dinheiro',
  TRANSFERENCIA: 'Registrado à mão, por transferência',
  OUTRO: 'Registrado à mão, outra forma',
};

export const ROTULO_DO_TIPO_DE_CONTA: Record<TipoDeConta, string> = {
  BANCO: 'Conta do banco',
  DINHEIRO: 'Em mãos',
  RECEBIMENTO: 'Conta de recebimento',
};

/** As que dá para escolher; a arquivada só aparece se já é a do registro. */
export function contasParaEscolher(contas: readonly ContaFinanceira[], atual?: string | null): ContaFinanceira[] {
  return contas.filter((c) => !c.arquivada || c.id === atual);
}

/** "Entrou na conta" já preenchido na baixa manual: a padrão da forma, se houver e não estiver arquivada. */
export function contaDaBaixa(forma: FormaDePagamento, dados: Contas | null | undefined): string | null {
  const id = dados?.padroes.find((p) => p.origem === forma)?.contaId;
  return dados?.contas.some((c) => c.id === id && !c.arquivada) ? (id as string) : null;
}

/** Entrada usa receita; saída, despesa ou retirada. A arquivada só aparece se já é a do lançamento. */
export function categoriasDoTipo(tipo: TipoDeLancamento, categorias: readonly Categoria[], atual?: string | null): Categoria[] {
  return categorias.filter((c) => (c.grupo === 'RECEITA') === (tipo === 'ENTRADA') && (!c.arquivada || c.id === atual));
}

export const ROTULO_DO_GRUPO: Record<GrupoDeCategoria, string> = { RECEITA: 'Receitas', DESPESA: 'Despesas', RETIRADA: 'Retirada do dono' };

export const FORMAS_DO_LANCAMENTO: { valor: FormaDoLancamento; rotulo: string }[] = [
  { valor: 'PIX', rotulo: 'Pix' },
  { valor: 'DINHEIRO', rotulo: 'Dinheiro' },
  { valor: 'BOLETO', rotulo: 'Boleto' },
  { valor: 'CARTAO', rotulo: 'Cartão' },
  { valor: 'TRANSFERENCIA', rotulo: 'Transferência' },
  { valor: 'OUTRO', rotulo: 'Outra' },
];

/** O teto da API (`ComprovanteService`): 5 MB decimais. */
export const ANEXO_DO_COMPROVANTE: RegraDoAnexo = { bytes: 5_000_000, documento: 'comprovante', arquivo: 'comprovante' };
export const PARA_QUEM_MAXIMO = 120;
export const PARCELAS_MINIMO = 2;
export const PARCELAS_MAXIMO = 24;

export interface FormularioDoLancamento {
  tipo: TipoDeLancamento;
  situacao: SituacaoDeLancamento;
  data: string | null;
  descricao: string;
  valorCentavos: number | null;
  categoriaId: string | null;
  /** Texto livre: categoria nova ou a de um lançamento antigo, sem cadastro. */
  categoria: string | null;
  contaId: string | null;
  repeticao: Repeticao | null;
  parcelas: number | null;
  paraQuem: string;
  forma: FormaDoLancamento | null;
  observacao: string;
}

export type ErrosDoFormulario = Partial<Record<'data' | 'descricao' | 'valorCentavos' | 'parcelas', string>>;

export function errosDoLancamento(f: FormularioDoLancamento, hoje: string): ErrosDoFormulario {
  const erros: ErrosDoFormulario = {};
  if (!f.descricao.trim()) erros.descricao = 'Descreva o lançamento.';
  const valor = validarValor(f.valorCentavos);
  if (valor) erros.valorCentavos = valor;
  if (!f.data) erros.data = f.situacao === 'A_PAGAR' ? 'Informe a data do vencimento.' : 'Informe a data do lançamento.';
  else if (f.situacao === 'PAGO' && f.data > hoje) {
    erros.data = f.tipo === 'SAIDA' ? 'O que já foi pago não pode ter data no futuro. Use “A pagar” ou outra data.' : 'O que já foi recebido não pode ter data no futuro.';
  }
  if (f.repeticao === 'PARCELADO' && !(f.parcelas !== null && Number.isInteger(f.parcelas) && f.parcelas >= PARCELAS_MINIMO && f.parcelas <= PARCELAS_MAXIMO)) {
    erros.parcelas = `Escolha de ${PARCELAS_MINIMO} a ${PARCELAS_MAXIMO} parcelas.`;
  }
  return erros;
}

/** Ao trocar a situação: pago nunca fica no futuro, e marcar como pago o que estava a pagar traz hoje. */
export function dataAoTrocarSituacao(para: SituacaoDeLancamento, atual: string | null, hoje: string, original: Pick<LancamentoResponse, 'situacao' | 'data'> | null): string | null {
  const eraAPagar = original?.situacao === 'A_PAGAR';
  if (para === 'A_PAGAR') return eraAPagar ? original.data : atual;
  return eraAPagar || (atual !== null && atual > hoje) ? hoje : atual;
}

/** Entrada só nasce recebida; a antiga que veio a receber pode continuar assim. */
export const podeFicarAPagar = (tipo: TipoDeLancamento, original: Pick<LancamentoResponse, 'tipo' | 'situacao'> | null): boolean =>
  tipo === 'SAIDA' || (original?.tipo === 'ENTRADA' && original.situacao === 'A_PAGAR');

const texto = (t: string) => t.trim() || null;

/** O PUT substitui: todo campo vai, inclusive a situação. A repetição só existe ao criar uma saída. */
export function corpoDoLancamento(f: FormularioDoLancamento & { data: string; valorCentavos: number }, original: Pick<LancamentoResponse, 'versao'> | null): LancamentoRequest {
  const repeticao = original || f.tipo !== 'SAIDA' ? null : f.repeticao;
  return {
    data: f.data, descricao: f.descricao.trim(), valorCentavos: f.valorCentavos, tipo: f.tipo, situacao: f.situacao,
    categoriaId: f.categoriaId, categoria: f.categoriaId ? null : texto(f.categoria ?? ''), contaId: f.contaId,
    paraQuem: texto(f.paraQuem), forma: f.forma, observacao: texto(f.observacao),
    ...(original ? { versao: original.versao } : { repeticao, parcelas: repeticao === 'PARCELADO' ? f.parcelas : null }),
  };
}

/** Se a edição mexe em algo que as próximas também têm; só marcar como pago, ou a data em que pagou, é desta. */
export function mexeNasProximas(corpo: LancamentoRequest, original: LancamentoResponse): boolean {
  if (!original.repeticao) return false;
  return corpo.descricao !== original.descricao || corpo.valorCentavos !== original.valorCentavos
    || (corpo.categoriaId ? corpo.categoriaId !== original.categoriaId : (corpo.categoria ?? null) !== original.categoria)
    || corpo.contaId !== original.contaId || corpo.paraQuem !== original.paraQuem || corpo.forma !== original.forma || corpo.observacao !== original.observacao
    || (corpo.situacao === 'A_PAGAR' && original.situacao === 'A_PAGAR' && corpo.data !== original.data);
}

/** Reenvio do mesmo conteúdo leva o mesmo id (a API não grava duas vezes); mudou algo, é outro pedido. */
export interface Pedido { id: string; conteudo: string }
export function pedidoDoEnvio(anterior: Pedido | null, corpo: object, novoId: () => string): Pedido {
  const conteudo = JSON.stringify(corpo);
  return anterior?.conteudo === conteudo ? anterior : { id: novoId(), conteudo };
}

export function situacaoParaTela(l: Pick<LancamentoResponse, 'tipo' | 'situacao' | 'data'>, hoje: string): { texto: string; tipo: 'sucesso' | 'atencao' | 'perigo' } {
  const saida = l.tipo === 'SAIDA';
  if (l.situacao === 'PAGO') return { texto: saida ? 'Pago' : 'Recebido', tipo: 'sucesso' };
  return l.data < hoje ? { texto: 'Vencido', tipo: 'perigo' } : { texto: saida ? 'A pagar' : 'A receber', tipo: 'atencao' };
}

export function repeticaoParaTela(l: Pick<LancamentoResponse, 'repeticao' | 'parcela' | 'parcelas'>): string | null {
  if (l.repeticao === 'MENSAL') return 'Repete todo mês';
  if (l.repeticao === 'ANUAL') return 'Repete todo ano';
  return l.repeticao === 'PARCELADO' ? `Parcela ${l.parcela ?? '—'} de ${l.parcelas ?? '—'}` : null;
}

const quantos = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
/** "3 pagamentos e 1 lançamento"; nada quando não há nenhum. */
export function contagemParaTela({ pagamentos, lancamentos }: { pagamentos: number; lancamentos: number }): string | null {
  const partes = [pagamentos ? quantos(pagamentos, 'pagamento', 'pagamentos') : null, lancamentos ? quantos(lancamentos, 'lançamento', 'lançamentos') : null].filter(Boolean);
  return partes.length ? partes.join(' e ') : null;
}

/** As formas que esta consultoria usa: a online só com o módulo ligado, ou se já tem conta escolhida. */
export function origensParaEscolher(padroes: Contas['padroes'], ligados: Partial<Record<OrigemDoRecebimento, boolean>>): OrigemDoRecebimento[] {
  return (Object.keys(ROTULO_DA_ORIGEM) as OrigemDoRecebimento[]).filter((o) => ligados[o] !== false || padroes.some((p) => p.origem === o && p.contaId));
}

export interface FormularioDaConta { nome: string; saldo: string; negativo: boolean; dataInicial: string | null }
export type ErrosDaConta = Partial<Record<'nome' | 'saldoInicialCentavos' | 'dataInicial', string>>;

/** Vazio é zero: `centavosDaTela` só lê valor positivo, e o sinal vem da caixa "no vermelho". */
export function saldoInicial(f: Pick<FormularioDaConta, 'saldo' | 'negativo'>): number {
  const valor = centavosDaTela(f.saldo) ?? 0;
  return f.negativo && valor > 0 ? -valor : valor;
}

export function errosDaConta(f: FormularioDaConta, hoje: string): ErrosDaConta {
  const erros: ErrosDaConta = {};
  if (!f.nome.trim()) erros.nome = 'Dê um nome à conta.';
  const valor = centavosDaTela(f.saldo);
  if (valor !== null && validarValor(valor)) erros.saldoInicialCentavos = validarValor(valor) as string;
  if (!f.dataInicial) erros.dataInicial = 'Informe a partir de que dia contar.';
  else if (f.dataInicial > hoje) erros.dataInicial = 'A data não pode ser no futuro.';
  return erros;
}

export interface FormularioDaTransferencia { origemId: string | null; destinoId: string | null; valorCentavos: number | null; data: string | null }
export type ErrosDaTransferencia = Partial<Record<'origemId' | 'destinoId' | 'valorCentavos' | 'data', string>>;

export function errosDaTransferencia(f: FormularioDaTransferencia, hoje: string): ErrosDaTransferencia {
  const erros: ErrosDaTransferencia = {};
  if (!f.origemId) erros.origemId = 'Escolha de onde sai.';
  if (!f.destinoId) erros.destinoId = 'Escolha para onde vai.';
  else if (f.destinoId === f.origemId) erros.destinoId = 'Escolha uma conta diferente da de origem.';
  const valor = validarValor(f.valorCentavos);
  if (valor) erros.valorCentavos = valor;
  if (!f.data) erros.data = 'Informe a data da transferência.';
  else if (f.data > hoje) erros.data = 'A data não pode ser no futuro.';
  return erros;
}

/** Categoria nova pelo texto da busca; nula se já existe uma com o mesmo nome (sem diferença de acento ou caixa). */
export function categoriaNova(digitado: string, categorias: readonly Pick<Categoria, 'nome'>[]): string | null {
  const nome = digitado.trim().replace(/\s+/g, ' ');
  const igual = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return !nome || nome.length > LIMITES.categoria || categorias.some((c) => igual(c.nome) === igual(nome)) ? null : nome;
}
