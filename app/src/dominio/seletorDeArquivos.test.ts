import { CANCELAMENTO_NA_HORA_MS, nomesDosArquivos, seletorNaoAbriu } from './seletorDeArquivos';

describe('seletor que não abriu × pessoa que desistiu', () => {
  it('cancelou na hora e a página não saiu da frente: não abriu', () => {
    expect(seletorNaoAbriu({ ms: 0, saiuDaFrente: false })).toBe(true);
    expect(seletorNaoAbriu({ ms: 400, saiuDaFrente: false })).toBe(true);
  });

  it('a página perdeu o foco ou a visibilidade: o seletor abriu, a pessoa fechou', () => {
    expect(seletorNaoAbriu({ ms: 250, saiuDaFrente: true })).toBe(false);
  });

  it('demorou a cancelar: a pessoa fechou, mesmo sem sinal de foco', () => {
    expect(seletorNaoAbriu({ ms: CANCELAMENTO_NA_HORA_MS, saiuDaFrente: false })).toBe(false);
  });
});

it('nomes do que não coube: até três por extenso; daí em diante, dois e a conta', () => {
  expect(nomesDosArquivos(['a.png'])).toBe('a.png');
  expect(nomesDosArquivos(['a.png', 'b.png', 'c.png'])).toBe('a.png, b.png, c.png');
  expect(nomesDosArquivos(['a.png', 'b.png', 'c.png', 'd.png'])).toBe('a.png, b.png e mais 2');
});
