import { resumoDoResultado } from './resumoDoResultado';

const zero = { novos: 0, atualizados: 0, ignorados: 0, comErro: 0 };

describe('resumoDoResultado', () => {
  it('diz só o que aconteceu, no singular e no plural', () => {
    expect(resumoDoResultado('alunos', { ...zero, atualizados: 1 })).toBe('1 aluno atualizado.');
    expect(resumoDoResultado('alunos', { novos: 2, atualizados: 0, ignorados: 3, comErro: 1 })).toBe('2 alunos novos, 3 alunos já existiam, 1 linha com erro.');
    expect(resumoDoResultado('exercicios', { novos: 1, atualizados: 4, ignorados: 1, comErro: 2 })).toBe('1 exercício novo, 4 exercícios atualizados, 1 exercício já existia, 2 linhas com erro.');
    expect(resumoDoResultado('pesos', { ...zero, novos: 1 })).toBe('1 registro de peso novo.');
  });

  it('nada importado e destino desconhecido', () => {
    expect(resumoDoResultado('alunos', zero)).toBe('Nenhum aluno importado.');
    expect(resumoDoResultado('outros', zero)).toBe('Nenhum item importado.');
    expect(resumoDoResultado('assistida', { ...zero, novos: 2 })).toBe('2 itens novos.');
  });
});
