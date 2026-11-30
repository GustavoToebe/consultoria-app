import { larguraMaximaDoConteudo } from './larguraDoConteudo';
import { LARGURA_DA_TELA_DAS_TAGS, larguraDoPainelDaTag } from './arranjoDasTags';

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
    ['larga', 2512, 640],
    ['ultralarga', 3344, 640],
  ] as const)('%s, %i px: painel de %i', (faixa, largura, painel) => {
    expect(larguraDoPainelDaTag(faixa, largura)).toBe(painel);
  });

  it('sem teto que centraliza: Automática sem teto, Limitada em 1800', () => {
    expect(larguraMaximaDoConteudo(LARGURA_DA_TELA_DAS_TAGS, 'AUTOMATICA')).toBeUndefined();
    expect(larguraMaximaDoConteudo(LARGURA_DA_TELA_DAS_TAGS, 'LIMITADA')).toBe(1800);
  });
});
