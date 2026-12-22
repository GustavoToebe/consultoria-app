import type { CobrancaOnline, InscricaoDetalhe, ProvedorDoLink } from '../api/inscricoesTipos';
import { planoDoInteressado } from './cobrancaDoInteressado';
import { centavosParaTela } from './formatos';

/**
 * Link de pagamento do interessado, antes do aceite (Lote 5B de `docs/planos/interessados-crm-v2-21-12.md`). O valor e a
 * confirmação são do servidor: aqui só se decide o que a tela mostra.
 */

export const PROVEDORES_DO_LINK: Record<ProvedorDoLink, string> = { ASAAS: 'Overtraining Pay', INFINITEPAY: 'InfinitePay' };

type ParaOLink = Pick<InscricaoDetalhe, 'proposta' | 'planoComercialId' | 'planoComercialNome' | 'cobrancaOnline'>;

/** Selo do link mais recente. */
export function seloDoLink(situacao: CobrancaOnline['situacao']): { texto: string; tipo: 'atencao' | 'sucesso' | 'neutro' } {
  switch (situacao) {
    case 'ABERTA': return { texto: 'Aguardando pagamento online', tipo: 'atencao' };
    case 'PAGA': return { texto: 'Pago online', tipo: 'sucesso' };
    case 'EXPIRADA': return { texto: 'Link vencido', tipo: 'neutro' };
    case 'CANCELADA': return { texto: 'Link cancelado', tipo: 'neutro' };
  }
}

/** Por que ainda não dá para gerar: sem valor combinado nem plano do Financeiro não há quanto cobrar. */
export function motivoSemValor(d: ParaOLink): string | null {
  const valor = d.proposta.valorCentavos;
  return (valor === null ? !!planoDoInteressado(d).id : valor > 0) ? null : 'Informe na proposta o valor combinado.';
}

/** De quanto será o link, para a pessoa conferir antes: o combinado ou "o valor do plano" (que o servidor lê na hora). */
export function valorDoLink(d: ParaOLink): string {
  if (d.proposta.valorCentavos !== null) return centavosParaTela(d.proposta.valorCentavos);
  const nome = planoDoInteressado(d).nome;
  return nome ? `o valor do plano ${nome}` : 'o valor do plano';
}

/** No formulário da proposta: a API cancela o link em aberto que cobra outro plano ou valor (o preço do plano pode ter mudado no Financeiro). */
export function avisoDaPropostaComLink(link: CobrancaOnline | null): string | null {
  if (link?.situacao !== 'ABERTA') return null;
  const base = 'Há um link de pagamento em aberto. Se o plano ou o valor mudou, salvar cancela esse link: gere outro depois.';
  return link.provedor === 'INFINITEPAY' ? `${base} A InfinitePay ainda aceita o antigo, então avise a pessoa para não pagar por ele.` : base;
}
