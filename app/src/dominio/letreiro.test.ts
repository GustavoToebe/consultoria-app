import { comporLetreiro, linhasDoTitulo, type Alfabeto } from './letreiro';

const letra = (l: number) => ({ e: 0, l, d: `M0 0H${l}V100Z` });
const limpa = { A: letra(100), L: letra(100), T: letra(50), 'Ç': letra(80) };
const ALFABETO: Alfabeto = { limpa, bandaEsq: { A: { ...letra(100), d: 'esquerda' } }, bandaDir: { A: { ...letra(100), d: 'direita' } } };
const CAIXA = { cx: 180, y: 50, largura: 200, altura: 40 };

describe('comporLetreiro', () => {
  it('centra em `cx`, começa no alto pedido e nunca passa da largura', () => {
    for (const texto of ['a', 'tata', 'atatatatatata']) {
      const postas = comporLetreiro(ALFABETO, texto, 'limpa', CAIXA);
      expect(postas).toHaveLength(texto.length);
      const primeira = postas[0]!;
      const fim = postas[postas.length - 1]!;
      const larguraDaUltima = (texto.endsWith('a') ? 100 : 50) * fim.escalaX;
      expect(primeira.x).toBeGreaterThanOrEqual(80 - 0.1);
      expect(fim.x + larguraDaUltima).toBeLessThanOrEqual(280.1);
      expect((primeira.x + fim.x + larguraDaUltima) / 2).toBeCloseTo(180, 1);
      expect(primeira.y).toBe(50);
      expect(primeira.escalaY).toBeCloseTo(0.4);
    }
  });
  it('texto curto não engorda além de `estica`; o comprido estreita', () => {
    expect(comporLetreiro(ALFABETO, 'A', 'limpa', CAIXA)[0]!.escalaX).toBeCloseTo(0.4);
    expect(comporLetreiro(ALFABETO, 'A', 'limpa', { ...CAIXA, estica: 2 })[0]!.escalaX).toBeCloseTo(0.8);
    expect(comporLetreiro(ALFABETO, 'AAAAAAAAAA', 'limpa', CAIXA)[0]!.escalaX).toBeLessThan(0.2);
  });
  it('a banda usa a letra virada para fora de cada lado e cresce nas pontas com `arco`', () => {
    const postas = comporLetreiro(ALFABETO, 'AAAA', 'banda', { ...CAIXA, arco: 0.3 });
    expect(postas.map((l) => l.d)).toEqual(['esquerda', 'esquerda', 'direita', 'direita']);
    expect(postas[0]!.escalaY).toBeGreaterThan(postas[1]!.escalaY);
    expect(postas[0]!.escalaY).toBeCloseTo(postas[3]!.escalaY);
  });
  it('o pé do L passa por baixo da letra seguinte, menos na última', () => {
    const [l, t] = comporLetreiro(ALFABETO, 'LT', 'limpa', CAIXA);
    expect(t!.x - l!.x).toBeLessThan(100 * l!.escalaX * 0.7);
  });
  it('acento e cedilha têm letra própria; caractere sem desenho é pulado; vazio não desenha', () => {
    expect(comporLetreiro(ALFABETO, 'aç?a', 'limpa', CAIXA)).toHaveLength(3);
    expect(comporLetreiro(ALFABETO, '  ', 'limpa', CAIXA)).toEqual([]);
  });
});

it('linhasDoTitulo: uma linha até o limite; depois, duas parecidas, sem cortar palavra', () => {
  expect(linhasDoTitulo('Sem teto')).toEqual(['Sem teto']);
  expect(linhasDoTitulo('Sessenta semanas cheias')).toEqual(['Sessenta', 'semanas cheias']);
  expect(linhasDoTitulo('38º treino', 0)).toEqual(['38º', 'treino']);
  expect(linhasDoTitulo('Inconfundivelmente')).toEqual(['Inconfundivelmente']);
});
