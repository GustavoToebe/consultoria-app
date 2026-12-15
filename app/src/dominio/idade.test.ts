import { idadeEmAnos, textoDaIdade } from './idade';

describe('idadeEmAnos', () => {
  it('conta só aniversários já feitos', () => {
    expect(idadeEmAnos('2002-06-10', '2026-06-09')).toBe(23);
    expect(idadeEmAnos('2002-06-10', '2026-06-10')).toBe(24);
    expect(idadeEmAnos('2002-06-10', '2026-12-31')).toBe(24);
  });
  it('29/02 faz aniversário no dia 1º de março do ano não bissexto', () => {
    expect(idadeEmAnos('2004-02-29', '2027-02-28')).toBe(22);
    expect(idadeEmAnos('2004-02-29', '2027-03-01')).toBe(23);
  });
  it('sem data, data mal formada ou no futuro: nula', () => {
    expect(idadeEmAnos(null, '2026-01-01')).toBeNull();
    expect(idadeEmAnos('10/06/2002', '2026-01-01')).toBeNull();
    expect(idadeEmAnos('2027-01-01', '2026-01-01')).toBeNull();
  });
  it('nasceu hoje: 0 anos', () => expect(idadeEmAnos('2026-01-01', '2026-01-01')).toBe(0));
  it('texto', () => { expect(textoDaIdade(1)).toBe('1 ano'); expect(textoDaIdade(24)).toBe('24 anos'); expect(textoDaIdade(0)).toBe('0 anos'); });
});
