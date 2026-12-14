import type { ExibicaoValores } from '../api/tipos';
import { avisoDoModoNoEditor, MODOS_DE_EXIBICAO, modoDaDieta, valoresVisiveis } from './exibicaoDosValores';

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

describe('avisoDoModoNoEditor', () => {
  it('só avisa quando o aluno não vê tudo', () => {
    expect(avisoDoModoNoEditor('COMPLETO')).toBeNull();
    expect(avisoDoModoNoEditor(undefined)).toBeNull();
    expect(avisoDoModoNoEditor('SEM_KCAL')).toBe('Aluno vê sem kcal');
    expect(avisoDoModoNoEditor('SO_QUANTIDADES')).toBe('Aluno vê só quantidades');
  });
  it('as três escolhas do editor, na ordem', () => {
    expect(MODOS_DE_EXIBICAO.map((m) => m.valor)).toEqual(['COMPLETO', 'SEM_KCAL', 'SO_QUANTIDADES']);
  });
});
