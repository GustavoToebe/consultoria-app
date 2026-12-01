import { feitoNaSemana, textoDoFeito } from './feitoNaSemana';

type Conclusao = { concluida: boolean; resultado: 'COMPLETA' | 'PARCIAL' | null };
const de = (mapa: Record<string, Conclusao>) => (data: string) => mapa[data] ?? null;

// Quarta, 21/10/2026: a semana vai de segunda, 19/10, a domingo, 25/10.
const HOJE = '2026-10-21';

describe('feitoNaSemana', () => {
  it('sem conclusão na semana, nada', () => {
    expect(feitoNaSemana(HOJE, de({}))).toBeNull();
  });

  it('"Fiz tudo" na semana é tudo, com o dia', () => {
    expect(feitoNaSemana(HOJE, de({ '2026-10-19': { concluida: true, resultado: 'COMPLETA' } }))).toEqual({ tipo: 'tudo', data: '2026-10-19' });
  });

  it('"Fiz em parte" é parte, não tudo', () => {
    expect(feitoNaSemana(HOJE, de({ '2026-10-20': { concluida: true, resultado: 'PARCIAL' } }))).toEqual({ tipo: 'parte', data: '2026-10-20' });
  });

  it('reaberta (concluida falso) não conta', () => {
    expect(feitoNaSemana(HOJE, de({ '2026-10-20': { concluida: false, resultado: null } }))).toBeNull();
  });

  it('conclusão sem resultado (antes do "Fiz tudo/Fiz em parte") conta como feita', () => {
    expect(feitoNaSemana(HOJE, de({ '2026-10-21': { concluida: true, resultado: null } }))).toEqual({ tipo: 'tudo', data: '2026-10-21' });
  });

  it('treino da semana passada não conta: domingo, 18/10, fica fora da semana de 19/10', () => {
    expect(feitoNaSemana(HOJE, de({ '2026-10-18': { concluida: true, resultado: 'COMPLETA' } }))).toBeNull();
  });

  it('a semana vira na segunda: o treino de domingo vale até domingo e some na segunda seguinte', () => {
    const mapa = de({ '2026-10-25': { concluida: true, resultado: 'COMPLETA' } });
    expect(feitoNaSemana('2026-10-25', mapa)).toEqual({ tipo: 'tudo', data: '2026-10-25' });
    expect(feitoNaSemana('2026-10-26', mapa)).toBeNull();
  });

  it('duas na semana: tudo vence parte, e entre iguais a mais recente', () => {
    expect(feitoNaSemana(HOJE, de({
      '2026-10-19': { concluida: true, resultado: 'COMPLETA' },
      '2026-10-21': { concluida: true, resultado: 'PARCIAL' },
    }))).toEqual({ tipo: 'tudo', data: '2026-10-19' });
    expect(feitoNaSemana(HOJE, de({
      '2026-10-19': { concluida: true, resultado: 'PARCIAL' },
      '2026-10-21': { concluida: true, resultado: 'PARCIAL' },
    }))).toEqual({ tipo: 'parte', data: '2026-10-21' });
  });

  it('o texto diz o estado e o dia, sem depender da cor', () => {
    expect(textoDoFeito({ tipo: 'tudo', data: '2026-10-20' })).toBe('Concluído · ter. 20/10');
    expect(textoDoFeito({ tipo: 'parte', data: '2026-10-19' })).toBe('Feito em parte · seg. 19/10');
  });
});
