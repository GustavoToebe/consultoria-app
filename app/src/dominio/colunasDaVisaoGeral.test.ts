import { LARGURA_COLUNA_DE_APOIO, PROPORCAO_DA_PRINCIPAL, quebrasNaColunaDeApoio, visaoGeralComColunaDeApoio } from './colunasDaVisaoGeral';

// tela larga: revisão (24/11); sem faixa vazia (08/12)
describe('visaoGeralComColunaDeApoio', () => {
  it('abre a coluna de apoio quando a parte dela (1 de 4, sem o vão) chega a 480 px', () => {
    expect(visaoGeralComColunaDeApoio(0)).toBe(false);
    // 1920 com o menu aberto (~1632 px de conteúdo) e recolhido (~1800): uma coluna, na largura toda.
    expect(visaoGeralComColunaDeApoio(1632)).toBe(false);
    expect(visaoGeralComColunaDeApoio(1935)).toBe(false);
    expect(visaoGeralComColunaDeApoio(1936)).toBe(true);
    // 2560 com o menu aberto (~2270 px): antes ficava em uma coluna presa em 1800, com ~490 px vazios ao lado.
    expect(visaoGeralComColunaDeApoio(2270)).toBe(true);
    // 3440 com o menu aberto (~3104 px).
    expect(visaoGeralComColunaDeApoio(3104)).toBe(true);
  });
  it('em "Limitada" o conteúdo para em 1800 e a coluna não abre', () => {
    expect(visaoGeralComColunaDeApoio(1800)).toBe(false);
  });
  it('a coluna de apoio nunca fica mais estreita que o mínimo dela', () => {
    for (const largura of [1936, 2270, 3104]) {
      expect((largura - 16) / (PROPORCAO_DA_PRINCIPAL + 1)).toBeGreaterThanOrEqual(LARGURA_COLUNA_DE_APOIO);
    }
  });
});

// sem faixa vazia embaixo das colunas (09/12)
describe('quebrasNaColunaDeApoio', () => {
  it('principal (quem deve e o mês a mês) mais alta que as previsões: as quebras vão para a coluna de apoio', () => {
    expect(quebrasNaColunaDeApoio(1100, 800)).toBe(true);
  });
  it('principal mais baixa que as previsões, e antes de medir: as quebras ficam embaixo do mês a mês', () => {
    expect(quebrasNaColunaDeApoio(290, 800)).toBe(false);
    expect(quebrasNaColunaDeApoio(800, 800)).toBe(false);
    expect(quebrasNaColunaDeApoio(0, 0)).toBe(false);
  });
});
