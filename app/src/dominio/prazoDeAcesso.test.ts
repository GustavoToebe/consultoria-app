import { linhasDaOferta, linhasDoAcesso, prazoVenceu, previaDoPrazo } from './prazoDeAcesso';

describe('prazo de acesso', () => {
  it('o último dia é inclusivo', () => {
    expect(prazoVenceu('2026-12-24', '2026-12-24')).toBe(false);
    expect(prazoVenceu('2026-12-23', '2026-12-24')).toBe(true);
    expect(prazoVenceu(null, '2026-12-24')).toBe(false);
  });

  it('separa como paga, até quando acessa e quando renovar, sem financeiro para quem não vê', () => {
    expect(linhasDoAcesso({ motivoBloqueio: null, ate: '2026-12-31', origem: 'TESTE', contrato: null, financeiroVisivel: true }))
      .toEqual({ comoPaga: 'Teste, sem cobrança', ateQuando: '31/12/2026, inclusive (teste)', quandoRenovar: '31/12/2026' });
    expect(linhasDoAcesso({ motivoBloqueio: null, ate: null, origem: null, contrato: null, financeiroVisivel: false }))
      .toEqual({ comoPaga: null, ateQuando: 'Sem data para terminar', quandoRenovar: '—' });
    expect(linhasDoAcesso({
      motivoBloqueio: null, ate: null, origem: null, financeiroVisivel: true,
      contrato: { plano: 'Mensal', modo: 'Recorrente mensal', renovaEm: '2027-01-24', recorrente: true },
    }).quandoRenovar).toBe('24/01/2027');
  });

  it('a prévia diz o que muda e o que continua valendo', () => {
    const livre = { motivoBloqueio: null, contrato: null };
    expect(previaDoPrazo('2026-12-23', '2026-12-24', livre)).toContain('fecha assim que você salvar');
    expect(previaDoPrazo('2026-12-30', '2026-12-24', livre)).toBe('O aluno acessa até 30/12/2026, inclusive. Nada é cobrado nem muda no financeiro.');
    expect(previaDoPrazo(null, '2026-12-24', { motivoBloqueio: 'ATRASO', contrato: null })).toContain('pausado por atraso. Isso continua valendo.');
  });

  it('a oferta mostra valor, teste, primeira cobrança e fim das inscrições', () => {
    const linhas = linhasDaOferta({
      categoria: null, descricao: null, diasDeTeste: 7, validaAte: '2027-01-10', temTreino: true, temAnamnese: false,
      plano: { id: '1', nome: 'Mensal', periodicidade: 'MENSAL', valorCentavos: 15000 },
    });
    expect(linhas[0]).toMatch(/^Plano Mensal: R\$\s150,00 por mês$/);
    expect(linhas).toContain('Nada é cobrado agora. A primeira cobrança é combinada com o treinador depois do teste.');
    expect(linhas[linhas.length - 1]).toBe('Inscrições até 10/01/2027.');
  });
});
