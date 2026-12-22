import { deslocamentoParaVer, destinoDaRoda, destinoDaSeta, ladosEscondidos, LIMIAR_DO_ARRASTO, passouDoLimiar } from './rolagemHorizontal';

const VISTA = { x: 0, largura: 360 };

describe('deslocamentoParaVer', () => {
  it('aba já inteira à vista (fora do esmaecido) não rola', () => {
    expect(deslocamentoParaVer({ x: 100, largura: 80 }, VISTA, 28, 900)).toBeNull();
  });

  it('aba cortada à direita rola até ela aparecer inteira, com a folga do esmaecido', () => {
    expect(deslocamentoParaVer({ x: 400, largura: 120 }, VISTA, 28, 900)).toBe(400 + 120 + 28 - 360);
  });

  it('aba escondida à esquerda volta até o começo dela, menos a folga, sem passar de 0', () => {
    expect(deslocamentoParaVer({ x: 200, largura: 80 }, { x: 300, largura: 360 }, 28, 900)).toBe(172);
    expect(deslocamentoParaVer({ x: 10, largura: 80 }, { x: 300, largura: 360 }, 28, 900)).toBe(0);
  });

  it('não passa do fim do conteúdo e alinha pelo começo a aba mais larga que a vista', () => {
    expect(deslocamentoParaVer({ x: 800, largura: 100 }, VISTA, 28, 900)).toBe(540);
    expect(deslocamentoParaVer({ x: 400, largura: 500 }, VISTA, 28, 2000)).toBe(372);
    // Cabe, mas não com a folga inteira: divide o que sobra.
    expect(deslocamentoParaVer({ x: 400, largura: 340 }, VISTA, 28, 2000)).toBe(390);
  });
});

describe('ladosEscondidos', () => {
  it('faixa que cabe (ou sobra de 1 px do arredondamento) não tem lado escondido', () => {
    expect(ladosEscondidos(0, 360, 360)).toEqual({ esquerda: false, direita: false });
    expect(ladosEscondidos(0, 360, 361)).toEqual({ esquerda: false, direita: false });
  });

  it('no começo só a direita; no meio os dois; no fim só a esquerda', () => {
    expect(ladosEscondidos(0, 300, 500)).toEqual({ esquerda: false, direita: true });
    expect(ladosEscondidos(100, 300, 500)).toEqual({ esquerda: true, direita: true });
    expect(ladosEscondidos(200, 300, 500)).toEqual({ esquerda: true, direita: false });
    expect(ladosEscondidos(199.5, 300, 500)).toEqual({ esquerda: true, direita: false });
  });
});

describe('passouDoLimiar (arrasto vs clique)', () => {
  it('abaixo do limiar é clique, nos dois sentidos; a partir dele é arrasto', () => {
    expect(passouDoLimiar(0)).toBe(false);
    expect(passouDoLimiar(LIMIAR_DO_ARRASTO - 1)).toBe(false);
    expect(passouDoLimiar(-(LIMIAR_DO_ARRASTO - 1))).toBe(false);
    expect(passouDoLimiar(LIMIAR_DO_ARRASTO)).toBe(true);
    expect(passouDoLimiar(-40)).toBe(true);
  });
});

describe('destinoDaRoda', () => {
  it('a roda vertical rola na horizontal; o eixo que mais andou vence', () => {
    expect(destinoDaRoda(0, 300, 900, 0, 100)).toBe(100);
    expect(destinoDaRoda(100, 300, 900, -60, 10)).toBe(40);
  });

  it('linhas viram px e o destino fica entre 0 e o fim', () => {
    expect(destinoDaRoda(0, 300, 900, 0, 3, 1)).toBe(48);
    expect(destinoDaRoda(550, 300, 900, 0, 200)).toBe(600);
    expect(destinoDaRoda(30, 300, 900, 0, -200)).toBe(0);
  });

  it('sem para onde ir (cabe, ou já na ponta daquele lado) devolve null e a página rola', () => {
    expect(destinoDaRoda(0, 300, 300, 0, 100)).toBeNull();
    expect(destinoDaRoda(0, 300, 900, 0, -100)).toBeNull();
    expect(destinoDaRoda(600, 300, 900, 0, 100)).toBeNull();
    expect(destinoDaRoda(100, 300, 900, 0, 0)).toBeNull();
  });
});

describe('destinoDaSeta', () => {
  it('anda 80% da vista, sem passar das pontas', () => {
    expect(destinoDaSeta('direita', 0, 300, 900)).toBe(240);
    expect(destinoDaSeta('direita', 500, 300, 900)).toBe(600);
    expect(destinoDaSeta('esquerda', 100, 300, 900)).toBe(0);
  });
});
