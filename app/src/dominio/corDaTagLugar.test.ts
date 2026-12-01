import { lugarDoSeletorDeCor } from './corDaTagLugar';

const CAIXA = { largura: 304, altura: 480 };
type Ret = { x: number; y: number; w: number; h: number };
const sobrepoe = (a: Ret, b: Ret) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('lugar da caixa "Cor personalizada"', () => {
  it('cabe embaixo da linha: fica no vão do painel, alinhada ao botão sem passar da borda direita da linha', () => {
    // 2560 × 1440: o "Personalizada" no fim da linha; a caixa recua para dentro da linha (não passa do painel).
    const area = { x: 1910, y: 340, w: 598, h: 36 };
    const botao = { x: 2274, y: 342, w: 132, h: 32 };
    expect(lugarDoSeletorDeCor(botao, area, CAIXA, { largura: 2560, altura: 1440 })).toEqual({ esquerda: 2204, topo: 384, alturaMaxima: 1408 });
  });

  it('sem lugar embaixo nem em cima (1366 × 768): abre à esquerda da linha, sem cobrir botão nem atalhos', () => {
    const area = { x: 876, y: 340, w: 438, h: 76 };
    const botao = { x: 876, y: 384, w: 132, h: 32 };
    const lugar = lugarDoSeletorDeCor(botao, area, CAIXA, { largura: 1366, altura: 768 });
    expect(lugar).toEqual({ esquerda: 564, topo: 272, alturaMaxima: 736 });
    expect(sobrepoe({ x: lugar.esquerda, y: lugar.topo, w: CAIXA.largura, h: CAIXA.altura }, area)).toBe(false);
  });

  it('em cima quando só cabe em cima', () => {
    const area = { x: 900, y: 700, w: 440, h: 36 };
    expect(lugarDoSeletorDeCor(area, area, CAIXA, { largura: 1366, altura: 900 })).toEqual({ esquerda: 900, topo: 212, alturaMaxima: 868 });
  });

  it('celular sem lugar inteiro: vai para o lado do botão com mais espaço e encolhe (rola por dentro)', () => {
    const area = { x: 16, y: 300, w: 358, h: 76 };
    const botao = { x: 16, y: 344, w: 132, h: 32 };
    expect(lugarDoSeletorDeCor(botao, area, { largura: 304, altura: 520 }, { largura: 390, altura: 844 })).toEqual({ esquerda: 16, topo: 384, alturaMaxima: 444 });
  });

  it('em qualquer largura de 360 a 3440 e altura de 500 a 1440: inteira na janela (16 px) e nunca sobre o botão', () => {
    for (const largura of [360, 390, 768, 1024, 1366, 1920, 2560, 3440]) {
      for (const altura of [500, 640, 768, 844, 900, 1080, 1440]) {
        const caixa = { largura: Math.min(304, largura - 32), altura: 480 };
        for (const y of [80, altura / 2, altura - 120]) {
          const area = { x: Math.max(16, largura - 520), y, w: Math.min(488, largura - 32), h: 76 };
          const botao = { x: area.x, y: y + 44, w: 132, h: 32 };
          const l = lugarDoSeletorDeCor(botao, area, caixa, { largura, altura });
          const h = Math.min(caixa.altura, l.alturaMaxima);
          expect(l.esquerda).toBeGreaterThanOrEqual(16);
          expect(l.topo).toBeGreaterThanOrEqual(16);
          expect(l.esquerda + caixa.largura).toBeLessThanOrEqual(largura - 16);
          expect(l.topo + h).toBeLessThanOrEqual(altura - 16);
          expect(sobrepoe({ x: l.esquerda, y: l.topo, w: caixa.largura, h }, botao)).toBe(false);
        }
      }
    }
  });
});
