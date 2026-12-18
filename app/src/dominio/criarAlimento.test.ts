import { kcalDivergeDosMacros, motivoParaSalvar, valoresDoAlimento, type CamposDoAlimento } from './criarAlimento';

const campos = (parcial: Partial<CamposDoAlimento> = {}): CamposDoAlimento => ({
  nome: 'Granola fictícia', base: 'cem', porcao: null, pesoDaUnidade: null,
  kcal: null, proteina: null, carboidrato: null, gordura: null, fibra: null, medida: { nome: '', gramas: null }, ...parcial,
});

describe('motivoParaSalvar', () => {
  it('mínimo: nome, base e calorias', () => {
    expect(motivoParaSalvar(campos())).toBe('Falta: calorias');
    expect(motivoParaSalvar(campos({ nome: ' ', kcal: 120 }))).toBe('Falta: nome');
    expect(motivoParaSalvar(campos({ kcal: 120 }))).toBeNull();
  });

  it('os três macros valem pelas calorias; dois não', () => {
    expect(motivoParaSalvar(campos({ proteina: 10, carboidrato: 60 }))).toBe('Falta: calorias');
    expect(motivoParaSalvar(campos({ proteina: 10, carboidrato: 60, gordura: 5 }))).toBeNull();
  });

  it('porção da embalagem e unidade exigem o peso', () => {
    expect(motivoParaSalvar(campos({ base: 'porcao', kcal: 120 }))).toBe('Falta: peso da porção');
    expect(motivoParaSalvar(campos({ base: 'porcao', porcao: 0, kcal: 120 }))).toBe('Confira: peso da porção');
    expect(motivoParaSalvar(campos({ base: 'unidade', kcal: 70 }))).toBe('Falta: peso da unidade');
    expect(motivoParaSalvar(campos({ base: 'unidade', pesoDaUnidade: 50, kcal: 70 }))).toBeNull();
    // O item manual traz a base dele: não pede peso.
    expect(motivoParaSalvar(campos({ base: 'unidade', kcal: 70 }), { quantidade: 2, unidade: 'un' })).toBeNull();
    expect(motivoParaSalvar(campos({ kcal: 70 }), { quantidade: null, unidade: 'g' })).toBe('Falta: quantidade do item');
  });

  it('número inválido ou fora da faixa', () => {
    expect(motivoParaSalvar(campos({ kcal: 120, proteina: undefined }))).toBe('Confira: proteína');
    expect(motivoParaSalvar(campos({ kcal: -1 }))).toBe('Confira: calorias');
    expect(motivoParaSalvar(campos({ kcal: 120, fibra: 100000 }))).toBe('Confira: fibra');
    // Convertido para 100 g passa do teto da API.
    expect(motivoParaSalvar(campos({ base: 'porcao', porcao: 0.1, kcal: 500 }))).toBe('Confira: calorias');
  });

  it('medida caseira pela metade', () => {
    expect(motivoParaSalvar(campos({ kcal: 120, medida: { nome: 'colher de sopa', gramas: null } }))).toBe('Falta: peso da medida');
    expect(motivoParaSalvar(campos({ kcal: 120, medida: { nome: '', gramas: 15 } }))).toBe('Falta: nome da medida');
    expect(motivoParaSalvar(campos({ kcal: 120, medida: { nome: 'pote', gramas: 10000 } }))).toBe('Confira: peso da medida');
    // Na unidade a medida não vale (some da tela): não trava.
    expect(motivoParaSalvar(campos({ base: 'unidade', pesoDaUnidade: 50, kcal: 70, medida: { nome: 'x', gramas: null } }))).toBeNull();
  });
});

describe('valoresDoAlimento', () => {
  it('porção da embalagem vira 100 g, em 2 casas', () => {
    const v = valoresDoAlimento(campos({ base: 'porcao', porcao: 40, kcal: 235.2, proteina: 3, carboidrato: 28.7, gordura: 11.3, fibra: 1 }));
    expect(v).toMatchObject({ baseQuantidade: 100, baseUnidade: 'g', kcal: 588, proteina: 7.5, carboidrato: 71.75, gordura: 28.25, fibra: 2.5, gramasPorUnidade: null });
    expect(valoresDoAlimento(campos({ base: 'porcao', porcao: 30, kcal: 100 })).kcal).toBe(333.33);
  });

  it('por 100 g fica como digitado; vazio continua nulo', () => {
    expect(valoresDoAlimento(campos({ kcal: 52 }))).toMatchObject({ baseQuantidade: 100, baseUnidade: 'g', kcal: 52, proteina: null, fibra: null });
  });

  it('unidade grava por 1 un com o peso', () => {
    expect(valoresDoAlimento(campos({ base: 'unidade', pesoDaUnidade: 50, kcal: 70 }))).toMatchObject({ baseQuantidade: 1, baseUnidade: 'un', kcal: 70, gramasPorUnidade: 50, medidasCaseiras: [] });
  });

  it('calorias vazias vão pela conta dos macros (4/4/9), convertida', () => {
    expect(valoresDoAlimento(campos({ proteina: 10, carboidrato: 20, gordura: 5 })).kcal).toBe(165);
    expect(valoresDoAlimento(campos({ base: 'porcao', porcao: 50, proteina: 10, carboidrato: 20, gordura: 5 })).kcal).toBe(330);
  });

  it('medida caseira e item manual', () => {
    expect(valoresDoAlimento(campos({ kcal: 120, medida: { nome: ' colher de sopa ', gramas: 15 } })).medidasCaseiras).toEqual([{ nome: 'colher de sopa', quantidade: 15 }]);
    expect(valoresDoAlimento(campos({ kcal: 192 }), { quantidade: 150, unidade: 'g' })).toMatchObject({ baseQuantidade: 150, baseUnidade: 'g', kcal: 192 });
  });
});

describe('kcalDivergeDosMacros', () => {
  it('só avisa diferença grande (mais de 10 kcal e de 15%)', () => {
    expect(kcalDivergeDosMacros(campos({ kcal: 85, proteina: 1, carboidrato: 10, gordura: 0 }))).toBe(true);
    expect(kcalDivergeDosMacros(campos({ kcal: 170, proteina: 10, carboidrato: 20, gordura: 5 }))).toBe(false);
    expect(kcalDivergeDosMacros(campos({ kcal: 8, proteina: 0, carboidrato: 0, gordura: 0 }))).toBe(false);
    expect(kcalDivergeDosMacros(campos({ kcal: 120, proteina: 10 }))).toBe(false);
  });
});
