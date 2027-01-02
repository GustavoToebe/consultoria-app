/**
 * Desconto nas próximas N mensalidades e pagamento parcial: quando oferecer, o antes e o depois que a API devolve em textos e o
 * corpo da confirmação. Nada de dinheiro é calculado aqui. Sem React.
 */
import type {
  CobrancaResponse, ContratacaoResponse, DescontoPendente, DescontoPorNRequest, DescontoPorNResponse, MantidaSemDesconto,
  PreviaDoParcial,
} from '../api/financeiroTipos';
import { centavosParaTela, dataParaTela } from './formatos';
import { rotuloDoMesNumerico } from './mesDaCompetencia';

export const QUANTIDADES_DO_DESCONTO = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

export const AVISO_DO_DESCONTO =
  'As mensalidades pagas e as vencidas não mudam. Nada é cobrado nem enviado agora.';
export const AVISO_DO_PARCIAL = 'A cobrança continua em aberto com o resto, no mesmo vencimento. Nada é cobrado nem enviado.';
export const AVISO_DO_LINK_ANTIGO =
  'O link de pagamento já gerado deixa de valer. Se o aluno pagar o link antigo, o pagamento vai para Para conferir.';
export const AVISO_DO_CANCELAMENTO_DO_DESCONTO = 'Só o que falta aplicar sai. As mensalidades que já têm desconto continuam.';
export const DESCONTO_REPETIDO = 'Este desconto já estava aplicado.';

const MANTIDA: Record<MantidaSemDesconto, string> = {
  COM_DESCONTO: 'Não muda: já tem desconto.',
  PAGA_EM_PARTE: 'Não muda: já recebeu parte do pagamento.',
  PAGAMENTO_EM_ANDAMENTO: 'Não muda: tem pagamento em andamento.',
};

/** A Kiwify automática só a API sabe: a recusa dela aparece na prévia. */
export const podeDarDesconto = (c: Pick<ContratacaoResponse, 'situacao' | 'periodicidade' | 'contrato' | 'desconto'>) =>
  c.situacao === 'ATIVA' && c.periodicidade !== 'PARCELA_UNICA' && !c.contrato && !c.desconto;

export function textoDoDescontoPendente(d: DescontoPendente): string {
  const quanto = d.valorCentavos != null ? centavosParaTela(d.valorCentavos) : `${String(d.percentual).replace('.', ',')}%`;
  return d.restantes === 1
    ? `Desconto de ${quanto} na próxima mensalidade a gerar.`
    : `Desconto de ${quanto} nas próximas ${d.restantes} mensalidades a gerar.`;
}

export const textoDoRecebido = (c: Pick<CobrancaResponse, 'recebidoEmParteCentavos'>) =>
  c.recebidoEmParteCentavos ? `${centavosParaTela(c.recebidoEmParteCentavos)} já recebidos.` : null;

/**
 * As ações da linha paga de um pagamento parcial: com a cobrança dele ainda aberta só se desfaz (o valor volta para ela);
 * resolvida, só se contesta ou estorna. `original` ausente (fora da lista carregada): tudo aparece e a API decide.
 */
export function acoesDoParcial(linha: Pick<CobrancaResponse, 'parcialDeId'>, original: Pick<CobrancaResponse, 'situacao'> | undefined) {
  const livre = !linha.parcialDeId || !original;
  return { desfazer: livre || original.situacao === 'ABERTA', contestarOuEstornar: livre || original.situacao !== 'ABERTA' };
}

export function descontoParaTela(r: DescontoPorNResponse) {
  return {
    linhas: r.cobrancas.map((i) => ({
      chave: i.cobrancaId ?? i.competencia,
      competencia: rotuloDoMesNumerico(i.competencia),
      vencimento: dataParaTela(i.vencimento),
      antes: centavosParaTela(i.valorAntesCentavos),
      depois: centavosParaTela(i.valorDepoisCentavos),
      aindaVaiSerGerada: i.cobrancaId === null,
      aviso: i.mantida ? MANTIDA[i.mantida] : i.pagamentoGeradoDeixaDeValer ? AVISO_DO_LINK_ANTIGO : null,
    })),
    totalAntes: centavosParaTela(r.totalAntesCentavos),
    totalDepois: centavosParaTela(r.totalDepoisCentavos),
  };
}

/** O que a prévia mostrou como descontado vai junto: se mudar no meio, a API recusa (`DESCONTO_MUDOU`). */
export const confirmacaoDoDesconto = (
  pedido: DescontoPorNRequest, previa: DescontoPorNResponse, pedidoId: string,
): DescontoPorNRequest => ({
  ...pedido,
  pedidoId,
  vistas: previa.cobrancas.flatMap((i) =>
    i.cobrancaId !== null && i.versao !== null && !i.mantida ? [{ cobrancaId: i.cobrancaId, versao: i.versao }] : []),
});

export function parcialParaTela(p: PreviaDoParcial) {
  return {
    antes: `${centavosParaTela(p.valorAtualCentavos)} em aberto`,
    entra: centavosParaTela(p.recebidoCentavos),
    depois: `${centavosParaTela(p.restanteCentavos)} em aberto, vence ${dataParaTela(p.vencimento)}`,
    jaRecebido: p.jaRecebidoCentavos > 0 ? `${centavosParaTela(p.jaRecebidoCentavos)} já recebidos antes.` : null,
    avisos: p.linkDeixaDeValer ? [AVISO_DO_PARCIAL, AVISO_DO_LINK_ANTIGO] : [AVISO_DO_PARCIAL],
  };
}
