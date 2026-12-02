import { planoApagado } from './planoConcluido';

describe('planoApagado', () => {
  it('concluído fica apagado', () => expect(planoApagado({ concluidaEm: '2026-11-30T12:00:00Z' })).toBe(true));
  it('ativo não', () => expect(planoApagado({ concluidaEm: null })).toBe(false));
});
