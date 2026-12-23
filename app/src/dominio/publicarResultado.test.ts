import { LIMITE_DO_TEXTO_PRONTO, resumoDoTreino, textoDoResultado } from './publicarResultado';

describe('textoDoResultado', () => {
  it('diz o treino e o resultado', () => {
    expect(textoDoResultado({ treino: 'Treino A', resultado: 'COMPLETA', recordes: 0 })).toBe('Treino concluído: Treino A, fiz tudo.');
    expect(textoDoResultado({ treino: 'Treino B', resultado: 'PARCIAL', recordes: 0 })).toBe('Treino concluído: Treino B, fiz em parte.');
    expect(textoDoResultado({ treino: 'Treino C', resultado: null, recordes: 0 })).toBe('Treino concluído: Treino C.');
  });

  it('conta os recordes do dia no singular e no plural', () => {
    expect(textoDoResultado({ treino: 'Treino A', resultado: 'COMPLETA', recordes: 1 })).toBe('Treino concluído: Treino A, fiz tudo. Bati 1 recorde pessoal hoje!');
    expect(textoDoResultado({ treino: 'Treino A', resultado: 'COMPLETA', recordes: 3 })).toBe('Treino concluído: Treino A, fiz tudo. Bati 3 recordes pessoais hoje!');
  });

  it('corta o nome longo para caber em 280 e nunca leva carga', () => {
    const texto = textoDoResultado({ treino: 'Peito '.repeat(80), resultado: 'PARCIAL', recordes: 2 });
    expect(texto.length).toBeLessThanOrEqual(LIMITE_DO_TEXTO_PRONTO);
    expect(texto).toContain('…, fiz em parte. Bati 2 recordes pessoais hoje!');
    expect(texto).not.toMatch(/kg|lb/);
  });

  it('nome vazio vira "treino do dia"', () => {
    expect(textoDoResultado({ treino: '  ', resultado: 'COMPLETA', recordes: 0 })).toBe('Treino concluído: treino do dia, fiz tudo.');
  });
});

describe('resumoDoTreino', () => {
  it('desfaz o texto pronto, com e sem recorde, inteiro e em parte', () => {
    for (const treino of ['Dia 3 - Upper', 'Treino A. Pernas', 'Peito, ombro e tríceps']) {
      for (const [resultado, parcial] of [['COMPLETA', false], ['PARCIAL', true]] as const) {
        for (const recordes of [0, 1, 5]) {
          expect(resumoDoTreino(textoDoResultado({ treino, resultado, recordes }))).toEqual({ treino, parcial, recordes, comentario: '' });
        }
      }
    }
    expect(resumoDoTreino(textoDoResultado({ treino: 'Treino C', resultado: null, recordes: 2 }))).toEqual({ treino: 'Treino C', parcial: false, recordes: 2, comentario: '' });
  });

  it('o que o aluno escreveu depois vira o comentário, em uma ou mais linhas', () => {
    expect(resumoDoTreino('Treino concluído: Dia 3 - Upper, fiz tudo. Bati 5 recordes pessoais hoje! Hoje rendeu.\nValeu!'))
      .toEqual({ treino: 'Dia 3 - Upper', parcial: false, recordes: 5, comentario: 'Hoje rendeu.\nValeu!' });
    expect(resumoDoTreino('Treino concluído: Dia 1, fiz em parte.\n\nFaltou tempo.')).toEqual({ treino: 'Dia 1', parcial: true, recordes: 0, comentario: 'Faltou tempo.' });
  });

  it('texto que não é o pronto fica como está', () => {
    for (const texto of ['', 'Bati 5 recordes pessoais hoje!', 'Olha só! Treino concluído: Dia 1, fiz tudo.', 'Treino concluído: Dia 1', 'Treino concluído: Dia 1, fiz tudo!']) {
      expect(resumoDoTreino(texto)).toBeNull();
    }
  });
});
