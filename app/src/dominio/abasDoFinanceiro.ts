/** As abas do Financeiro, no valor do endereço (`?aba=`); `lancamentos` é a Movimentações (os links antigos continuam valendo). */
export const ABAS_DO_FINANCEIRO = ['visao', 'cobrancas', 'planos', 'lancamentos', 'lembretes', 'recebimento'] as const;
export type AbaDoFinanceiro = (typeof ABAS_DO_FINANCEIRO)[number];

/**
 * A aba que o Financeiro abre (31/12): a do link, quando ele diz uma; sem link, a última usada neste aparelho. O `?meus=true` do Início é
 * da Visão geral, e aba que a pessoa não tem (ou não existe) também cai nela.
 */
export function abaAoAbrir({ pedida, meus, ultima, permitidas }: {
  pedida: string | undefined; meus: boolean; ultima: AbaDoFinanceiro | null; permitidas: readonly AbaDoFinanceiro[];
}): AbaDoFinanceiro {
  const alvo = pedida ?? (meus ? undefined : ultima);
  return permitidas.find((a) => a === alvo) ?? 'visao';
}
