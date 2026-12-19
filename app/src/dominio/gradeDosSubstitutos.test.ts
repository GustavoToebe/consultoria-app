import {
  arranjoDosSubstitutos, CARTAO_MINIMO, LARGURA_AO_LADO, LARGURA_UMA_LINHA, LARGURA_VALORES_AO_LADO, VAO_DA_GRADE,
} from './gradeDosSubstitutos';

/** A largura do bloco que dá a célula `c` em duas colunas (o inverso da conta da `Grade`). */
const blocoDeDuas = (c: number) => 2 * c + VAO_DA_GRADE + 1;

describe('arranjoDosSubstitutos', () => {
  it('sem medida ainda: 1 coluna, em duas linhas', () => {
    expect(arranjoDosSubstitutos(0)).toMatchObject({ colunas: 1, celula: 0, cartao: 'duasLinhas' });
  });
  it('celular: 1 coluna em duas linhas', () => {
    expect(arranjoDosSubstitutos(260)).toMatchObject({ colunas: 1, cartao: 'duasLinhas' });
    expect(arranjoDosSubstitutos(CARTAO_MINIMO)).toMatchObject({ colunas: 1, cartao: 'duasLinhas' });
  });
  it('2 colunas quando a célula cabe o cartão mínimo (o vão e o meio pixel da Grade descontados)', () => {
    expect(arranjoDosSubstitutos(blocoDeDuas(CARTAO_MINIMO) - 1).colunas).toBe(1);
    expect(arranjoDosSubstitutos(blocoDeDuas(CARTAO_MINIMO))).toMatchObject({ colunas: 2, celula: CARTAO_MINIMO, cartao: 'duasLinhas' });
  });
  it('a célula escolhe o cartão: duas linhas, valores ao lado e uma linha só', () => {
    expect(arranjoDosSubstitutos(blocoDeDuas(LARGURA_VALORES_AO_LADO) - 1).cartao).toBe('duasLinhas');
    expect(arranjoDosSubstitutos(blocoDeDuas(LARGURA_VALORES_AO_LADO)).cartao).toBe('valoresAoLado');
    expect(arranjoDosSubstitutos(blocoDeDuas(LARGURA_UMA_LINHA) - 1).cartao).toBe('valoresAoLado');
    expect(arranjoDosSubstitutos(blocoDeDuas(LARGURA_UMA_LINHA)).cartao).toBe('umaLinha');
  });
  it('a mesma altura para todas as células do arranjo; a linha só é a mais baixa', () => {
    const [uma, lado, duas] = [blocoDeDuas(LARGURA_UMA_LINHA), blocoDeDuas(LARGURA_VALORES_AO_LADO), blocoDeDuas(CARTAO_MINIMO)].map((l) => arranjoDosSubstitutos(l).altura);
    expect(uma).toBeLessThan(lado!);
    expect(lado).toBeLessThan(duas!);
  });
  it('ao lado de "Quanto" só quando cabe um cartão de uma linha só', () => {
    expect(LARGURA_AO_LADO).toBeGreaterThanOrEqual(LARGURA_UMA_LINHA);
  });
});
