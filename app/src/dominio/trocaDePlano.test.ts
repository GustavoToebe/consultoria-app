import type { MudancaNaCobranca, TermosDaContratacao, TrocaDePlanoResponse } from '../api/financeiroTipos';
import { avisoDaPrimeiraDistante, EFEITOS_DA_TROCA, trocaParaTela } from './trocaDePlano';

const termos = (t: Partial<TermosDaContratacao>): TermosDaContratacao => ({
  planoComercialId: 'p1', planoNome: 'Só treino', periodicidade: 'MENSAL', valorCentavos: 10_001, diaVencimento: 5,
  minimoAte: null, incluiTreino: true, incluiDieta: false, ...t,
});
const mudanca = (m: Partial<MudancaNaCobranca>): MudancaNaCobranca => ({
  cobrancaId: 'c1', competencia: '2027-02-01', acao: 'REFEITA', motivo: null, valorAntesCentavos: 10_001, vencimentoAntes: '2027-02-05',
  valorDepoisCentavos: 19_999, vencimentoDepois: '2027-02-10', pagamentoGeradoDeixaDeValer: false, ...m,
});
const resposta = (cobrancas: MudancaNaCobranca[]): TrocaDePlanoResponse => ({
  contratacao: null,
  antes: termos({}),
  depois: termos({ planoComercialId: 'p2', planoNome: 'Treino + dieta', valorCentavos: 19_999, incluiDieta: true }),
  cobrancas,
});

describe('troca de plano: antes e depois', () => {
  it('termos em linhas, marcando o que muda', () => {
    const t = trocaParaTela(resposta([]));
    expect(t.termos.filter((l) => l.mudou)).toEqual([
      { rotulo: 'Plano', antes: 'Só treino', depois: 'Treino + dieta', mudou: true },
      { rotulo: 'Valor', antes: 'R$\u00a0100,01', depois: 'R$\u00a0199,99', mudou: true },
      { rotulo: 'Inclui dieta', antes: 'Não', depois: 'Sim', mudou: true },
    ]);
    expect(t.termos.map((l) => l.rotulo)).toEqual(['Plano', 'Periodicidade', 'Valor', 'Dia do vencimento', 'Tempo mínimo até', 'Inclui treino', 'Inclui dieta']);
    expect(t.termos[4]).toEqual({ rotulo: 'Tempo mínimo até', antes: '—', depois: '—', mudou: false });
  });
  it('cada cobrança com o antes, o depois e o que acontece com ela', () => {
    const t = trocaParaTela(resposta([
      mudanca({ pagamentoGeradoDeixaDeValer: true }),
      mudanca({ cobrancaId: 'c2', acao: 'CANCELADA', valorDepoisCentavos: null, vencimentoDepois: null }),
      mudanca({ cobrancaId: null, competencia: '2027-05-01', acao: 'CRIADA', valorAntesCentavos: null, vencimentoAntes: null }),
      mudanca({ cobrancaId: 'c3', acao: 'MANTIDA', motivo: 'COM_DESCONTO', valorDepoisCentavos: 10_001, vencimentoDepois: '2027-02-05' }),
    ]));
    expect(t.cobrancas[0]).toEqual({
      chave: 'c1', competencia: '02/2027', acao: 'Refeita', antes: 'R$\u00a0100,01, vence 05/02/2027', depois: 'R$\u00a0199,99, vence 10/02/2027',
      detalhe: 'O link antigo sai do app; se for pago, pode ir para Para conferir.',
    });
    expect([t.cobrancas[1].acao, t.cobrancas[1].depois]).toEqual(['Cancelada', '—']);
    expect([t.cobrancas[2].acao, t.cobrancas[2].antes, t.cobrancas[2].chave]).toEqual(['Nova', '—', 'nova-2027-05-01']);
    expect([t.cobrancas[3].acao, t.cobrancas[3].detalhe]).toEqual(['Não muda', 'Tem desconto.']);
  });
  it('avisa quando a primeira cobrança nova fica além de um período do plano novo', () => {
    const nova = (competencia: string) => mudanca({ cobrancaId: null, acao: 'CRIADA', competencia, vencimentoDepois: competencia });
    const mantida = mudanca({ acao: 'MANTIDA', motivo: 'CICLO_EM_CURSO', competencia: '2027-01-05' });
    expect(avisoDaPrimeiraDistante(resposta([mantida, nova('2028-01-05'), nova('2028-02-05')]), '2027-01-10')).toEqual({
      titulo: 'A primeira cobrança do plano novo será em 01/2028',
      texto: 'Ela vence em 05/01/2028. Até lá, nenhuma cobrança do plano novo é criada.',
    });
    // Um período exato ainda é o caso comum; um dia além, não. O período é o do plano novo.
    expect(avisoDaPrimeiraDistante(resposta([nova('2027-02-10')]), '2027-01-10')).toBeNull();
    expect(avisoDaPrimeiraDistante(resposta([nova('2027-02-11')]), '2027-01-10')).not.toBeNull();
    expect(avisoDaPrimeiraDistante({ ...resposta([nova('2027-04-10')]), depois: termos({ periodicidade: 'TRIMESTRAL' }) }, '2027-01-10')).toBeNull();
    expect(avisoDaPrimeiraDistante(resposta([mantida]), '2027-01-10')).toBeNull();
    expect(avisoDaPrimeiraDistante(resposta([]), '2027-01-10')).toBeNull();
  });
  it('as opções de efeito', () => {
    expect(EFEITOS_DA_TROCA.map((e) => e.valor)).toEqual(['PROXIMO_CICLO', 'IMEDIATO']);
  });
});
