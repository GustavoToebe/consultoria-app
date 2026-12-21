import { CODIGOS_DA_COR_DE_ACAO, contraste, coresDaAcao, misturar, PALETAS } from '../../tema/tokens';

/**
 * O ícone do `CartaoDeAviso` fica na cor do aviso sobre o círculo (a cor a 16% sobre o cartão): em todas as paletas, com
 * toda cor de ação (e a marca de uma cor ruim, como o amarelo), e com o âmbar do contrato, o ícone passa 3:1 sobre o círculo.
 */
describe.each(Object.entries(PALETAS))('cartão de aviso do Início (%s)', (_codigo, { cores, variante }) => {
  const circulo = (cor: string) => misturar(cores.superficie, cor, 0.16);
  it('âmbar do contrato e cinza da atualização', () => {
    expect(contraste(cores.atencao, circulo(cores.atencao))).toBeGreaterThanOrEqual(3);
    expect(contraste(cores.textoSuave, circulo(cores.textoSuave))).toBeGreaterThanOrEqual(3);
  });
  it.each(CODIGOS_DA_COR_DE_ACAO)('cor de ação %s', (opcao) => {
    for (const marca of ['#386CB8', '#FFFF00', '#1F2937']) {
      const { acao } = coresDaAcao(opcao, cores, variante, marca);
      expect(contraste(acao, circulo(acao))).toBeGreaterThanOrEqual(3);
    }
  });
});
