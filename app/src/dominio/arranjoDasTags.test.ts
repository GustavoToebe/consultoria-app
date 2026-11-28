import { LARGURA_DA_TELA_DAS_TAGS, larguraDoPainelDaTag } from './arranjoDasTags';

describe('larguraDoPainelDaTag', () => {
  it('na faixa compacta (área < 1024, também antes da medida) o painel vira folha', () => {
    expect(larguraDoPainelDaTag('compacta', 0)).toBeNull();
    expect(larguraDoPainelDaTag('compacta', 1500)).toBeNull();
  });

  it('a lista cresce primeiro até 1000; depois o painel, de 400 até 520', () => {
    expect(larguraDoPainelDaTag('normal', 992)).toBe(400);
    expect(larguraDoPainelDaTag('normal', 1424)).toBe(400);
    expect(larguraDoPainelDaTag('normal', 1484)).toBe(460);
    expect(larguraDoPainelDaTag('larga', 1544)).toBe(520);
    expect(larguraDoPainelDaTag('ultralarga', 3000)).toBe(520);
  });

  it('o bloco inteiro (e o cabeçalho) para em 1000 + 24 + 520', () => {
    expect(LARGURA_DA_TELA_DAS_TAGS).toBe(1544);
  });
});
