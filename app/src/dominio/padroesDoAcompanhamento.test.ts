import { exemploDoPrazo, FASE_INICIAL_DA_PREVIA, FASES_DOS_TEXTOS, prazoValido } from './padroesDoAcompanhamento';
import { periodoInicial } from './periodo';

describe('prazo da atualização', () => {
  it('vale vazio ou inteiro de 1 a 365', () => {
    expect(prazoValido(null)).toBe(true);
    expect(prazoValido(1)).toBe(true);
    expect(prazoValido(365)).toBe(true);
    expect(prazoValido(0)).toBe(false);
    expect(prazoValido(366)).toBe(false);
    expect(prazoValido(1.5)).toBe(false);
  });

  it('exemplo começa hoje e termina em início + dias − 1, o mesmo fim do "Nova pasta"', () => {
    expect(exemploDoPrazo('2026-11-28', 14)).toBe('Uma pasta criada hoje vai de 28/11 a 11/12.');
    expect(periodoInicial('2026-11-28', 14).fim).toBe('11/12/2026');
    expect(exemploDoPrazo('2026-11-28', 1)).toBe('Uma pasta criada hoje vai de 28/11 a 28/11.');
  });

  it('o ano aparece só na data de outro ano', () => {
    expect(exemploDoPrazo('2026-12-20', 30)).toBe('Uma pasta criada hoje vai de 20/12 a 18/01/2027.');
  });

  it('sem prazo explica; fora da faixa não tem exemplo', () => {
    expect(exemploDoPrazo('2026-11-28', null)).toBe('Sem padrão: você define o período em cada pasta.');
    expect(exemploDoPrazo('2026-11-28', 400)).toBeNull();
    expect(exemploDoPrazo('2026-11-28', 0)).toBeNull();
  });
});

describe('fase da prévia', () => {
  it('nasce na Menstrual, a primeira das quatro na ordem do ciclo (28/11: antes, a primeira com texto)', () => {
    expect(FASE_INICIAL_DA_PREVIA).toBe('menstrual');
    expect(FASES_DOS_TEXTOS.map((f) => f.chave)).toEqual(['menstrual', 'folicular', 'ovulatoria', 'lutea']);
  });
});
