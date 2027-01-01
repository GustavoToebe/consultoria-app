import { abaAoAbrir, ABAS_DO_FINANCEIRO } from './abasDoFinanceiro';

describe('abaAoAbrir', () => {
  const base = { pedida: undefined, meus: false, ultima: null, permitidas: ABAS_DO_FINANCEIRO };

  it('sem link abre a última usada; na primeira vez, a Visão geral', () => {
    expect(abaAoAbrir(base)).toBe('visao');
    expect(abaAoAbrir({ ...base, ultima: 'cobrancas' })).toBe('cobrancas');
  });

  it('o link com aba manda, e o que não existe não vira a última', () => {
    expect(abaAoAbrir({ ...base, pedida: 'planos', ultima: 'cobrancas' })).toBe('planos');
    expect(abaAoAbrir({ ...base, pedida: 'inventada', ultima: 'cobrancas' })).toBe('visao');
  });

  it('o "meus" do Início é da Visão geral, e a aba que a pessoa perdeu também cai nela', () => {
    expect(abaAoAbrir({ ...base, meus: true, ultima: 'cobrancas' })).toBe('visao');
    expect(abaAoAbrir({ ...base, ultima: 'lancamentos', permitidas: ['visao', 'cobrancas'] })).toBe('visao');
  });
});
