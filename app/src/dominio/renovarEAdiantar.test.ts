import type { AdiantamentoResponse, ContratacaoResponse, RenovacaoResponse } from '../api/financeiroTipos';
import { adiantamentoParaTela, confirmacaoDaRenovacao, confirmacaoDoAdiantamento, pagaParaRenovar, podeAdiantar, podeRenovar, renovacaoParaTela } from './renovarEAdiantar';

const contratacao = (c: Partial<ContratacaoResponse>) => ({
  situacao: 'ATIVA', periodicidade: 'MENSAL', inicio: '2027-01-10', contrato: null, ...c,
}) as ContratacaoResponse;

const renovacao: RenovacaoResponse = {
  contratacao: null,
  antes: { planoComercialId: 'p1', planoNome: 'Avulso', periodicidade: 'PARCELA_UNICA', valorCentavos: 70_000, diaVencimento: 10, inicio: '2026-12-10', terminoVigencia: '2027-01-09' },
  depois: { planoComercialId: 'p1', planoNome: 'Avulso', periodicidade: 'PARCELA_UNICA', valorCentavos: 80_001, diaVencimento: 10, inicio: '2027-01-10', terminoVigencia: '2027-02-09' },
  cobranca: { cobrancaId: null, competencia: '2027-01-10', vencimento: '2027-01-10', valorCentavos: 80_001 },
  abertasQueContinuam: { quantidade: 1, valorCentavos: 70_000 },
};

const nova = (mes: string) => ({ cobrancaId: null, competencia: `2027-${mes}-10`, vencimento: `2027-${mes}-10`, valorCentavos: 10_001 });
const adiantamento: AdiantamentoResponse = {
  novas: [nova('02'), nova('03')],
  jaEmAberto: [nova('01')],
  totalCentavos: 20_002,
  abertasAntes: { quantidade: 1, valorCentavos: 10_001 },
  abertasDepois: { quantidade: 3, valorCentavos: 30_003 },
  repetido: false,
};

describe('renovar e adiantar: quando oferecer', () => {
  it('adiantar: só recorrente ativa e sem contrato fechado', () => {
    expect(podeAdiantar(contratacao({}))).toBe(true);
    expect(podeAdiantar(contratacao({ situacao: 'PAUSADA' }))).toBe(false);
    expect(podeAdiantar(contratacao({ situacao: 'ENCERRADA' }))).toBe(false);
    expect(podeAdiantar(contratacao({ periodicidade: 'PARCELA_UNICA' }))).toBe(false);
    expect(podeAdiantar(contratacao({ contrato: {} as ContratacaoResponse['contrato'] }))).toBe(false);
  });
  it('renovar a já paga: só a última do aluno, encerrada, com a mensalidade dela paga', () => {
    const paga = contratacao({ id: 'e1', periodicidade: 'PARCELA_UNICA', situacao: 'ENCERRADA' });
    const mensalidade = { contratacaoId: 'e1', tipo: 'MENSALIDADE', situacao: 'PAGA' } as const;
    const hoje = '2027-01-11';
    expect(pagaParaRenovar([paga], [mensalidade], hoje)).toBe(paga);
    expect(pagaParaRenovar([contratacao({ id: 'e2' }), paga], [mensalidade], hoje)).toBeNull();
    expect(pagaParaRenovar([], [], hoje)).toBeNull();
    expect(pagaParaRenovar([{ ...paga, periodicidade: 'MENSAL' }], [mensalidade], hoje)).toBeNull();
    expect(pagaParaRenovar([paga], [mensalidade], '2027-01-10')).toBeNull();
    expect(pagaParaRenovar([paga], [{ ...mensalidade, situacao: 'CANCELADA' }], hoje)).toBeNull();
    expect(pagaParaRenovar([paga], [{ ...mensalidade, tipo: 'AVULSA' }], hoje)).toBeNull();
    expect(pagaParaRenovar([paga], [{ ...mensalidade, contratacaoId: 'e9' }], hoje)).toBeNull();
  });
  it('renovar: só parcela única ativa cujo ciclo começou antes de hoje', () => {
    const unica = contratacao({ periodicidade: 'PARCELA_UNICA' });
    expect(podeRenovar(unica, '2027-01-11')).toBe(true);
    expect(podeRenovar(unica, '2027-01-10')).toBe(false);
    expect(podeRenovar(contratacao({}), '2027-01-11')).toBe(false);
    expect(podeRenovar({ ...unica, situacao: 'PAUSADA' }, '2027-01-11')).toBe(false);
    expect(podeRenovar({ ...unica, contrato: {} as ContratacaoResponse['contrato'] }, '2027-01-11')).toBe(false);
  });
});

describe('renovar e adiantar: antes e depois', () => {
  it('a renovação em linhas, marcando o que muda, com a cobrança nova e as abertas que continuam', () => {
    const t = renovacaoParaTela(renovacao);
    expect(t.termos.filter((l) => l.mudou)).toEqual([
      { rotulo: 'Valor', antes: 'R$\u00a0700,00', depois: 'R$\u00a0800,01', mudou: true },
      { rotulo: 'Início', antes: '10/12/2026', depois: '10/01/2027', mudou: true },
      { rotulo: 'Termina em', antes: '09/01/2027', depois: '09/02/2027', mudou: true },
    ]);
    expect(t.cobranca).toBe('R$\u00a0800,01, vence 10/01/2027');
    expect(t.abertas).toBe('1 cobrança em aberto (R$\u00a0700,00) continua como está.');
    expect(renovacaoParaTela({ ...renovacao, abertasQueContinuam: { quantidade: 2, valorCentavos: 5 } }).abertas)
      .toBe('2 cobranças em aberto (R$\u00a00,05) continuam como estão.');
    expect(renovacaoParaTela({ ...renovacao, abertasQueContinuam: { quantidade: 0, valorCentavos: 0 } }).abertas).toBeNull();
  });
  it('o adiantamento com as que já estão em aberto, as novas e os totais da API', () => {
    const t = adiantamentoParaTela(adiantamento);
    expect(t.novas).toEqual([
      { chave: '2027-02-10', competencia: '02/2027', parcela: 'R$\u00a0100,01, vence 10/02/2027' },
      { chave: '2027-03-10', competencia: '03/2027', parcela: 'R$\u00a0100,01, vence 10/03/2027' },
    ]);
    expect(t.jaEmAberto.map((l) => l.competencia)).toEqual(['01/2027']);
    expect(t.total).toBe('R$\u00a0200,02');
    expect(t.antes).toBe('1 em aberto, R$\u00a0100,01');
    expect(t.depois).toBe('3 em aberto, R$\u00a0300,03');
  });
  it('a confirmação leva o que a prévia mostrou', () => {
    expect(confirmacaoDoAdiantamento({ quantidade: 2, versao: 4 }, adiantamento)).toEqual({ quantidade: 2, versao: 4, primeiraCompetencia: '2027-02-10' });
    expect(confirmacaoDaRenovacao({ versao: 4 }, renovacao)).toEqual({ versao: 4, valorCentavos: 80_001 });
  });
});
