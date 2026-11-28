import { lugarDaPrevia, preferenciaDoClique } from './lugarDaPrevia';

describe('lugarDaPrevia', () => {
  it('Automática: minimizada em 1000 e 1300, ao lado em 1400; a borda é 1360', () => {
    expect(lugarDaPrevia('AUTOMATICA', 1000)).toBe('minimizada');
    expect(lugarDaPrevia('AUTOMATICA', 1300)).toBe('minimizada');
    expect(lugarDaPrevia('AUTOMATICA', 1400)).toBe('lado');
    expect(lugarDaPrevia('AUTOMATICA', 1359)).toBe('minimizada');
    expect(lugarDaPrevia('AUTOMATICA', 1360)).toBe('lado');
  });

  it('Sempre aberta: embaixo abaixo de 1100, ao lado a partir dele', () => {
    expect(lugarDaPrevia('SEMPRE_ABERTA', 390)).toBe('embaixo');
    expect(lugarDaPrevia('SEMPRE_ABERTA', 1000)).toBe('embaixo');
    expect(lugarDaPrevia('SEMPRE_ABERTA', 1099)).toBe('embaixo');
    expect(lugarDaPrevia('SEMPRE_ABERTA', 1100)).toBe('lado');
    expect(lugarDaPrevia('SEMPRE_ABERTA', 1400)).toBe('lado');
  });

  it('Sempre minimizada: minimizada em qualquer largura', () => {
    for (const l of [390, 1000, 1300, 1400, 3000, null]) expect(lugarDaPrevia('SEMPRE_MINIMIZADA', l)).toBe('minimizada');
  });

  it('sem medida ainda: a Automática minimiza e a Sempre aberta fica embaixo (não pula de lado para baixo)', () => {
    expect(lugarDaPrevia('AUTOMATICA', null)).toBe('minimizada');
    expect(lugarDaPrevia('SEMPRE_ABERTA', null)).toBe('embaixo');
  });
});

describe('preferenciaDoClique', () => {
  it('Minimizar grava Sempre minimizada; Prévia grava Sempre aberta', () => {
    expect(preferenciaDoClique(false)).toBe('SEMPRE_MINIMIZADA');
    expect(preferenciaDoClique(true)).toBe('SEMPRE_ABERTA');
  });
});
