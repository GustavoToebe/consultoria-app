import {
  ajustarFim, ajustarInicio, mesmaJanela, msDoDeslocamento, msDoPixel, parteDoToque, pixelDoMs, resumoFaladoDoTrecho, rotuloDoFim, rotuloDoInicio,
  tempoFalado, textoDaDuracaoDoTrecho,
} from './reguaDeCorte';

const DURACAO = 84_350; // 1:24,35

describe('msDoPixel', () => {
  it('converte no passo de 100 ms', () => {
    expect(msDoPixel(150, 300, 60_000)).toBe(30_000);
    expect(msDoPixel(1, 300, 60_000)).toBe(200); // 200 ms exatos
    expect(msDoPixel(1.3, 300, 60_000)).toBe(300); // 260 ms → 300
  });
  it('prende em [0, duração], também quando o passo arredonda acima do fim', () => {
    expect(msDoPixel(-20, 300, 60_000)).toBe(0);
    expect(msDoPixel(400, 300, 60_000)).toBe(60_000);
    expect(msDoPixel(300, 300, DURACAO)).toBe(DURACAO);
    expect(msDoPixel(299.9, 300, DURACAO)).toBe(84_300); // 84 321,9 → 84 300
  });
  it('trilha ou duração zerada dá 0 (sem divisão por zero)', () => {
    expect(msDoPixel(10, 0, 60_000)).toBe(0);
    expect(msDoPixel(10, 300, 0)).toBe(0);
  });
});

describe('pixelDoMs', () => {
  it('converte e prende em [0, largura]', () => {
    expect(pixelDoMs(30_000, 300, 60_000)).toBe(150);
    expect(pixelDoMs(-5, 300, 60_000)).toBe(0);
    expect(pixelDoMs(90_000, 300, 60_000)).toBe(300);
  });
  it('trilha ou duração zerada dá 0', () => {
    expect(pixelDoMs(1000, 0, 60_000)).toBe(0);
    expect(pixelDoMs(1000, 300, 0)).toBe(0);
  });
  it('ida e volta fica no mesmo passo', () => {
    expect(msDoPixel(pixelDoMs(12_300, 358, DURACAO), 358, DURACAO)).toBe(12_300);
  });
});

describe('msDoDeslocamento', () => {
  it('aceita negativo e não prende', () => {
    expect(msDoDeslocamento(-150, 300, 60_000)).toBe(-30_000);
    expect(msDoDeslocamento(600, 300, 60_000)).toBe(120_000);
  });
  it('sem -0 e zerado com trilha vazia', () => {
    expect(msDoDeslocamento(-0.1, 300, 60_000)).toBe(0);
    expect(msDoDeslocamento(10, 0, 60_000)).toBe(0);
  });
});

describe('ajustarInicio e ajustarFim', () => {
  it('dentro de 30 s só mexem na ponta escolhida', () => {
    expect(ajustarInicio({ inicioMs: 10_000, fimMs: 30_000 }, 5_000, DURACAO)).toEqual({ inicioMs: 5_000, fimMs: 30_000 });
    expect(ajustarFim({ inicioMs: 10_000, fimMs: 30_000 }, 35_000, DURACAO)).toEqual({ inicioMs: 10_000, fimMs: 35_000 });
  });
  it('passando de 30 s, a outra ponta vem junto', () => {
    expect(ajustarInicio({ inicioMs: 12_000, fimMs: 42_000 }, 11_000, DURACAO)).toEqual({ inicioMs: 11_000, fimMs: 41_000 });
    expect(ajustarFim({ inicioMs: 0, fimMs: 30_000 }, 31_000, DURACAO)).toEqual({ inicioMs: 1_000, fimMs: 31_000 });
    // De um trecho curto direto para além de 30 s: fica com 30 s cheios.
    expect(ajustarFim({ inicioMs: 10_000, fimMs: 15_000 }, 50_000, DURACAO)).toEqual({ inicioMs: 20_000, fimMs: 50_000 });
  });
  it('nas pontas do vídeo não sai da duração', () => {
    expect(ajustarInicio({ inicioMs: 0, fimMs: 30_000 }, -1_000, DURACAO)).toEqual({ inicioMs: 0, fimMs: 30_000 });
    expect(ajustarFim({ inicioMs: 54_350, fimMs: DURACAO }, DURACAO + 1_000, DURACAO)).toEqual({ inicioMs: 54_350, fimMs: DURACAO });
  });
  it('não passa do mínimo de 1 s', () => {
    expect(ajustarInicio({ inicioMs: 10_000, fimMs: 11_000 }, 11_000, DURACAO)).toEqual({ inicioMs: 10_000, fimMs: 11_000 });
    expect(ajustarFim({ inicioMs: 10_000, fimMs: 11_000 }, 10_000, DURACAO)).toEqual({ inicioMs: 10_000, fimMs: 11_000 });
  });
  it('mesmaJanela compara as duas pontas', () => {
    expect(mesmaJanela({ inicioMs: 1, fimMs: 2 }, { inicioMs: 1, fimMs: 2 })).toBe(true);
    expect(mesmaJanela({ inicioMs: 1, fimMs: 2 }, { inicioMs: 1, fimMs: 3 })).toBe(false);
  });
});

describe('parteDoToque', () => {
  it('fora do trecho pega a alça daquele lado', () => {
    expect(parteDoToque(10, 50, 200)).toBe('inicio');
    expect(parteDoToque(250, 50, 200)).toBe('fim');
  });
  it('dentro, perto da ponta pega a alça; no meio, o trecho', () => {
    expect(parteDoToque(60, 50, 200)).toBe('inicio');
    expect(parteDoToque(190, 50, 200)).toBe('fim');
    expect(parteDoToque(120, 50, 200)).toBe('trecho');
  });
  it('trecho estreito: a metade tocada decide', () => {
    expect(parteDoToque(52, 50, 60)).toBe('inicio');
    expect(parteDoToque(58, 50, 60)).toBe('fim');
    expect(parteDoToque(50, 50, 50)).toBe('inicio');
  });
});

describe('textos', () => {
  it('tempo falado no singular, no plural e com minutos (segundos para baixo, como o textoDoTempo)', () => {
    expect(tempoFalado(0)).toBe('0 segundos');
    expect(tempoFalado(1_000)).toBe('1 segundo');
    expect(tempoFalado(12_900)).toBe('12 segundos');
    expect(tempoFalado(60_000)).toBe('1 minuto');
    expect(tempoFalado(72_000)).toBe('1 minuto e 12 segundos');
    expect(tempoFalado(121_000)).toBe('2 minutos e 1 segundo');
    expect(tempoFalado(Number.NaN)).toBe('0 segundos');
  });
  it('rótulos das pontas', () => {
    expect(rotuloDoInicio(12_000)).toBe('Início do trecho: 12 segundos');
    expect(rotuloDoFim(42_000)).toBe('Fim do trecho: 42 segundos');
  });
  it('duração do trecho em décimos, com vírgula', () => {
    expect(textoDaDuracaoDoTrecho({ inicioMs: 12_000, fimMs: 42_000 })).toBe('30 s');
    expect(textoDaDuracaoDoTrecho({ inicioMs: 12_300, fimMs: 42_000 })).toBe('29,7 s');
  });
  it('resumo falado', () => {
    expect(resumoFaladoDoTrecho({ inicioMs: 12_000, fimMs: 42_000 })).toBe('Trecho de 30 segundos, de 0:12 a 0:42');
    expect(resumoFaladoDoTrecho({ inicioMs: 5_000, fimMs: 6_000 })).toBe('Trecho de 1 segundo, de 0:05 a 0:06');
    expect(resumoFaladoDoTrecho({ inicioMs: 5_000, fimMs: 6_500 })).toBe('Trecho de 1,5 segundos, de 0:05 a 0:06');
  });
});

describe('limite de quem chama', () => {
  it('com 20 s, o trecho cheio anda junto nas duas pontas', () => {
    expect(ajustarInicio({ inicioMs: 10_000, fimMs: 30_000 }, 5000, 60_000, 20_000)).toEqual({ inicioMs: 5000, fimMs: 25_000 });
    expect(ajustarFim({ inicioMs: 10_000, fimMs: 30_000 }, 35_000, 60_000, 20_000)).toEqual({ inicioMs: 15_000, fimMs: 35_000 });
  });
});
