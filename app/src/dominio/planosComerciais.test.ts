import {
  chipsDoQueInclui, equivalenteMensalCentavos, ordenarPlanos, textoDoEquivalenteMensal, textoDoMinimoNaLista, textoDoValorDoPlano,
} from './planosComerciais';

describe('equivalente mensal', () => {
  it('divide pelo número de meses da periodicidade', () => {
    expect(textoDoEquivalenteMensal(299700, 'ANUAL')).toBe('≈ R$\u00a0249,75/mês');
    expect(textoDoEquivalenteMensal(120000, 'SEMESTRAL')).toBe('≈ R$\u00a0200,00/mês');
    expect(textoDoEquivalenteMensal(90000, 'TRIMESTRAL')).toBe('≈ R$\u00a0300,00/mês');
  });

  it('arredonda ao centavo quando a divisão não é exata', () => {
    expect(equivalenteMensalCentavos(99700, 'TRIMESTRAL')).toBe(33233);
    expect(textoDoEquivalenteMensal(99700, 'TRIMESTRAL')).toBe('≈ R$\u00a0332,33/mês');
    expect(equivalenteMensalCentavos(100, 'SEMESTRAL')).toBe(17);
  });

  it('mensal, parcela única e sem valor ficam com "—"', () => {
    expect(textoDoEquivalenteMensal(32000, 'MENSAL')).toBe('—');
    expect(textoDoEquivalenteMensal(1, 'PARCELA_UNICA')).toBe('—');
    expect(textoDoEquivalenteMensal(null, 'ANUAL')).toBe('—');
    expect(equivalenteMensalCentavos(32000, 'MENSAL')).toBeNull();
  });
});

describe('textos da lista', () => {
  it('valor com o período', () => {
    expect(textoDoValorDoPlano(32000, 'MENSAL')).toBe('R$\u00a0320,00 / mês');
    expect(textoDoValorDoPlano(299700, 'ANUAL')).toBe('R$\u00a02.997,00 / ano');
    expect(textoDoValorDoPlano(1, 'PARCELA_UNICA')).toBe('R$\u00a00,01 · parcela única');
    expect(textoDoValorDoPlano(90000, 'TRIMESTRAL')).toBe('R$\u00a0900,00 / trimestre');
  });

  it('tempo mínimo e o que inclui', () => {
    expect(textoDoMinimoNaLista({ tempoMinimoMeses: 12 })).toBe('12 meses');
    expect(textoDoMinimoNaLista({ tempoMinimoMeses: 1 })).toBe('1 mês');
    expect(textoDoMinimoNaLista({ tempoMinimoMeses: null })).toBe('Sem mínimo');
    expect(chipsDoQueInclui({ incluiTreino: true, incluiDieta: true })).toEqual(['Treino', 'Dieta']);
    expect(chipsDoQueInclui({ incluiTreino: false, incluiDieta: true })).toEqual(['Dieta']);
  });
});

describe('ordem da lista', () => {
  const plano = (nome: string, valorCentavos: number, periodicidade: 'MENSAL' | 'ANUAL' | 'PARCELA_UNICA', extra: { arquivado?: boolean; mostrarNaInscricao?: boolean } = {}) =>
    ({ nome, valorCentavos, periodicidade, arquivado: false, ...extra });

  it('na inscrição antes dos internos, cada grupo pelo equivalente mensal, arquivados no fim', () => {
    const lista = [
      plano('Interno caro', 50000, 'MENSAL', { mostrarNaInscricao: false }),
      plano('Anual', 299700, 'ANUAL'),
      plano('Mensal', 32000, 'MENSAL'),
      plano('Arquivado', 100, 'MENSAL', { arquivado: true }),
      plano('Free', 1, 'PARCELA_UNICA', { mostrarNaInscricao: false }),
    ];
    expect(ordenarPlanos(lista).map((p) => p.nome)).toEqual(['Anual', 'Mensal', 'Free', 'Interno caro', 'Arquivado']);
  });

  it('empate no valor fica pelo nome', () => {
    expect(ordenarPlanos([plano('B', 100, 'MENSAL'), plano('A', 100, 'MENSAL')]).map((p) => p.nome)).toEqual(['A', 'B']);
  });
});
