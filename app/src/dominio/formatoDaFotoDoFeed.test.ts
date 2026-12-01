import { gradeDaPublicacao, rotuloDaFotoDoPost } from './formatoDaFotoDoFeed';

describe('gradeDaPublicacao (fotos 4:5 do post)', () => {
  it('uma foto ocupa a largura do cartão, em 4:5', () => {
    expect(gradeDaPublicacao(1, 326, 800, 8)).toEqual({ colunas: 1, largura: 326, altura: 408 });
  });

  it('duas e três numa linha; quatro em 2×2', () => {
    expect(gradeDaPublicacao(2, 326, 800, 8)).toEqual({ colunas: 2, largura: 159, altura: 199 });
    expect(gradeDaPublicacao(3, 326, 800, 8)).toEqual({ colunas: 3, largura: 103, altura: 129 });
    expect(gradeDaPublicacao(4, 326, 800, 8)).toEqual({ colunas: 2, largura: 159, altura: 199 });
  });

  it('o bloco não passa de 70% da janela: a foto encolhe e mantém 4:5', () => {
    // 700 px de largura daria 875 de altura; 70% de 900 = 630 → 504 × 630.
    expect(gradeDaPublicacao(1, 700, 900, 8)).toEqual({ colunas: 1, largura: 504, altura: 630 });
    // 2×2: (630 − 8) / 2 = 311 de altura por célula → 248 de largura.
    const quatro = gradeDaPublicacao(4, 700, 900, 8)!;
    expect(quatro.colunas).toBe(2);
    expect(quatro.largura).toBe(248);
    expect(2 * quatro.altura + 8).toBeLessThanOrEqual(631);
  });

  it('sem largura medida ou sem foto, nulo; janela desconhecida não limita', () => {
    expect(gradeDaPublicacao(0, 326, 800, 8)).toBeNull();
    expect(gradeDaPublicacao(2, 0, 800, 8)).toBeNull();
    expect(gradeDaPublicacao(1, 326, 0, 8)).toEqual({ colunas: 1, largura: 326, altura: 408 });
  });
});

describe('rotuloDaFotoDoPost', () => {
  it('diz a posição só quando há mais de uma', () => {
    expect(rotuloDaFotoDoPost(0, 1, 'Ana')).toBe('Ver foto da publicação de Ana');
    expect(rotuloDaFotoDoPost(1, 3, 'Ana')).toBe('Ver foto 2 de 3 da publicação de Ana');
  });
});
