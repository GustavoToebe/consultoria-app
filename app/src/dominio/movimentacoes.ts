import type {
  Categoria,
  ContaFinanceira,
  Contas,
  FormaDePagamento,
  OrigemDoRecebimento,
  TipoDeConta,
  TipoDeLancamento,
} from '../api/financeiroTipos';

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
