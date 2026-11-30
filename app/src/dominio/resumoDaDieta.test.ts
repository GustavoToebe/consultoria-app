import type { ConteudoDieta, VariacaoDaDieta } from '../api/tipos';
import { resumoDaConfiguracaoDaDieta } from './resumoDaDieta';

const VAZIA: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, suplementacao: [], ergogenicos: null, aguaLitros: null,
  refeicoes: [], variacoes: [],
};
const variacao = (uid: string, dias: number[]): VariacaoDaDieta => ({ uid, rotulo: uid, dias, refeicoes: [] });

describe('resumoDaConfiguracaoDaDieta', () => {
  it('sem variação e sem água: a mesma dieta e "Água —", nunca zero', () => {
    expect(resumoDaConfiguracaoDaDieta(VAZIA)).toBe('Mesma dieta todos os dias · Água —');
  });

  it('água em litros com vírgula e uma casa no máximo', () => {
    expect(resumoDaConfiguracaoDaDieta({ ...VAZIA, aguaLitros: 2.5 })).toBe('Mesma dieta todos os dias · Água 2,5 L');
    expect(resumoDaConfiguracaoDaDieta({ ...VAZIA, aguaLitros: 3 })).toBe('Mesma dieta todos os dias · Água 3 L');
  });

  it('com variações: a contagem e, se sobra dia, quais ficam sem dieta', () => {
    const cobre = { ...VAZIA, variacoes: [variacao('a', [1, 3, 5]), variacao('b', [2, 4, 6, 7])] };
    expect(resumoDaConfiguracaoDaDieta(cobre)).toBe('2 variações por dia · Água —');
    const descobre = { ...VAZIA, aguaLitros: 2, variacoes: [variacao('a', [1, 3, 5]), variacao('b', [2, 4])] };
    expect(resumoDaConfiguracaoDaDieta(descobre)).toBe('2 variações por dia · Sáb e Dom sem dieta · Água 2 L');
    expect(resumoDaConfiguracaoDaDieta({ ...VAZIA, variacoes: [variacao('a', [1, 2, 3, 4, 5, 6, 7])] })).toBe('1 variação por dia · Água —');
  });
});
