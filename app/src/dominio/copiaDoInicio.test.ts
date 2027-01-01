import { textoDaAtualizacao } from './copiaDoInicio';

const em = Date.parse('2026-12-31T17:05:00Z'); // 14h05 em Brasília

it('no mesmo dia mostra só a hora', () => {
  expect(textoDaAtualizacao(em, new Date('2026-12-31T23:00:00Z'))).toBe('Atualizado às 14h05');
});

it('de outro dia mostra a data junto', () => {
  expect(textoDaAtualizacao(em, new Date('2027-01-01T12:00:00Z'))).toBe('Atualizado em 31/12 às 14h05');
});
