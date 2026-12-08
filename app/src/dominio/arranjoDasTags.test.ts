import { larguraMaximaDoConteudo } from './larguraDoConteudo';
import { colunasDasTags, LARGURA_DA_TELA_DAS_TAGS, larguraDaGradeDeTags, larguraDoPainelDaTag, painelDaTagEmDuas } from './arranjoDasTags';

describe('larguraDoPainelDaTag', () => {
  it('na faixa compacta (área < 1024, também antes da medida) o painel vira folha', () => {
    expect(larguraDoPainelDaTag('compacta', 0)).toBeNull();
    expect(larguraDoPainelDaTag('compacta', 1500)).toBeNull();
  });

  it.each([
    // [faixa, largura do conteúdo, painel]: um terço da área, de 480 a 640; a lista fica com o resto e cresce sempre.
    ['normal', 992, 480],
    ['normal', 1232, 480],
    ['normal', 1552, 509],
    ['larga', 1872, 616],
    ['larga', 1999, 640],
    // Área larga: o painel alarga (30% da área, de 880 a 1040) e os campos dele vão em duas colunas.
    ['larga', 2000, 880],
    ['larga', 2512, 880],
    ['ultralarga', 3088, 926],
    ['ultralarga', 3600, 1040],
  ] as const)('%s, %i px: painel de %i', (faixa, largura, painel) => {
    expect(larguraDoPainelDaTag(faixa, largura)).toBe(painel);
  });

  it('sem teto que centraliza: Automática sem teto, Limitada em 1800', () => {
    expect(larguraMaximaDoConteudo(LARGURA_DA_TELA_DAS_TAGS, 'AUTOMATICA')).toBeUndefined();
    expect(larguraMaximaDoConteudo(LARGURA_DA_TELA_DAS_TAGS, 'LIMITADA')).toBe(1800);
  });

  it('campos do painel em duas colunas só no painel largo', () => {
    expect(painelDaTagEmDuas(null)).toBe(false);
    expect(painelDaTagEmDuas(640)).toBe(false);
    expect(painelDaTagEmDuas(880)).toBe(true);
  });
});

describe('larguraDaGradeDeTags', () => {
  it('o conteúdo menos o painel com o vão (quando há painel) e o recuo do cartão da lista; nunca negativa', () => {
    expect(larguraDaGradeDeTags(0, null)).toBe(0);
    // 390 de janela: a lista inteira, uma coluna.
    expect(colunasDasTags(larguraDaGradeDeTags(358, null))).toBe(1);
    // 1280 com o menu aberto (992 de conteúdo, painel de 480): 444 de grade, uma coluna; com o menu recolhido (1176), duas.
    expect(larguraDaGradeDeTags(992, 480)).toBe(444);
    expect(colunasDasTags(larguraDaGradeDeTags(1176, 480))).toBe(2);
    // 1920 (1632 de conteúdo, painel de 536): três; 3440 (3088, painel de 926): seis.
    expect(colunasDasTags(larguraDaGradeDeTags(1632, 536))).toBe(3);
    expect(colunasDasTags(larguraDaGradeDeTags(3088, 926))).toBe(6);
  });
});

describe('colunasDasTags', () => {
  it.each([
    // [largura da grade, colunas]: itens de 300 com vão de 8; sem medida, uma coluna.
    [0, 1], [Number.NaN, 1], [420, 1], [607, 1], [608, 2], [915, 2], [916, 3], [1236, 4], [2060, 6],
  ])('%d px: %i', (largura, colunas) => {
    expect(colunasDasTags(largura)).toBe(colunas);
  });
});
