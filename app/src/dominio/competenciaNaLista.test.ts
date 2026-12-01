import { competenciaNaLista } from './competenciaNaLista';

describe('competência na lista de cobranças', () => {
  it('mensalidade e saída mostram o mês', () => {
    expect(competenciaNaLista({ tipo: 'MENSALIDADE', competencia: '2026-10-05', contratacaoId: 'k' })).toEqual({ texto: '10/2026', numerico: true });
    expect(competenciaNaLista({ tipo: 'SAIDA', competencia: '2026-10-19', contratacaoId: 'k' })).toEqual({ texto: '10/2026', numerico: true });
  });

  it('avulsa diz "Avulsa" no lugar do traço; a parcela do acordo fica com o traço (o selo é que diz "Acordo"); as do contrato fechado dizem "Contrato"', () => {
    expect(competenciaNaLista({ tipo: 'AVULSA', competencia: null, contratacaoId: null })).toEqual({ texto: 'Avulsa', numerico: false });
    expect(competenciaNaLista({ tipo: 'RENEGOCIACAO', competencia: null, contratacaoId: null })).toEqual({ texto: '—', numerico: false });
    expect(competenciaNaLista({ tipo: 'AVULSA', competencia: null, contratacaoId: 'k' }).texto).toBe('Contrato');
    expect(competenciaNaLista({ tipo: 'RENEGOCIACAO', competencia: null, contratacaoId: 'k' }).texto).toBe('Contrato');
  });

  it('mensalidade sem competência (o banco não deixa) cai no traço, sem inventar', () => {
    expect(competenciaNaLista({ tipo: 'MENSALIDADE', competencia: null, contratacaoId: 'k' })).toEqual({ texto: '—', numerico: false });
  });
});
