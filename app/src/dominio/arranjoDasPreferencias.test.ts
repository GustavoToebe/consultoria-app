import { CELULA_IDEAL, CELULA_MINIMA, colunasDasSecoes, pecasPorColuna } from './arranjoDasPreferencias';

const VAO = 24;

describe('colunasDasSecoes (Aparência e preferências)', () => {
  it('pela largura medida da alvenaria: 1366 e 1920 com 2, 2560 com 3, 3440 no teto de 3', () => {
    expect(colunasDasSecoes(1062, VAO, 2, 6)).toBe(2);
    expect(colunasDasSecoes(1616, VAO, 3, 6)).toBe(2);
    expect(colunasDasSecoes(2256, VAO, 3, 6)).toBe(3);
    expect(colunasDasSecoes(3104, VAO, 3, 6)).toBe(3);
  });

  it('nunca passa do teto da faixa nem do número de peças, e sempre ao menos 1', () => {
    expect(colunasDasSecoes(700, VAO, 1, 6)).toBe(1);
    expect(colunasDasSecoes(3104, VAO, 3, 2)).toBe(2);
    expect(colunasDasSecoes(0, VAO, 3, 6)).toBe(1);
  });

  it('varredura: cada coluna fica entre o mínimo e o ideal sempre que o teto deixa', () => {
    for (let l = 800; l <= 2500; l += 11) {
      const n = colunasDasSecoes(l, VAO, 3, 6);
      const celula = (l - VAO * (n - 1)) / n;
      if (n > 1) expect(celula).toBeGreaterThanOrEqual(CELULA_MINIMA);
      if (n < 3) expect(celula).toBeLessThanOrEqual(CELULA_IDEAL + 1);
    }
  });
});

describe('pecasPorColuna (ordem fixa por faixa, 15/12)', () => {
  const TODAS = ['tema', 'leitura', 'navegador', 'layout', 'treino', 'avisos'];
  it('três, duas e uma coluna na ordem fixa', () => {
    expect(pecasPorColuna([...TODAS, 'cor'], 3)).toEqual([['tema', 'cor'], ['leitura', 'avisos'], ['navegador', 'treino', 'layout']]);
    expect(pecasPorColuna([...TODAS, 'cor'], 3, true)).toEqual([['tema', 'cor'], ['leitura', 'avisos'], ['navegador', 'treino', 'layout']]);
    expect(pecasPorColuna(TODAS, 2)).toEqual([['tema', 'navegador', 'avisos'], ['leitura', 'treino', 'layout']]);
    expect(pecasPorColuna(TODAS, 1)).toEqual([TODAS]);
  });
  it('peça ausente sai do lugar sem mover as outras; peça desconhecida vai para o fim da última coluna', () => {
    const semAvisos = TODAS.filter((c) => c !== 'avisos');
    expect(pecasPorColuna(semAvisos, 2)).toEqual([['tema', 'navegador', 'layout'], ['leitura', 'treino']]);
    // Com o "Avisos no sino" (01/01): em duas colunas o Treino vai para a primeira; os que carregam depois fecham colunas.
    expect(pecasPorColuna([...TODAS, 'sino'], 2)).toEqual([['tema', 'treino', 'sino'], ['leitura', 'navegador', 'layout', 'avisos']]);
    expect(pecasPorColuna([...semAvisos, 'sino'], 2)).toEqual([['tema', 'navegador', 'layout'], ['leitura', 'treino', 'sino']]);
    expect(pecasPorColuna([...TODAS, 'cor', 'sino'], 3)).toEqual([['tema', 'cor', 'sino'], ['leitura', 'avisos'], ['navegador', 'treino', 'layout']]);
    expect(pecasPorColuna([...TODAS, 'novo'], 3)[2]).toEqual(['navegador', 'treino', 'layout', 'novo']);
  });
});
