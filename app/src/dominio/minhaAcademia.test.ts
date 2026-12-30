import { academiaDoFormulario, comAnilhasDaAcademia, errosDaAcademia, formularioDaAcademia, textoDosHalteres, textoDosPesos } from './minhaAcademia';

describe('formulário da Minha academia', () => {
  it('sem academia começa com as anilhas sugeridas; com academia, volta ao que foi salvo', () => {
    expect(formularioDaAcademia(null)).toEqual({ anilhas: [20, 10, 5, 2.5], auxiliares: [], halterMenor: null, halterMaior: null, halterPasso: null });
    const salva = { anilhasKg: [20, 10], pilha: { auxiliaresKg: [1, 2.5] }, halteresKg: [2, 4, 6] };
    const f = formularioDaAcademia(salva);
    expect(f).toMatchObject({ anilhas: [20, 10], auxiliares: [1, 2.5], halterMenor: 2, halterMaior: 6, halterPasso: 2 });
    expect(academiaDoFormulario(f)).toEqual(salva);
  });

  it('erros: halteres incompletos', () => {
    const base = formularioDaAcademia(null);
    expect(errosDaAcademia(base)).toEqual({});
    expect(errosDaAcademia({ ...base, halterMenor: 2 }).halteres).toMatch(/menor, o maior/);
    expect(errosDaAcademia({ ...base, halterMenor: 2, halterMaior: 40, halterPasso: 2 })).toEqual({});
  });

  it('desmarcar tudo tira a academia', () => {
    expect(academiaDoFormulario({ ...formularioDaAcademia(null), anilhas: [] })).toBeNull();
  });

  it('os resumos das linhas', () => {
    expect(textoDosPesos([20, 10, 5, 2.5])).toBe('20, 10, 5 e 2,5 kg');
    expect(textoDosPesos([])).toBe('Nenhuma informada');
    expect(textoDosHalteres([2, 4, 6])).toBe('De 2 a 6 kg, de 2 em 2');
    expect(textoDosHalteres([2, 5, 6])).toBe('2, 5 e 6 kg');
  });

  it('"Minhas anilhas" troca só as anilhas: pesos soltos e halteres ficam', () => {
    const salva = { anilhasKg: [20, 10], pilha: { auxiliaresKg: [1] }, halteresKg: [2, 4] };
    expect(comAnilhasDaAcademia(salva, [25, 15])).toEqual({ ...salva, anilhasKg: [25, 15] });
    expect(comAnilhasDaAcademia(null, [20, 5])).toEqual({ anilhasKg: [20, 5], pilha: { auxiliaresKg: [] }, halteresKg: [] });
  });
});
