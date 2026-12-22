import type { CobrancaOnline, InscricaoDetalhe } from '../api/inscricoesTipos';
import { motivoSemValor, propostaMudouDepoisDoLink, seloDoLink, valorDoLink } from './linkDoInteressado';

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

test('avisa quando a proposta mudou com o link aberto, e só com ele aberto', () => {
  expect(propostaMudouDepoisDoLink(dados({ valorCentavos: 20000 }, { cobrancaOnline: LINK }))).toBe(true);
  expect(propostaMudouDepoisDoLink(dados({ valorCentavos: 18000 }, { cobrancaOnline: LINK }))).toBe(false);
  expect(propostaMudouDepoisDoLink(dados({ valorCentavos: 20000 }, { cobrancaOnline: { ...LINK, situacao: 'PAGA' } }))).toBe(false);
});

test('selo de cada situação', () => {
  expect(seloDoLink('ABERTA')).toEqual({ texto: 'Aguardando pagamento online', tipo: 'atencao' });
  expect(seloDoLink('PAGA')).toEqual({ texto: 'Pago online', tipo: 'sucesso' });
  expect(seloDoLink('CANCELADA').tipo).toBe('neutro');
  expect(seloDoLink('EXPIRADA').texto).toBe('Link vencido');
});
