import { caminhoListaAtualizacoes } from './atualizacao';
import { enderecoDasCobrancasEm7Dias, enderecoDoBloco, type Fonte, type FontesDoPainel } from './painelDoInicio';

/**
 * As datas que o app já tem, no rodapé do cartão "Agenda" do Início (21/12): uma linha por tipo, com a contagem e o link para
 * a tela própria (nunca nomes). Zero, falta de permissão (`null` ou consulta que nem saiu) e recurso desligado não aparecem.
 */

export interface LinhaDoResumo {
  tipo: 'atualizacoes' | 'cobrancas' | 'contratos';
  texto: string;
  href: string;
}

const dadosDe = <T>(f: Fonte<T> | undefined): T | null => (f?.situacao === 'pronta' ? f.dados : null);

export function resumoDaAgenda({ fontes, meus, verContratos }: {
  /** As de `consultasDoBloco('agenda')`: a que falta é a que a pessoa não pode ver. */
  fontes: Pick<FontesDoPainel, 'painel' | 'financeiro'>;
  meus: boolean;
  /** A tela Contratos existe para a pessoa; senão a linha abre a Visão geral do Financeiro ("Renovações próximas"). */
  verContratos: boolean;
}): { linhas: LinhaDoResumo[]; falhou: boolean } {
  const financeiro = dadosDe(fontes.financeiro);
  const linhas: LinhaDoResumo[] = [];
  const somar = (tipo: LinhaDoResumo['tipo'], n: number | null | undefined, um: string, varios: string, href: string) => {
    if (n) linhas.push({ tipo, texto: `${n} ${n === 1 ? um : varios}`, href });
  };
  somar('atualizacoes', dadosDe(fontes.painel)?.atualizacoesProximas, 'atualização nos próximos 7 dias', 'atualizações nos próximos 7 dias',
    caminhoListaAtualizacoes('PROXIMAS', meus));
  somar('cobrancas', financeiro?.proximosRecebimentos?.em7Dias?.cobrancas, 'cobrança vence nos próximos 7 dias', 'cobranças vencem nos próximos 7 dias',
    enderecoDasCobrancasEm7Dias(meus));
  somar('contratos', financeiro?.contratosTerminamNoMes, 'contrato termina este mês', 'contratos terminam este mês',
    verContratos ? '/treinador/contratos' : enderecoDoBloco('recebido', meus));
  return { linhas, falhou: fontes.painel?.situacao === 'falhou' || fontes.financeiro?.situacao === 'falhou' };
}
