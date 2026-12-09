import { LARGURA_PARA_A_PREVIA_AO_LADO_NA_MOBILIDADE as AO_LADO, LARGURA_UTIL_DOS_ITENS, lugarDaPreviaDoItem, previaAoVivoNaLinha, secaoEmEdicao } from './colunasDaMobilidade';

describe('lugarDaPreviaDoItem', () => {
  test('ao lado sempre que cabe, nas duas preferências que mostram; Sempre minimizada nunca mostra', () => {
    for (const largura of [AO_LADO, 950, LARGURA_UTIL_DOS_ITENS]) {
      expect(lugarDaPreviaDoItem('AUTOMATICA', largura)).toBe('lado');
      expect(lugarDaPreviaDoItem('SEMPRE_ABERTA', largura)).toBe('lado');
      expect(lugarDaPreviaDoItem('SEMPRE_MINIMIZADA', largura)).toBe('minimizada');
    }
  });
  test('sem lugar ao lado (ou sem medida): a Automática minimiza e a Sempre aberta vai embaixo', () => {
    for (const largura of [null, 390, AO_LADO - 1]) {
      expect(lugarDaPreviaDoItem('AUTOMATICA', largura)).toBe('minimizada');
      expect(lugarDaPreviaDoItem('SEMPRE_ABERTA', largura)).toBe('embaixo');
    }
  });
  test('a régua cabe dentro da largura útil da lista (senão a prévia nunca iria ao lado)', () => {
    expect(AO_LADO).toBeLessThan(LARGURA_UTIL_DOS_ITENS);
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
