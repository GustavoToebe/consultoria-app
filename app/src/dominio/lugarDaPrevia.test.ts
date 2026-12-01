import { preferenciaDoClique } from './lugarDaPrevia';

describe('preferenciaDoClique', () => {
  it('Minimizar grava Sempre minimizada; Prévia grava Sempre aberta', () => {
    expect(preferenciaDoClique(false)).toBe('SEMPRE_MINIMIZADA');
    expect(preferenciaDoClique(true)).toBe('SEMPRE_ABERTA');
  });
});
