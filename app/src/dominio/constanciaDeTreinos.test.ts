import { constanciaDeTreinos, textoDaConstancia } from './constanciaDeTreinos';
import { somarDias } from './formatos';
import { juntarConclusoes } from './mapaDeTreinos';
import type { ConclusaoDoTreino, ConclusaoLocal } from './sessoesConcluidas';

// 11/11/2026 é quarta-feira; a semana vai de 09/11 (segunda) a 15/11.
const HOJE = '2026-11-11';

const conclusao = (data: string, extra: Partial<ConclusaoDoTreino> = {}): ConclusaoDoTreino => ({
  planoVersaoId: 'v1', sessaoUid: 's1', sessaoNome: 'Treino A', data, concluida: true, resultado: 'COMPLETA',
  duracaoSegundos: null, comentario: null, ...extra,
});
const local = (data: string, extra: Partial<ConclusaoLocal> = {}): ConclusaoLocal => ({ ...conclusao(data), situacao: 'LOCAL', ...extra });
const constancia = (datas: string[], hoje = HOJE) => constanciaDeTreinos(datas.map((d) => conclusao(d)), hoje);

describe('constanciaDeTreinos', () => {
  it('sem treino: 0', () => {
    expect(constancia([])).toEqual({ semanasSeguidas: 0, treinouNestaSemana: false });
  });

  it('só esta semana: 1', () => {
    expect(constancia(['2026-11-10', '2026-11-11'])).toEqual({ semanasSeguidas: 1, treinouNestaSemana: true });
  });

  it('esta semana ainda vazia não quebra: conta as 3 anteriores', () => {
    expect(constancia(['2026-11-06', '2026-10-27', '2026-10-19'])).toEqual({ semanasSeguidas: 3, treinouNestaSemana: false });
  });

  it('uma semana inteira sem treino zera a sequência', () => {
    // Semana de 02/11 vazia e a atual também: o treino de 28/10 já não segura nada.
    expect(constancia(['2026-10-28', '2026-10-21']).semanasSeguidas).toBe(0);
    // Com treino nesta semana, o buraco de 02/11 corta o que vem antes.
    expect(constancia(['2026-11-10', '2026-10-28', '2026-10-21']).semanasSeguidas).toBe(1);
  });

  it('segunda de manhã sem treino ainda mantém a sequência da semana passada', () => {
    expect(constancia(['2026-11-04', '2026-10-28'], '2026-11-09')).toEqual({ semanasSeguidas: 2, treinouNestaSemana: false });
  });

  it('atravessa a virada do ano', () => {
    // 06/01/2027 é quarta; a semana de 28/12/2026 vai até 03/01/2027.
    expect(constancia(['2027-01-05', '2027-01-02', '2026-12-22'], '2027-01-06')).toEqual({ semanasSeguidas: 3, treinouNestaSemana: true });
  });

  it('dia futuro não conta', () => {
    expect(constancia(['2026-11-13'])).toEqual({ semanasSeguidas: 0, treinouNestaSemana: false });
    expect(constancia(['2026-11-13', '2026-11-04']).semanasSeguidas).toBe(1);
  });

  it('conclusão só no aparelho conta, pela mesma junção do mapa; a que falhou e a reaberta não', () => {
    expect(constanciaDeTreinos(juntarConclusoes([], [local('2026-11-10')]), HOJE).semanasSeguidas).toBe(1);
    expect(constanciaDeTreinos(juntarConclusoes([], [local('2026-11-10', { situacao: 'FALHOU' })]), HOJE).semanasSeguidas).toBe(0);
    const reaberta = juntarConclusoes([conclusao('2026-11-10')], [local('2026-11-10', { concluida: false, resultado: null })]);
    expect(constanciaDeTreinos(reaberta, HOJE).semanasSeguidas).toBe(0);
  });

  it('para no início do mapa: as 53 semanas treinadas dão 53', () => {
    const segundas = Array.from({ length: 60 }, (_, i) => somarDias('2026-11-09', -7 * i));
    expect(constancia(segundas).semanasSeguidas).toBe(53);
  });
});

describe('textoDaConstancia', () => {
  it('singular, plural, convite neutro com histórico e nada sem treino', () => {
    expect(textoDaConstancia({ semanasSeguidas: 1, treinouNestaSemana: true }, 3)).toBe('1 semana seguida com treino');
    expect(textoDaConstancia({ semanasSeguidas: 4, treinouNestaSemana: false }, 9)).toBe('4 semanas seguidas com treino');
    expect(textoDaConstancia({ semanasSeguidas: 0, treinouNestaSemana: false }, 5)).toBe('Treine esta semana para começar uma sequência.');
    expect(textoDaConstancia({ semanasSeguidas: 0, treinouNestaSemana: false }, 0)).toBeNull();
  });
});
