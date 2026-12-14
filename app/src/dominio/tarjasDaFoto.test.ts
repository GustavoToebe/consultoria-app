import {
  desfazer, emPixels, escalarTarja, historicoVazio, LADO_MINIMO, limitarTarja, moverPelaTela, moverTarja, moverTarjaPorTeclado,
  novaTarja, podeDesfazer, redimensionarPelaTela, redimensionarTarja, registrar, retangulosParaPintar, rotuloDaTarja, semTarja,
  trocarTarja, type Tarja,
} from './tarjasDaFoto';

const dentro = (t: Tarja) => {
  expect(t.x).toBeGreaterThanOrEqual(0);
  expect(t.y).toBeGreaterThanOrEqual(0);
  expect(t.x + t.largura).toBeLessThanOrEqual(1 + 1e-9);
  expect(t.y + t.altura).toBeLessThanOrEqual(1 + 1e-9);
  expect(t.largura).toBeGreaterThanOrEqual(LADO_MINIMO);
  expect(t.altura).toBeGreaterThanOrEqual(LADO_MINIMO);
};

describe('novaTarja', () => {
  it('rosto nasce em cima, ao centro, mais alto que largo na tela', () => {
    const t = novaTarja('rosto', 'a', 3 / 4);
    dentro(t);
    expect(t.x + t.largura / 2).toBeCloseTo(0.5);
    expect(t.y).toBeCloseTo(0.04);
    // Na tela (quadro 3:4): largura 0,34 × 3 = 1,02; altura 0,32 × 4 = 1,28.
    expect(t.altura * 4).toBeGreaterThan(t.largura * 3);
  });

  it('partes íntimas nascem no meio, mais largas que altas', () => {
    const t = novaTarja('intimas', 'b', 3 / 4);
    dentro(t);
    expect(t.x + t.largura / 2).toBeCloseTo(0.5);
    expect(t.y + t.altura / 2).toBeCloseTo(0.5);
    expect(t.altura * 4).toBeLessThan(t.largura * 3);
  });

  it('quadro muito largo ou proporção inválida continua dentro do quadro', () => {
    dentro(novaTarja('rosto', 'c', 10));
    dentro(novaTarja('intimas', 'd', 0));
    dentro(novaTarja('rosto', 'e', Number.NaN));
  });
});

describe('limites', () => {
  const t: Tarja = { id: 't', tipo: 'rosto', x: 0.4, y: 0.4, largura: 0.2, altura: 0.2 };

  it('mover para fora empurra para dentro sem mudar o tamanho', () => {
    const m = moverTarja(t, 5, -5);
    expect(m).toMatchObject({ x: 0.8, y: 0, largura: 0.2, altura: 0.2 });
  });

  it('redimensionar para na borda e no mínimo', () => {
    expect(redimensionarTarja(t, 5, 5)).toMatchObject({ x: 0.4, y: 0.4, largura: 0.6, altura: 0.6 });
    expect(redimensionarTarja(t, -5, -5)).toMatchObject({ largura: LADO_MINIMO, altura: LADO_MINIMO });
  });

  it('escalar mantém o centro e não passa do quadro', () => {
    const e = escalarTarja(t, 1.5);
    expect(e.x + e.largura / 2).toBeCloseTo(0.5);
    expect(e.largura).toBeCloseTo(0.3);
    dentro(escalarTarja(t, 100));
    expect(escalarTarja(t, 100)).toMatchObject({ x: 0, y: 0, largura: 1, altura: 1 });
  });

  it('limitar corrige valores fora de faixa', () => {
    dentro(limitarTarja({ id: 'x', tipo: 'intimas', x: -1, y: 2, largura: 3, altura: 0 }));
  });

  it('teclado anda 2% (Shift 10%)', () => {
    expect(moverTarjaPorTeclado(t, 1, 0, false).x).toBeCloseTo(0.42);
    expect(moverTarjaPorTeclado(t, 0, -1, true).y).toBeCloseTo(0.3);
  });
});

describe('tela para frações', () => {
  const t: Tarja = { id: 't', tipo: 'rosto', x: 0.1, y: 0.1, largura: 0.2, altura: 0.2 };
  const caixa = { largura: 300, altura: 400 };

  it('arrasto em px vira fração do quadro na tela', () => {
    const m = moverPelaTela(t, 30, 40, caixa);
    expect(m.x).toBeCloseTo(0.2);
    expect(m.y).toBeCloseTo(0.2);
    expect(redimensionarPelaTela(t, 60, -400, caixa)).toMatchObject({ largura: expect.closeTo(0.4), altura: LADO_MINIMO });
  });

  it('caixa sem tamanho não mexe', () => {
    expect(moverPelaTela(t, 30, 40, { largura: 0, altura: 0 })).toBe(t);
    expect(redimensionarPelaTela(t, 30, 40, { largura: 0, altura: 10 })).toBe(t);
  });
});

describe('emPixels', () => {
  it('arredonda para fora: nenhuma linha da borda fica descoberta', () => {
    const t: Tarja = { id: 't', tipo: 'rosto', x: 0.101, y: 0.249, largura: 0.3, altura: 0.25 };
    expect(emPixels(t, 1000, 401)).toEqual({ x: 101, y: 99, largura: 300, altura: 102 });
  });

  it('fica sempre dentro da imagem', () => {
    const t: Tarja = { id: 't', tipo: 'intimas', x: 0.9, y: 0.9, largura: 0.5, altura: 0.5 };
    expect(emPixels(t, 200, 100)).toEqual({ x: 180, y: 90, largura: 20, altura: 10 });
    expect(emPixels({ ...t, x: 0, y: 0, largura: 1, altura: 1 }, 267, 200)).toEqual({ x: 0, y: 0, largura: 267, altura: 200 });
  });

  it('a lista para pintar tira as vazias', () => {
    const t: Tarja = { id: 't', tipo: 'rosto', x: 0.2, y: 0.2, largura: 0.1, altura: 0.1 };
    expect(retangulosParaPintar([t], 0, 0)).toEqual([]);
    expect(retangulosParaPintar([t], 100, 100)).toEqual([{ x: 20, y: 20, largura: 10, altura: 10 }]);
  });
});

describe('desfazer', () => {
  const a = novaTarja('rosto', 'a', 1);
  const b = novaTarja('intimas', 'b', 1);

  it('volta um passo por vez até o começo', () => {
    let h = historicoVazio();
    expect(podeDesfazer(h)).toBe(false);
    h = registrar(h, [a]);
    h = registrar(h, [a, b]);
    h = registrar(h, trocarTarja(h.atual, moverTarja(b, 0.1, 0)));
    h = registrar(h, semTarja(h.atual, 'a'));
    expect(h.atual.map((t) => t.id)).toEqual(['b']);
    h = desfazer(h);
    expect(h.atual.map((t) => t.id)).toEqual(['a', 'b']);
    expect(h.atual[1].x).toBeCloseTo(b.x + 0.1);
    h = desfazer(desfazer(h));
    expect(h.atual).toEqual([a]);
    h = desfazer(h);
    expect(h.atual).toEqual([]);
    expect(podeDesfazer(h)).toBe(false);
    expect(desfazer(h)).toBe(h);
  });

  it('a mesma lista não vira passo', () => {
    const h = registrar(historicoVazio(), [a]);
    expect(registrar(h, h.atual)).toBe(h);
  });
});

it('rótulo numera só quando há mais de uma do mesmo tipo', () => {
  const r1 = novaTarja('rosto', '1', 1);
  const r2 = novaTarja('rosto', '2', 1);
  const i = novaTarja('intimas', '3', 1);
  expect(rotuloDaTarja([r1, i], r1)).toBe('Tarja do rosto');
  expect(rotuloDaTarja([r1, i], i)).toBe('Tarja das partes íntimas');
  expect(rotuloDaTarja([r1, r2, i], r2)).toBe('Tarja 2 do rosto');
});
