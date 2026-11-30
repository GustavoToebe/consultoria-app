import {
  aparenciaDoChip, COR_PADRAO_DA_TAG, DEGRADE_DA_MATIZ, hexDaTag, hexParaHsv, hsvDoHex, hsvParaHex, lerHex, mesmaCor, nomeDaMatiz, passoDoHsv,
  textoDaMatiz, textoDoQuadrado,
} from './corDaTag';

describe('hex da tag', () => {
  it('válido sai em maiúsculas; fora do formato (nome antigo, 3 dígitos, nulo) cai no cinza', () => {
    expect(hexDaTag('#2b6cd0')).toBe('#2B6CD0');
    for (const ruim of ['AZUL', '#abc', '2B6CD0', '', null, undefined]) expect(hexDaTag(ruim)).toBe(COR_PADRAO_DA_TAG);
    expect(mesmaCor('#2b6cd0', '#2B6CD0')).toBe(true);
    expect(mesmaCor('AZUL', 'AZUL')).toBe(false);
  });

  it('o campo aceita espaços, sem "#", 3 ou 6 dígitos e qualquer caixa', () => {
    expect(lerHex(' #2b6cd0 ')).toBe('#2B6CD0');
    expect(lerHex('2B6CD0')).toBe('#2B6CD0');
    expect(lerHex('#fa0')).toBe('#FFAA00');
    expect(lerHex('2B 6C D0')).toBe('#2B6CD0');
    for (const ruim of ['', '#', '#2B6CD', '#GG0000', '#2B6CD0F']) expect(lerHex(ruim)).toBeNull();
  });
});

describe('hex ↔ HSV', () => {
  it('converte os cantos e volta ao mesmo hex', () => {
    expect(hexParaHsv('#FF0000')).toEqual({ h: 0, s: 100, v: 100 });
    expect(hexParaHsv('#000000')).toEqual({ h: 0, s: 0, v: 0 });
    expect(hexParaHsv('#FFFFFF')).toEqual({ h: 0, s: 0, v: 100 });
    expect(hsvParaHex({ h: 120, s: 100, v: 100 })).toBe('#00FF00');
    expect(hsvParaHex({ h: 240, s: 100, v: 100 })).toBe('#0000FF');
    for (const hex of ['#6B7280', '#D92D20', '#2B6CD0', '#C02E93', '#123456', '#FEDCBA', '#808080']) expect(hsvParaHex(hexParaHsv(hex))).toBe(hex);
  });

  it('hex sem matiz (cinza, preto) mantém a matiz de antes: a barra não pula', () => {
    const antes = { h: 210, s: 50, v: 50 };
    expect(hsvDoHex('#000000', antes).h).toBe(210);
    expect(hsvDoHex('#808080', antes)).toMatchObject({ h: 210, s: 0 });
    expect(hsvDoHex('#FF0000', antes).h).toBe(0);
  });

  it('teclado: passo 1, Shift 10, preso de 0 a 100; a matiz dá a volta', () => {
    const c = { h: 355, s: 95, v: 3 };
    expect(passoDoHsv(c, 's', 1, true).s).toBe(100);
    expect(passoDoHsv(c, 'v', -1, true).v).toBe(0);
    expect(passoDoHsv(c, 'v', 1, false).v).toBe(4);
    expect(passoDoHsv(c, 'h', 1, true).h).toBe(5);
    expect(passoDoHsv({ ...c, h: 0 }, 'h', -1, false).h).toBe(359);
  });

  it('textos do leitor de tela', () => {
    expect(textoDaMatiz(210)).toBe('Matiz 210 graus, azul');
    expect(textoDoQuadrado({ h: 0, s: 44.6, v: 80 })).toBe('Saturação 45%, brilho 80%');
    expect([0, 30, 60, 120, 180, 220, 270, 320, 350].map(nomeDaMatiz)).toEqual(['vermelho', 'laranja', 'amarelo', 'verde', 'ciano', 'azul', 'roxo', 'rosa', 'vermelho']);
    expect(DEGRADE_DA_MATIZ).toBe('linear-gradient(to right, #FF0000, #FFFF00, #00FF00, #00FFFF, #0000FF, #FF00FF, #FF0000)');
  });
});

describe('aparência do chip', () => {
  it('fundo é a cor com 15% da superfície; texto preto ou branco contra o fundo; contorno só abaixo de 3:1', () => {
    expect(aparenciaDoChip('#2B6CD0', '#FFFFFF')).toEqual({ fundo: '#4B82D7', texto: '#000000', borda: null });
    // Amarelo claro some no cartão branco: ganha contorno na cor do texto.
    expect(aparenciaDoChip('#FFF59D', '#FFFFFF')).toMatchObject({ texto: '#000000', borda: '#000000' });
    // Azul-marinho some no cartão escuro.
    expect(aparenciaDoChip('#101830', '#0F0F0F')).toMatchObject({ texto: '#FFFFFF', borda: '#FFFFFF' });
    expect(aparenciaDoChip('AZUL', '#FFFFFF').fundo).toBe(aparenciaDoChip(COR_PADRAO_DA_TAG, '#FFFFFF').fundo);
  });
});
