import { planoApagado, travadoPelaConclusao } from './planoConcluido';

describe('planoApagado', () => {
  it('concluído fica apagado', () => expect(planoApagado({ concluidaEm: '2026-11-30T12:00:00Z' })).toBe(true));
  it('ativo não', () => expect(planoApagado({ concluidaEm: null })).toBe(false));
});

describe('travadoPelaConclusao', () => {
  // 01:30 UTC de 01/12 ainda é 30/11 em Brasília: o dia da conclusão é 30/11.
  const concluida = { concluidaEm: '2026-12-01T01:30:00Z', atual: false };
  it('depois do dia da conclusão, fora da atual, trava', () => expect(travadoPelaConclusao('2026-12-01', concluida)).toBe(true));
  it('no próprio dia da conclusão (Brasília) e antes, não', () => {
    expect(travadoPelaConclusao('2026-11-30', concluida)).toBe(false);
    expect(travadoPelaConclusao('2026-11-29', concluida)).toBe(false);
  });
  it('a concluída que ainda é a atual não trava (D5)', () =>
    expect(travadoPelaConclusao('2026-12-05', { ...concluida, atual: true })).toBe(false));
  it('pasta aberta ou sem a informação não trava', () => {
    expect(travadoPelaConclusao('2026-12-05', { concluidaEm: null, atual: false })).toBe(false);
    expect(travadoPelaConclusao('2026-12-05', { concluidaEm: concluida.concluidaEm })).toBe(false);
  });
});
