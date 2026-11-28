import { BLOCO_DA_MOBILIDADE, colunasDaMobilidade, secaoEmEdicao } from './colunasDaMobilidade';

describe('secaoEmEdicao', () => {
  const secoes = [{ uid: 'a' }, { uid: 'b' }];
  test('a escolhida, se existe; senão a primeira; sem seções, nenhuma', () => {
    expect(secaoEmEdicao(secoes, 'b')?.uid).toBe('b');
    expect(secaoEmEdicao(secoes, 'sumiu')?.uid).toBe('a');
    expect(secaoEmEdicao(secoes, null)?.uid).toBe('a');
    expect(secaoEmEdicao([], 'a')).toBeNull();
  });
});

/** A linha medida = o bloco (no teto de 2428) menos nada: a `LinhaComPrevia` ocupa a largura toda do bloco. */
describe('colunasDaMobilidade (índice 260 | 24 | seção até 1400 | 24 | prévia de 440 a 720)', () => {
  test('o bloco para na soma dos máximos, como o questionário', () => {
    expect(BLOCO_DA_MOBILIDADE).toBe(2428);
  });

  test('sem medida, nada (a tela usa o palpite)', () => {
    expect(colunasDaMobilidade(null)).toBeNull();
  });

  // [linha, editor, prévia, sobra]: 1366 e 1600 de janela ficam em duas colunas; 1920 abre a prévia no mínimo; 2560 já
  // tem a seção no máximo e a prévia cresce; o bloco de 2428 (3440) fica com tudo no máximo e nada sobra na linha.
  const casos: [number, number, number, number][] = [
    [1094, 810, 0, 0],
    [1439, 1155, 0, 0],
    [1440, 692, 440, 0],
    [1633, 885, 440, 0],
    [2224, 1400, 516, 0],
    [2428, 1400, 720, 0],
  ];
  for (const [linha, editor, previa, sobra] of casos) {
    test(`linha de ${linha}: seção ${editor}, prévia ${previa}`, () => {
      expect(colunasDaMobilidade(linha)).toEqual({ indice: 260, editor, previa, vao: 24, sobra });
    });
  }

  test('a fração do onLayout fica na sobra, nunca numa coluna', () => {
    expect(colunasDaMobilidade(1633.6)).toMatchObject({ editor: 885, previa: 440 });
    expect(colunasDaMobilidade(1633.6)!.sobra).toBeCloseTo(0.6);
  });
});
