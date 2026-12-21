import { larguraDoBalao, LIMITE_DA_DICA, lugarDoBalao, textoPedePopover, type LugarDoBalao, type Retangulo, type Tamanho } from './lugarDoBalao';

const JANELA: Tamanho = { largura: 1280, altura: 720 };
const BALAO: Tamanho = { largura: 320, altura: 200 };

/** O retângulo que o balão ocupa, para conferir que fica inteiro na janela (com a margem). */
function dentro(l: LugarDoBalao, balao: Tamanho, janela: Tamanho, margem = 8) {
  const altura = l.alturaMaxima ?? balao.altura;
  const largura = Math.min(balao.largura, janela.largura - 2 * margem);
  return l.esquerda >= margem && l.topo >= margem && l.esquerda + largura <= janela.largura - margem && l.topo + altura <= janela.altura - margem;
}

describe('lugarDoBalao', () => {
  it('no meio da tela abre abaixo, alinhado ao início do alvo', () => {
    const ancora: Retangulo = { x: 400, y: 100, w: 44, h: 44 };
    expect(lugarDoBalao(ancora, BALAO, JANELA)).toEqual({ esquerda: 400, topo: 148, lado: 'abaixo' });
  });

  it('perto da borda direita desliza para a esquerda e fica inteiro na janela', () => {
    const ancora: Retangulo = { x: 1250, y: 100, w: 24, h: 24 };
    const l = lugarDoBalao(ancora, BALAO, JANELA);
    expect(l.esquerda).toBe(1280 - 8 - 320);
    expect(dentro(l, BALAO, JANELA)).toBe(true);
  });

  it('perto da borda esquerda (alinhado ao fim ou ao meio) desliza para a direita', () => {
    const ancora: Retangulo = { x: 2, y: 100, w: 24, h: 24 };
    expect(lugarDoBalao(ancora, BALAO, JANELA, { alinhar: 'fim' }).esquerda).toBe(8);
    expect(lugarDoBalao(ancora, BALAO, JANELA, { alinhar: 'centro' }).esquerda).toBe(8);
  });

  it('perto de baixo vira para cima', () => {
    const ancora: Retangulo = { x: 400, y: 650, w: 44, h: 44 };
    const l = lugarDoBalao(ancora, BALAO, JANELA);
    expect(l).toEqual({ esquerda: 400, topo: 650 - 4 - 200, lado: 'acima' });
    expect(dentro(l, BALAO, JANELA)).toBe(true);
  });

  it('pedido acima, perto do topo, vira para baixo', () => {
    const ancora: Retangulo = { x: 400, y: 20, w: 44, h: 44 };
    expect(lugarDoBalao(ancora, BALAO, JANELA, { lado: 'acima' }).lado).toBe('abaixo');
  });

  it('sem espaço em nenhum lado: o lado com mais espaço e a altura que cabe, sem sair da janela', () => {
    const alto: Tamanho = { largura: 320, altura: 600 };
    const ancora: Retangulo = { x: 400, y: 300, w: 44, h: 44 };
    const l = lugarDoBalao(ancora, alto, JANELA);
    expect(l.lado).toBe('abaixo');
    expect(l.alturaMaxima).toBe(720 - 8 - (300 + 44 + 4));
    expect(dentro(l, alto, JANELA)).toBe(true);
  });

  it('janela estreita (celular): a largura cabe nas margens e o balão não estoura', () => {
    const celular: Tamanho = { largura: 300, altura: 640 };
    expect(larguraDoBalao(320, celular.largura)).toBe(284);
    const l = lugarDoBalao({ x: 250, y: 100, w: 44, h: 44 }, BALAO, celular);
    expect(l.esquerda).toBe(8);
    expect(dentro(l, BALAO, celular)).toBe(true);
  });

  it('dentro de um modal estreito com overflow: vale a janela, não o modal (o balão mora num portal)', () => {
    // Modal de 480 px no meio da janela (400 a 880); o ⓘ encostado na borda direita dele.
    const ancora: Retangulo = { x: 846, y: 200, w: 44, h: 44 };
    const l = lugarDoBalao(ancora, BALAO, JANELA);
    expect(l.esquerda + BALAO.largura).toBeGreaterThan(880);
    expect(dentro(l, BALAO, JANELA)).toBe(true);
  });
});

describe('textoPedePopover', () => {
  it('até ~2 linhas fica dica; mais longo ou com quebra de linha vira popover', () => {
    expect(textoPedePopover('Abrir o WhatsApp não envia nada: registre o contato numa nota.')).toBe(false);
    expect(textoPedePopover('x'.repeat(LIMITE_DA_DICA))).toBe(false);
    expect(textoPedePopover('x'.repeat(LIMITE_DA_DICA + 1))).toBe(true);
    expect(textoPedePopover('Ordem:\n1. Ler.')).toBe(true);
  });
});
