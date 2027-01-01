import {
  deslocar, duracaoDaJanelaMs, JANELA_MAXIMA_MS, JANELA_MINIMA_MS, janelaInicial, JanelaDeCorte, moverFim, moverInicio,
  PASSO_DO_AJUSTE_MS, precisaCortar, textoDaJanela, textoDoTempo,
} from './cortarVideo';

const SEG = 1000;

describe('limites', () => {
  it('janela máxima de 30 s, mínima e passo de 1 s', () => {
    expect(JANELA_MAXIMA_MS).toBe(30_000);
    expect(JANELA_MINIMA_MS).toBe(1000);
    expect(PASSO_DO_AJUSTE_MS).toBe(1000);
  });
});

describe('precisaCortar', () => {
  it('só passa de 30 s; sem duração não corta', () => {
    expect(precisaCortar(30)).toBe(false);
    expect(precisaCortar(30.4)).toBe(true);
    expect(precisaCortar(61)).toBe(true);
    expect(precisaCortar(12)).toBe(false);
    expect(precisaCortar(null)).toBe(false);
    expect(precisaCortar(undefined)).toBe(false);
    expect(precisaCortar(NaN)).toBe(false);
  });
});

describe('janelaInicial', () => {
  it('começa no zero e tem até 30 s', () => {
    expect(janelaInicial(61 * SEG)).toEqual({ inicioMs: 0, fimMs: 30_000 });
    expect(janelaInicial(30_400)).toEqual({ inicioMs: 0, fimMs: 30_000 });
    expect(janelaInicial(20_000)).toEqual({ inicioMs: 0, fimMs: 20_000 });
  });
  it('vídeo curto: a janela é a duração toda', () => {
    expect(janelaInicial(500)).toEqual({ inicioMs: 0, fimMs: 500 });
  });
  it('duração ruim vira zero e fração é arredondada', () => {
    expect(janelaInicial(NaN)).toEqual({ inicioMs: 0, fimMs: 0 });
    expect(janelaInicial(-5)).toEqual({ inicioMs: 0, fimMs: 0 });
    expect(janelaInicial(40_000.6)).toEqual({ inicioMs: 0, fimMs: 30_000 });
  });
});

describe('moverInicio', () => {
  const dur = 61 * SEG;
  it('o fim não muda', () => {
    expect(moverInicio({ inicioMs: 0, fimMs: 30_000 }, 12_000, dur)).toEqual({ inicioMs: 12_000, fimMs: 30_000 });
  });
  it('além do limite de 30 s fica preso em fim - 30 s', () => {
    expect(moverInicio({ inicioMs: 10_000, fimMs: 40_000 }, 2000, dur)).toEqual({ inicioMs: 10_000, fimMs: 40_000 });
    expect(moverInicio({ inicioMs: 0, fimMs: 30_000 }, -500, dur)).toEqual({ inicioMs: 0, fimMs: 30_000 });
  });
  it('mínimo de 1 s: início = fim - 1000', () => {
    expect(moverInicio({ inicioMs: 0, fimMs: 30_000 }, 29_000, dur)).toEqual({ inicioMs: 29_000, fimMs: 30_000 });
    expect(moverInicio({ inicioMs: 0, fimMs: 30_000 }, 29_500, dur)).toEqual({ inicioMs: 29_000, fimMs: 30_000 });
    expect(moverInicio({ inicioMs: 0, fimMs: 30_000 }, 99_999, dur)).toEqual({ inicioMs: 29_000, fimMs: 30_000 });
  });
  it('NaN vale 0 e fração é arredondada', () => {
    expect(moverInicio({ inicioMs: 5000, fimMs: 20_000 }, NaN, dur)).toEqual({ inicioMs: 0, fimMs: 20_000 });
    expect(moverInicio({ inicioMs: 0, fimMs: 20_000 }, 5000.6, dur)).toEqual({ inicioMs: 5001, fimMs: 20_000 });
  });
});

describe('moverFim', () => {
  const dur = 61 * SEG;
  it('o início não muda', () => {
    expect(moverFim({ inicioMs: 10_000, fimMs: 20_000 }, 35_000, dur)).toEqual({ inicioMs: 10_000, fimMs: 35_000 });
  });
  it('além de início + 30 s fica preso', () => {
    expect(moverFim({ inicioMs: 10_000, fimMs: 20_000 }, 99_999, dur)).toEqual({ inicioMs: 10_000, fimMs: 40_000 });
  });
  it('além da duração fica preso na duração', () => {
    expect(moverFim({ inicioMs: 10_000, fimMs: 20_000 }, 99_999, 25_000)).toEqual({ inicioMs: 10_000, fimMs: 25_000 });
    expect(moverFim({ inicioMs: 40_000, fimMs: 61_000 }, 70_000, dur)).toEqual({ inicioMs: 40_000, fimMs: 61_000 });
  });
  it('mínimo de 1 s depois do início', () => {
    expect(moverFim({ inicioMs: 10_000, fimMs: 20_000 }, 10_500, dur)).toEqual({ inicioMs: 10_000, fimMs: 11_000 });
    expect(moverFim({ inicioMs: 10_000, fimMs: 20_000 }, -3, dur)).toEqual({ inicioMs: 10_000, fimMs: 11_000 });
    expect(moverFim({ inicioMs: 10_000, fimMs: 20_000 }, NaN, dur)).toEqual({ inicioMs: 10_000, fimMs: 11_000 });
  });
  it('arredonda fração', () => {
    expect(moverFim({ inicioMs: 0, fimMs: 10_000 }, 5000.6, dur)).toEqual({ inicioMs: 0, fimMs: 5001 });
  });
});

describe('deslocar', () => {
  const dur = 61 * SEG;
  it('mantém o tamanho', () => {
    expect(deslocar({ inicioMs: 10_000, fimMs: 40_000 }, 5000, dur)).toEqual({ inicioMs: 15_000, fimMs: 45_000 });
    expect(deslocar({ inicioMs: 10_000, fimMs: 40_000 }, -4000.4, dur)).toEqual({ inicioMs: 6000, fimMs: 36_000 });
  });
  it('extremo inicial: não passa do zero', () => {
    expect(deslocar({ inicioMs: 3000, fimMs: 33_000 }, -50_000, dur)).toEqual({ inicioMs: 0, fimMs: 30_000 });
  });
  it('extremo final: não passa da duração', () => {
    expect(deslocar({ inicioMs: 0, fimMs: 30_000 }, 40_000, dur)).toEqual({ inicioMs: 31_000, fimMs: 61_000 });
  });
  it('NaN não desloca; vídeo curto fica parado', () => {
    expect(deslocar({ inicioMs: 5000, fimMs: 15_000 }, NaN, dur)).toEqual({ inicioMs: 5000, fimMs: 15_000 });
    expect(deslocar({ inicioMs: 0, fimMs: 500 }, 300, 500)).toEqual({ inicioMs: 0, fimMs: 500 });
  });
});

describe('vídeo curto (menos de 1 s)', () => {
  it('a janela mínima não passa da duração e os mover não quebram', () => {
    const j = janelaInicial(500);
    expect(moverInicio(j, 300, 500)).toEqual({ inicioMs: 0, fimMs: 500 });
    expect(moverFim(j, 10, 500)).toEqual({ inicioMs: 0, fimMs: 500 });
    expect(moverFim(j, 9999, 500)).toEqual({ inicioMs: 0, fimMs: 500 });
    expect(deslocar(j, -100, 500)).toEqual({ inicioMs: 0, fimMs: 500 });
  });
});

describe('duracaoDaJanelaMs e textos', () => {
  it('duração da janela', () => {
    expect(duracaoDaJanelaMs({ inicioMs: 12_000, fimMs: 42_000 })).toBe(30_000);
  });
  it('textoDoTempo', () => {
    expect(textoDoTempo(12_000)).toBe('0:12');
    expect(textoDoTempo(12_999)).toBe('0:12');
    expect(textoDoTempo(65_000)).toBe('1:05');
    expect(textoDoTempo(603_000)).toBe('10:03');
    expect(textoDoTempo(0)).toBe('0:00');
    expect(textoDoTempo(-1)).toBe('0:00');
    expect(textoDoTempo(NaN)).toBe('0:00');
  });
  it('textoDaJanela usa travessão com espaços', () => {
    expect(textoDaJanela({ inicioMs: 12_000, fimMs: 42_000 })).toBe('0:12 – 0:42');
    expect(textoDaJanela({ inicioMs: 12_000, fimMs: 42_000 })).toContain(' – ');
  });
});

describe('propriedade: nenhuma entrada gera janela inválida', () => {
  // Gerador determinístico (LCG), sem biblioteca.
  let semente = 12345;
  const sorteio = () => {
    semente = (semente * 1_103_515_245 + 12_345) % 2_147_483_648;
    return semente / 2_147_483_648;
  };
  const sujos = [NaN, -1, -99_999, 0, 0.4, 999.5, 1e9, Infinity, -Infinity];
  const valor = (dur: number) => (sorteio() < 0.3 ? sujos[Math.floor(sorteio() * sujos.length)] : Math.floor(sorteio() * dur * 1.5) - dur * 0.25);

  const confere = (j: JanelaDeCorte, dur: number) => {
    expect(Number.isInteger(j.inicioMs)).toBe(true);
    expect(Number.isInteger(j.fimMs)).toBe(true);
    expect(j.inicioMs).toBeGreaterThanOrEqual(0);
    expect(j.inicioMs).toBeLessThan(j.fimMs);
    expect(j.fimMs).toBeLessThanOrEqual(dur);
    expect(duracaoDaJanelaMs(j)).toBeLessThanOrEqual(JANELA_MAXIMA_MS);
  };

  it.each([1, 500, 999, 1000, 1500, 29_999, 30_000, 30_400, 61_000, 123_456, 3_600_000])('duração de %i ms', (dur) => {
    let j = janelaInicial(dur);
    confere(j, dur);
    for (let i = 0; i < 400; i++) {
      const passo = Math.floor(sorteio() * 3);
      j = passo === 0 ? moverInicio(j, valor(dur), dur) : passo === 1 ? moverFim(j, valor(dur), dur) : deslocar(j, valor(dur), dur);
      confere(j, dur);
    }
  });

  it('janela de entrada suja também sai válida', () => {
    for (let i = 0; i < 300; i++) {
      const sujo = { inicioMs: valor(61_000), fimMs: valor(61_000) };
      confere(moverInicio(sujo, valor(61_000), 61_000), 61_000);
      confere(moverFim(sujo, valor(61_000), 61_000), 61_000);
      confere(deslocar(sujo, valor(61_000), 61_000), 61_000);
    }
  });
});

describe('limite de quem chama (o vídeo do exercício tem até 20 s)', () => {
  const dur = 61 * SEG;
  it('todas as funções respeitam o `maximoMs`', () => {
    expect(janelaInicial(dur, 20_000)).toEqual({ inicioMs: 0, fimMs: 20_000 });
    expect(moverInicio({ inicioMs: 10_000, fimMs: 30_000 }, 2000, dur, 20_000)).toEqual({ inicioMs: 10_000, fimMs: 30_000 });
    expect(moverFim({ inicioMs: 10_000, fimMs: 20_000 }, 99_999, dur, 20_000)).toEqual({ inicioMs: 10_000, fimMs: 30_000 });
    expect(deslocar({ inicioMs: 0, fimMs: 20_000 }, 99_999, dur, 20_000)).toEqual({ inicioMs: 41_000, fimMs: 61_000 });
  });
});
