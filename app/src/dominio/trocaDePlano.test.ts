import type { MudancaNaCobranca, TermosDaContratacao, TrocaDePlanoResponse } from '../api/financeiroTipos';
import { EFEITOS_DA_TROCA, trocaParaTela } from './trocaDePlano';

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
  it('as opções de efeito', () => {
    expect(EFEITOS_DA_TROCA.map((e) => e.valor)).toEqual(['PROXIMO_CICLO', 'IMEDIATO']);
  });
});
