import type { CobrancaOnline, InscricaoDetalhe } from '../api/inscricoesTipos';
import { avisoDaPropostaComLink, motivoSemValor, seloDoLink, valorDoLink } from './linkDoInteressado';

const LINK: CobrancaOnline = {
  id: 'l1', provedor: 'INFINITEPAY', urlPagamento: 'https://link.exemplo.test/1', valorCentavos: 18000, situacao: 'ABERTA', pagaEm: null, paraConferir: false,
};

type Dados = Pick<InscricaoDetalhe, 'proposta' | 'planoComercialId' | 'planoComercialNome' | 'cobrancaOnline'>;

function dados(proposta: Partial<InscricaoDetalhe['proposta']> = {}, extra: Partial<Dados> = {}): Dados {
  return {
    proposta: { planoId: null, planoNome: null, modalidade: null, periodicidade: null, valorReferenciaCentavos: null, valorCentavos: null,
      condicoes: null, atualizadaEm: null, atualizadaPorNome: null, ...proposta },
    planoComercialId: null, planoComercialNome: null, cobrancaOnline: null, ...extra,
  };
}

test('só gera com valor combinado maior que zero ou com um plano do Financeiro', () => {
  expect(motivoSemValor(dados({ valorCentavos: 18000 }))).toBeNull();
  expect(motivoSemValor(dados({}, { planoComercialId: 'p1', planoComercialNome: 'Mensal' }))).toBeNull();
  expect(motivoSemValor(dados({ planoId: 'p1', planoNome: 'Mensal' }))).toBeNull();
  expect(motivoSemValor(dados())).toBe('Informe na proposta o valor combinado.');
  expect(motivoSemValor(dados({ valorCentavos: 0 }))).not.toBeNull();
  // Plano escrito à mão na proposta não tem preço no Financeiro, mesmo que a pessoa tenha escolhido outro na página.
  expect(motivoSemValor(dados({ planoNome: 'Combinado' }, { planoComercialId: 'p1' }))).not.toBeNull();
});

test('mostra o valor combinado ou diz que é o do plano, sem inventar', () => {
  expect(valorDoLink(dados({ valorCentavos: 18000 }))).toContain('180,00');
  expect(valorDoLink(dados({}, { planoComercialId: 'p1', planoComercialNome: 'Mensal' }))).toBe('o valor do plano Mensal');
});

test('a proposta avisa que cancela o link, só com ele aberto; na InfinitePay ele ainda pode ser pago', () => {
  expect(avisoDaPropostaComLink({ ...LINK, provedor: 'INFINITEPAY' })).toContain('avise a pessoa');
  expect(avisoDaPropostaComLink({ ...LINK, provedor: 'ASAAS' })).not.toContain('InfinitePay');
  expect(avisoDaPropostaComLink({ ...LINK, situacao: 'CANCELADA' })).toBeNull();
  expect(avisoDaPropostaComLink(null)).toBeNull();
});

test('selo de cada situação', () => {
  expect(seloDoLink('ABERTA')).toEqual({ texto: 'Aguardando pagamento online', tipo: 'atencao' });
  expect(seloDoLink('PAGA')).toEqual({ texto: 'Pago online', tipo: 'sucesso' });
  expect(seloDoLink('CANCELADA').tipo).toBe('neutro');
  expect(seloDoLink('EXPIRADA').texto).toBe('Link vencido');
});
