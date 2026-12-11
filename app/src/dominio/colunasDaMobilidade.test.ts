import { FOLGA_DO_ITEM_ABERTO, itemAbertoEmGrade, previaAoVivoNaLinha, secaoEmEdicao } from './colunasDaMobilidade';

describe('itemAbertoEmGrade (item aberto: Nome | Prescrição e Vídeo | miniatura lado a lado)', () => {
  test('lado a lado quando cada metade cabe rótulo, vão e um campo de 240 (124 + 16 + 240, duas vezes, mais 24)', () => {
    expect(itemAbertoEmGrade(784 + FOLGA_DO_ITEM_ABERTO, 124)).toBe(true);
    // 1920 com o menu aberto e o Resumo na 3ª coluna (~920 de lista) e 3440 (~2400).
    for (const lista of [920, 2400]) expect(itemAbertoEmGrade(lista, 124)).toBe(true);
  });
  test('estreito (390, 1280 sem a 3ª coluna) ou sem medida: um campo por linha', () => {
    for (const lista of [340, 700, 784 + FOLGA_DO_ITEM_ABERTO - 1]) expect(itemAbertoEmGrade(lista, 124)).toBe(false);
    expect(itemAbertoEmGrade(null, 124)).toBe(false);
  });
  test('texto grande alarga o rótulo e empilha antes', () => {
    expect(itemAbertoEmGrade(820, 124)).toBe(true);
    expect(itemAbertoEmGrade(820, 124 * 1.3)).toBe(false);
  });
});

describe('secaoEmEdicao', () => {
  const secoes = [{ uid: 'a' }, { uid: 'b' }];
  test('a escolhida, se existe; senão a primeira; sem seções, nenhuma', () => {
    expect(secaoEmEdicao(secoes, 'b')?.uid).toBe('b');
    expect(secaoEmEdicao(secoes, 'sumiu')?.uid).toBe('a');
    expect(secaoEmEdicao(secoes, null)?.uid).toBe('a');
    expect(secaoEmEdicao([], 'a')).toBeNull();
  });
});

describe('previaAoVivoNaLinha (ultralarga: índice + Resumo | seção | prévia do aluno)', () => {
  test('só com as três colunas ligadas e a linha a partir de 2300 px', () => {
    // 3440 (menu aberto e recolhido) e 2560 com o menu recolhido: a linha passa de 2300.
    for (const linha of [2300, 2392, 3088, 3272]) expect(previaAoVivoNaLinha(linha, true)).toBe(true);
    // 1920 e 2560 com o menu aberto (2272 de linha): as três colunas de sempre, com o Resumo à direita.
    for (const linha of [1632, 2272, 2299]) expect(previaAoVivoNaLinha(linha, true)).toBe(false);
  });
  test('sem as três colunas (preferência, faixa) ou sem medida, nunca', () => {
    expect(previaAoVivoNaLinha(3088, false)).toBe(false);
    expect(previaAoVivoNaLinha(null, true)).toBe(false);
    expect(previaAoVivoNaLinha(undefined, true)).toBe(false);
  });
});
