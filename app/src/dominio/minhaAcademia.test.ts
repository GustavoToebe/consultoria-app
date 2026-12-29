import { academiaDoFormulario, comAnilhasDaAcademia, errosDaAcademia, formularioDaAcademia } from './minhaAcademia';

describe('formulário da Minha academia', () => {
  it('sem academia começa com as anilhas sugeridas; com academia, volta ao que foi salvo', () => {
    expect(formularioDaAcademia(null)).toEqual({ anilhas: [20, 10, 5, 2.5], passo: null, maximo: null, auxiliares: [], halterMenor: null, halterMaior: null, halterPasso: null });
    const salva = { anilhasKg: [20, 10], pilha: { passoKg: 5, maximoKg: 100, auxiliaresKg: [1, 2.5] }, halteresKg: [2, 4, 6] };
    const f = formularioDaAcademia(salva);
    expect(f).toMatchObject({ anilhas: [20, 10], passo: 5, maximo: 100, auxiliares: [1, 2.5], halterMenor: 2, halterMaior: 6, halterPasso: 2 });
    expect(academiaDoFormulario(f)).toEqual(salva);
  });

  it('erros: peso fora da regra, máximo sem passo e halteres incompletos', () => {
    const base = formularioDaAcademia(null);
    expect(errosDaAcademia(base)).toEqual({});
    expect(errosDaAcademia({ ...base, passo: 0 }).passo).toMatch(/0,01 a 1.000 kg/);
    expect(errosDaAcademia({ ...base, maximo: 100 }).passo).toMatch(/passo da pilha/);
    expect(errosDaAcademia({ ...base, halterMenor: 2 }).halteres).toMatch(/menor, o maior/);
    expect(errosDaAcademia({ ...base, halterMenor: 2, halterMaior: 40, halterPasso: 2 })).toEqual({});
  });

  it('desmarcar tudo tira a academia', () => {
    expect(academiaDoFormulario({ ...formularioDaAcademia(null), anilhas: [] })).toBeNull();
  });

  it('"Minhas anilhas" troca só as anilhas: pilha e halteres ficam', () => {
    const salva = { anilhasKg: [20, 10], pilha: { passoKg: 5, maximoKg: 100, auxiliaresKg: [1] }, halteresKg: [2, 4] };
    expect(comAnilhasDaAcademia(salva, [25, 15])).toEqual({ ...salva, anilhasKg: [25, 15] });
    expect(comAnilhasDaAcademia(null, [20, 5])).toEqual({ anilhasKg: [20, 5], pilha: { passoKg: null, maximoKg: null, auxiliaresKg: [] }, halteresKg: [] });
  });
});
