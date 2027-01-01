import { enderecoDasCobrancasEm7Dias, enderecoDoBloco, type Fonte, type FontesDoPainel } from './painelDoInicio';

/**
 * As datas que o app já tem, no rodapé do cartão "Agenda" do Início (21/12): uma linha por tipo, com a contagem e o link para
 * a tela própria (nunca nomes). Zero, falta de permissão (`null` ou consulta que nem saiu) e recurso desligado não aparecem.
 * As atualizações não entram: o bloco Atualizações já mostra o número.
 */

export interface LinhaDoResumo {
  tipo: 'cobrancas' | 'contratos';
  texto: string;
  href: string;
}

const dadosDe = <T>(f: Fonte<T> | undefined): T | null => (f?.situacao === 'pronta' ? f.dados : null);

export function resumoDaAgenda({ fontes, meus, verContratos }: {
  /** A de `consultasDoBloco('agenda')`: ausente quando a pessoa não pode ver o Financeiro. */
  fontes: Pick<FontesDoPainel, 'financeiro'>;
  meus: boolean;
  /** A tela Contratos existe para a pessoa; senão a linha abre a Visão geral do Financeiro ("Renovações próximas"). */
  verContratos: boolean;
}): { linhas: LinhaDoResumo[]; falhou: boolean } {
  const financeiro = dadosDe(fontes.financeiro);
  const linhas: LinhaDoResumo[] = [];
  const somar = (tipo: LinhaDoResumo['tipo'], n: number | null | undefined, um: string, varios: string, href: string) => {
    if (n) linhas.push({ tipo, texto: `${n} ${n === 1 ? um : varios}`, href });
  };
  somar('cobrancas', financeiro?.proximosRecebimentos?.em7Dias?.cobrancas, 'cobrança vence nos próximos 7 dias', 'cobranças vencem nos próximos 7 dias',
    enderecoDasCobrancasEm7Dias(meus));
  somar('contratos', financeiro?.contratosTerminamNoMes, 'contrato termina este mês', 'contratos terminam este mês',
    verContratos ? '/treinador/contratos' : enderecoDoBloco('recebido', meus));
  return { linhas, falhou: fontes.financeiro?.situacao === 'falhou' };
}
