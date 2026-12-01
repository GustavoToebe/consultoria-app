import { cabeNaCaixinha, capsulasPorExtenso, doseNaTela, LIMITE_DA_CAIXINHA, leituraDoComplemento, padronizarUnidades, separarDose } from './doseDoSuplemento';

describe('separarDose', () => {
  it('separa os dois exemplos do treinador', () => {
    expect(separarDose('10.000 ui (2 caps de 5.000 ui)')).toEqual({ principal: '10.000 ui', detalhe: '2 caps de 5.000 ui' });
    expect(separarDose('1 g (2 caps de 500 mg)')).toEqual({ principal: '1 g', detalhe: '2 caps de 500 mg' });
  });

  it('sem parênteses, tudo é dose', () => {
    expect(separarDose('5 mg')).toEqual({ principal: '5 mg', detalhe: null });
    expect(separarDose('  1 scoop  ')).toEqual({ principal: '1 scoop', detalhe: null });
  });

  it('parênteses desbalanceados: tudo é dose', () => {
    expect(separarDose('1 g (2 caps')).toEqual({ principal: '1 g (2 caps', detalhe: null });
    expect(separarDose('1 g 2 caps)')).toEqual({ principal: '1 g 2 caps)', detalhe: null });
    expect(separarDose('1 g ((2 caps)')).toEqual({ principal: '1 g ((2 caps)', detalhe: null });
    expect(separarDose('1 g) (2 caps')).toEqual({ principal: '1 g) (2 caps', detalhe: null });
  });

  it('vários parênteses: só o par que fecha o texto vira detalhe', () => {
    expect(separarDose('1 g (manhã) (2 caps)')).toEqual({ principal: '1 g (manhã)', detalhe: '2 caps' });
    expect(separarDose('1 g (2 caps (500 mg))')).toEqual({ principal: '1 g', detalhe: '2 caps (500 mg)' });
    // O parêntese não está no fim: fica tudo na dose.
    expect(separarDose('1 g (2 caps) ao dia')).toEqual({ principal: '1 g (2 caps) ao dia', detalhe: null });
    expect(separarDose('1 g (2 caps).')).toEqual({ principal: '1 g (2 caps).', detalhe: null });
  });

  it('texto vazio ou nulo', () => {
    expect(separarDose('')).toEqual({ principal: '', detalhe: null });
    expect(separarDose('   ')).toEqual({ principal: '', detalhe: null });
    expect(separarDose(null)).toEqual({ principal: '', detalhe: null });
    expect(separarDose(undefined)).toEqual({ principal: '', detalhe: null });
  });

  it('só parênteses ou parêntese vazio: tudo é dose (a dose principal nunca fica vazia)', () => {
    expect(separarDose('(2 caps)')).toEqual({ principal: '(2 caps)', detalhe: null });
    expect(separarDose('1 g ()')).toEqual({ principal: '1 g ()', detalhe: null });
    expect(separarDose('()')).toEqual({ principal: '()', detalhe: null });
  });

  it('texto longo', () => {
    const longo = '1 comprimido em jejum, meia hora antes do café da manhã, todos os dias da semana';
    expect(separarDose(longo)).toEqual({ principal: longo, detalhe: null });
    expect(separarDose(`${longo} (com bastante água, longe do café e do leite)`)).toEqual({ principal: longo, detalhe: 'com bastante água, longe do café e do leite' });
  });
});

describe('padronizarUnidades', () => {
  it('"ui" em qualquer caixa vira "UI", só como palavra inteira', () => {
    expect(padronizarUnidades('5.000 ui')).toBe('5.000 UI');
    expect(padronizarUnidades('5.000 Ui e 2 uI')).toBe('5.000 UI e 2 UI');
    expect(padronizarUnidades('10.000 UI')).toBe('10.000 UI');
    expect(padronizarUnidades('5.000ui')).toBe('5.000UI'); // colado ao número também (o `espacarUnidades` põe o espaço)
    expect(padronizarUnidades('D3ui')).toBe('D3UI');
    expect(padronizarUnidades('cuidado, suíno, ruim')).toBe('cuidado, suíno, ruim');
  });

  it('mg, g, mcg e ml ficam; números com ponto ou vírgula intactos', () => {
    expect(padronizarUnidades('1,5 g, 500 mg, 200 mcg, 10 ml, 1.000,50 g')).toBe('1,5 g, 500 mg, 200 mcg, 10 ml, 1.000,50 g');
  });
});

describe('capsulasPorExtenso', () => {
  it('caps e cap por extenso, no singular só com 1', () => {
    expect(capsulasPorExtenso('2 caps de 5.000 UI')).toBe('2 cápsulas de 5.000 UI');
    expect(capsulasPorExtenso('1 caps')).toBe('1 cápsula');
    expect(capsulasPorExtenso('1 cap')).toBe('1 cápsula');
    expect(capsulasPorExtenso('11 caps')).toBe('11 cápsulas');
    expect(capsulasPorExtenso('21 cap')).toBe('21 cápsulas');
    expect(capsulasPorExtenso('1,5 cap')).toBe('1,5 cápsulas');
    expect(capsulasPorExtenso('caps')).toBe('cápsulas');
    expect(capsulasPorExtenso('Caps antes do treino')).toBe('Cápsulas antes do treino');
  });

  it('só palavra inteira: capsula, capacete e cápsula ficam', () => {
    expect(capsulasPorExtenso('1 capsula, capacete, 2 cápsulas, escaps')).toBe('1 capsula, capacete, 2 cápsulas, escaps');
  });
});

describe('doseNaTela', () => {
  it('os dois exemplos: principal curta com "UI" e o detalhe por extenso', () => {
    expect(doseNaTela('10.000 ui (2 caps de 5.000 ui)')).toEqual({ principal: '10.000 UI', detalhe: '2 cápsulas de 5.000 UI' });
    expect(doseNaTela('1 g (2 caps de 500 mg)')).toEqual({ principal: '1 g', detalhe: '2 cápsulas de 500 mg' });
  });

  it('separa número e unidade colados; "caps" fica abreviado na principal', () => {
    expect(doseNaTela('10.000ui(2caps de 5.000ui)')).toEqual({ principal: '10.000 UI', detalhe: '2 cápsulas de 5.000 UI' });
    expect(doseNaTela('2caps')).toEqual({ principal: '2 caps', detalhe: null });
    expect(doseNaTela('1 scoop (30g)')).toEqual({ principal: '1 scoop', detalhe: '30 g' });
  });

  it('vazia', () => {
    expect(doseNaTela(null)).toEqual({ principal: '', detalhe: null });
  });
});

describe('cabeNaCaixinha', () => {
  it('dose curta e vazia vão na caixinha; frase longa não', () => {
    expect(cabeNaCaixinha('10.000 UI')).toBe(true);
    expect(cabeNaCaixinha('')).toBe(true);
    expect(cabeNaCaixinha('x'.repeat(LIMITE_DA_CAIXINHA))).toBe(true);
    expect(cabeNaCaixinha('x'.repeat(LIMITE_DA_CAIXINHA + 1))).toBe(false);
    expect(cabeNaCaixinha(doseNaTela('1 comprimido em jejum, meia hora antes do café da manhã').principal)).toBe(false);
  });
});

describe('leituraDoComplemento', () => {
  it('nome, dose e detalhe numa frase só', () => {
    expect(leituraDoComplemento('Vitamina D3', doseNaTela('10.000 ui (2 caps de 5.000 ui)'))).toBe('Vitamina D3, dose 10.000 UI, 2 cápsulas de 5.000 UI');
    expect(leituraDoComplemento('Creatina', doseNaTela('5 g'))).toBe('Creatina, dose 5 g');
    expect(leituraDoComplemento('Item', doseNaTela(''))).toBe('Item, dose não informada');
    expect(leituraDoComplemento(' ', doseNaTela('5 g'))).toBe('Sem nome, dose 5 g');
  });
});
