import { compactarChips, rotuloCurtoDoNome, rotulosCompactosDosDias } from './chipsCompactos';

describe('compactarChips', () => {
  it('fica completo sem as duas medidas (o completo é desenhado para ser medido)', () => {
    expect(compactarChips(null, 500)).toBe(false);
    expect(compactarChips(900, null)).toBe(false);
  });

  it('compacta quando os completos passam da faixa, e não pela fração de pixel do arredondamento', () => {
    expect(compactarChips(1348, 517)).toBe(true);
    expect(compactarChips(517.6, 517)).toBe(false);
    expect(compactarChips(500, 517)).toBe(false);
    expect(compactarChips(518.5, 517)).toBe(true);
  });
});

describe('rotuloCurtoDoNome', () => {
  it('a letra da divisão no fim do nome', () => {
    expect(rotuloCurtoDoNome('Treino A')).toBe('A');
    expect(rotuloCurtoDoNome('Upper: A1')).toBe('A1');
    expect(rotuloCurtoDoNome('Lower B2')).toBe('B2');
  });

  it('as iniciais de até 3 palavras, sem os conectivos', () => {
    expect(rotuloCurtoDoNome('Full Body 1')).toBe('FB1');
    expect(rotuloCurtoDoNome('Peito e tríceps')).toBe('PT');
    expect(rotuloCurtoDoNome('Sessão 3')).toBe('S3');
    expect(rotuloCurtoDoNome('costas, bíceps, ombro e core')).toBe('CBO');
  });

  it('uma palavra só: as 3 primeiras letras', () => {
    expect(rotuloCurtoDoNome('Inferiores')).toBe('Inf');
    expect(rotuloCurtoDoNome('Pés')).toBe('Pés');
  });
});

describe('rotulosCompactosDosDias', () => {
  it('o dia fixo, o dia no começo do nome e o rótulo do nome', () => {
    expect(rotulosCompactosDosDias([
      { dia: 'Qui', nome: 'Inferiores' }, { dia: null, nome: 'Sexta - Superiores' }, { dia: null, nome: 'Treino A' },
    ])).toEqual(['Qui', 'Sex', 'A']);
  });

  it('rótulos repetidos viram a posição em todos', () => {
    expect(rotulosCompactosDosDias([{ dia: null, nome: 'Treino A' }, { dia: null, nome: 'Extra A' }, { dia: 'Seg', nome: 'Upper' }]))
      .toEqual(['S1', 'S2', 'S3']);
  });
});
