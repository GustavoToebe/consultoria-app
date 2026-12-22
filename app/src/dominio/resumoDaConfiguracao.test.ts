import type { ConteudoDieta, VariacaoDaDieta } from '../api/tipos';
import { resumoDaDieta, resumoDaMobilidade, resumoDoTreino, sugestoesDeObjetivo } from './resumoDaConfiguracao';

const VAZIA: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, suplementacao: [], ergogenicos: null, aguaLitros: null,
  refeicoes: [], variacoes: [],
};
const variacao = (uid: string, dias: number[]): VariacaoDaDieta => ({ uid, rotulo: uid, dias, refeicoes: [] });
const textos = (c: ConteudoDieta) => resumoDaDieta(c).map((x) => x.texto);

describe('resumoDaDieta', () => {
  it('vazia: só o que o aluno vê e a semana; sem água e sem objetivo não há chip deles', () => {
    expect(resumoDaDieta(VAZIA)).toEqual([{ tipo: 'aluno', texto: 'Tudo', nome: 'O que o aluno vê: tudo' }, { tipo: 'semana', texto: 'Mesma dieta todos os dias' }]);
  });

  it('objetivo, água com vírgula e até duas casas, e o modo escolhido', () => {
    expect(textos({ ...VAZIA, objetivo: ' Emagrecer ', aguaLitros: 2.25, exibicaoValores: 'SEM_KCAL' }))
      .toEqual(['Emagrecer', '2,25 L', 'Sem kcal', 'Mesma dieta todos os dias']);
    expect(resumoDaDieta({ ...VAZIA, aguaLitros: 5 })[0]).toEqual({ tipo: 'agua', texto: '5 L', nome: 'Água por dia: 5 L' });
  });

  it('objetivo longo é cortado no chip', () => {
    const chip = textos({ ...VAZIA, objetivo: 'Ganho de massa com pouca gordura e boa recuperação entre os treinos' })[0];
    expect(chip.length).toBeLessThanOrEqual(40);
    expect(chip.endsWith('…')).toBe(true);
  });

  it('com variações: a contagem e, se sobra dia, quais ficam sem dieta', () => {
    expect(textos({ ...VAZIA, variacoes: [variacao('a', [1, 3, 5]), variacao('b', [2, 4, 6, 7])] }).slice(1)).toEqual(['2 variações por dia']);
    expect(textos({ ...VAZIA, variacoes: [variacao('a', [1, 3, 5]), variacao('b', [2, 4])] }).slice(1)).toEqual(['2 variações por dia', 'Sáb e Dom sem dieta']);
    expect(textos({ ...VAZIA, variacoes: [variacao('a', [1, 2, 3, 4, 5, 6, 7])] }).slice(1)).toEqual(['1 variação por dia']);
  });
});

describe('treino e mobilidade', () => {
  it('treino: objetivo e metodologia; a falta dela aparece, menos no Simples', () => {
    const c = { objetivo: 'Hipertrofia', metodologia: { nome: 'Padrão' } } as never;
    expect(resumoDoTreino(c).map((x) => x.texto)).toEqual(['Hipertrofia', 'Metodologia: Padrão']);
    expect(resumoDoTreino(c, true).map((x) => x.texto)).toEqual(['Hipertrofia']);
    expect(resumoDoTreino({ objetivo: null, metodologia: null }).map((x) => x.texto)).toEqual(['Sem metodologia']);
  });

  it('mobilidade: com ou sem orientações', () => {
    expect(resumoDaMobilidade('  ')[0].texto).toBe('Sem orientações');
    expect(resumoDaMobilidade('Leia antes')[0].texto).toBe('Com orientações');
  });
});

describe('sugestoesDeObjetivo', () => {
  const usados = ['Emagrecimento', 'Ganho de massa', 'Manutenção', 'Performance', 'Recomposição'];
  it('vazio mostra os primeiros; digitado filtra sem acento nem caixa; o igual não se repete', () => {
    expect(sugestoesDeObjetivo(usados, null)).toEqual(usados.slice(0, 4));
    expect(sugestoesDeObjetivo(usados, 'MANUTENCAO')).toEqual([]);
    expect(sugestoesDeObjetivo(usados, 'manu')).toEqual(['Manutenção']);
    expect(sugestoesDeObjetivo([], 'x')).toEqual([]);
  });
});
