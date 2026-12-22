import type { ExibicaoValores } from '../api/tipos';
import { MODOS_DE_EXIBICAO, modoDaDieta, valoresVisiveis } from './exibicaoDosValores';

describe('valoresVisiveis', () => {
  it('COMPLETO mostra tudo', () => {
    expect(valoresVisiveis('COMPLETO')).toEqual({ kcal: true, macros: true, fibra: true });
  });
  it('SEM_KCAL esconde a kcal e mantém macros e fibra', () => {
    expect(valoresVisiveis('SEM_KCAL')).toEqual({ kcal: false, macros: true, fibra: true });
  });
  it('SO_QUANTIDADES esconde kcal, macros e fibra', () => {
    expect(valoresVisiveis('SO_QUANTIDADES')).toEqual({ kcal: false, macros: false, fibra: false });
  });
  it('ausente ou desconhecido vale como COMPLETO', () => {
    expect(valoresVisiveis(undefined)).toEqual({ kcal: true, macros: true, fibra: true });
    expect(valoresVisiveis(null)).toEqual({ kcal: true, macros: true, fibra: true });
    expect(valoresVisiveis('OUTRO' as ExibicaoValores)).toEqual({ kcal: true, macros: true, fibra: true });
  });
});

describe('modoDaDieta', () => {
  it('lê o modo do conteúdo; ausente, nulo ou desconhecido = COMPLETO', () => {
    expect(modoDaDieta({ exibicaoValores: 'SEM_KCAL' })).toBe('SEM_KCAL');
    expect(modoDaDieta({})).toBe('COMPLETO');
    expect(modoDaDieta(null)).toBe('COMPLETO');
    expect(modoDaDieta({ exibicaoValores: 'X' as ExibicaoValores })).toBe('COMPLETO');
  });
});

describe('MODOS_DE_EXIBICAO', () => {
  it('as três escolhas do editor, na ordem', () => {
    expect(MODOS_DE_EXIBICAO.map((m) => m.valor)).toEqual(['COMPLETO', 'SEM_KCAL', 'SO_QUANTIDADES']);
  });
  it('a linha de cada escolha diz o que o aluno e o PDF mostram (`valoresVisiveis`)', () => {
    for (const { valor, descricao } of MODOS_DE_EXIBICAO) {
      const v = valoresVisiveis(valor);
      const mostra = descricao.replace(/, sem kcal$/, '').toLowerCase();
      expect([valor, mostra.includes('kcal'), mostra.includes('macros'), mostra.includes('fibra')]).toEqual([valor, v.kcal, v.macros, v.fibra]);
    }
  });
});
