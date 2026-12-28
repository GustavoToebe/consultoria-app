import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  ajustePadrao,
  ajustesDoPedido,
  centralizarEm,
  ehPadrao,
  fatorDaRoda,
  geometriaNoFormato,
  girar,
  girarAjuste,
  girarNoFormato,
  janelaNaFoto,
  limitarAjuste,
  limitarEmTodos,
  limitesDoZoom,
  moverPorPixels,
  moverPorTeclado,
  passoDoTeclado,
  recorteFinal,
  textoDoZoom,
  zoomEm,
  zoomMinimo,
  zoomNoPonto,
  zoomPorPasso,
  ZOOM_MAXIMO,
  type Enquadramento,
  type Geometria,
  type Rotacao,
} from './enquadramento';

// Foto de 300×400 (retrato 3:4) em dois quadros estreitos, de metade da largura do Stories e do Feed.
const FOTO = { largura: 300, altura: 400 };
const STORIES = { largura: 536, altura: 1920 };
const FEED = { largura: 536, altura: 1350 };
const G: Geometria = { foto: FOTO, quadro: STORIES };

/** Ponto da foto girada que está sob um ponto do quadro (em fração). */
function pontoDaFoto(e: Enquadramento, g: Geometria, x: number, y: number) {
  const j = janelaNaFoto(e, g);
  return { x: j.x + x * j.largura, y: j.y + y * j.altura };
}

describe('enquadramento', () => {
  it('o padrão é cobrir centralizado, sem giro', () => {
    expect(ajustePadrao()).toEqual({ zoom: 1, centroX: 0.5, centroY: 0.5, rotacao: 0 });
    expect(ehPadrao(ajustePadrao())).toBe(true);
    expect(ehPadrao({ ...ajustePadrao(), rotacao: 90 })).toBe(false);
    expect(ehPadrao({ ...ajustePadrao(), zoom: 1.25 })).toBe(false);
  });

  it('zoom 1 recorta como o servidor fazia antes (cobrir, centralizado)', () => {
    const j = janelaNaFoto(ajustePadrao(), G);
    // s0 = max(536/300, 1920/400) = 4,8 → janela 111,67 × 400, centrada na largura.
    expect(j.altura).toBeCloseTo(400, 6);
    expect(j.largura).toBeCloseTo(536 / 4.8, 6);
    expect(j.x).toBeCloseTo(150 - 536 / 4.8 / 2, 6);
    expect(j.y).toBeCloseTo(0, 6);
    // `recorte` do servidor: 112 de largura (arredondado), x = (300 − 112) / 2 = 94.
    expect(Math.round(j.largura)).toBe(112);
    expect(Math.floor(j.x)).toBe(94);
  });

  it('limites do zoom: da foto inteira até 300%, também girada', () => {
    expect(limitesDoZoom(300, 400, 0, 536, 1920).minimo).toBeCloseTo((536 / 300) / (1920 / 400), 6);
    expect(limitesDoZoom(300, 400, 90, 536, 1920).minimo).toBeCloseTo((536 / 400) / (1920 / 300), 6);
    expect(limitesDoZoom(300, 400, 0, 536, 1920).maximo).toBe(3);
  });

  it('limitar prende zoom e centro, e fixa 0,5 no eixo em que a janela é maior que a foto', () => {
    expect(limitarAjuste({ ...ajustePadrao(), zoom: 9 }, G).zoom).toBe(3);
    const minimo = limitesDoZoom(300, 400, 0, 536, 1920).minimo;
    const afastado = limitarAjuste({ zoom: 0.01, centroX: 0.9, centroY: 0.1, rotacao: 0 }, G);
    expect(afastado.zoom).toBeCloseTo(minimo, 6);
    // Foto inteira: a janela passa da foto na altura e cabe exatamente na largura.
    expect(afastado.centroX).toBe(0.5);
    expect(afastado.centroY).toBe(0.5);
    // Zoom 1: a altura cabe exatamente (fixa), a largura pode andar até a borda da foto.
    const borda = limitarAjuste({ zoom: 1, centroX: 0, centroY: 0.9, rotacao: 0 }, G);
    expect(borda.centroY).toBe(0.5);
    expect(borda.centroX).toBeCloseTo(536 / 4.8 / 300 / 2, 6);
    const j = janelaNaFoto(borda, G);
    expect(j.x).toBeCloseTo(0, 6);
    expect(limitarAjuste({ zoom: 1, centroX: Number.NaN, centroY: 0.5, rotacao: 450 as Rotacao }, G)).toMatchObject({ centroX: 0.5, rotacao: 90 });
  });

  it('nos dois formatos, o zoom mínimo é o maior e o centro vale nos dois quadros', () => {
    const minStories = limitesDoZoom(300, 400, 0, STORIES.largura, STORIES.altura).minimo;
    const minFeed = limitesDoZoom(300, 400, 0, FEED.largura, FEED.altura).minimo;
    const preso = limitarEmTodos({ zoom: 0.1, centroX: 0.5, centroY: 0.5, rotacao: 0 }, FOTO, [STORIES, FEED]);
    expect(preso.zoom).toBeCloseTo(Math.max(minStories, minFeed), 6);
    const longe = limitarEmTodos({ zoom: 2, centroX: 0, centroY: 0, rotacao: 0 }, FOTO, [STORIES, FEED]);
    for (const quadro of [STORIES, FEED]) {
      const j = janelaNaFoto(longe, { foto: FOTO, quadro });
      expect(j.x).toBeGreaterThanOrEqual(-1e-9);
      expect(j.y).toBeGreaterThanOrEqual(-1e-9);
    }
    expect(limitarAjuste({ zoom: 0.1, centroX: 0.5, centroY: 0.5, rotacao: 0 }, { ...G, outrosQuadros: [FEED] }).zoom)
      .toBeCloseTo(Math.max(minStories, minFeed), 6);
  });

  it('o zoom no ponto mantém parado o ponto da foto sob o ponteiro', () => {
    const inicio = limitarAjuste({ zoom: 1.5, centroX: 0.4, centroY: 0.45, rotacao: 0 }, G);
    const antes = pontoDaFoto(inicio, G, 0.3, 0.7);
    const depois = zoomNoPonto(inicio, G, { x: 0.3, y: 0.7 }, 1.4);
    expect(depois.zoom).toBeCloseTo(2.1, 6);
    const agora = pontoDaFoto(depois, G, 0.3, 0.7);
    expect(agora.x).toBeCloseTo(antes.x, 6);
    expect(agora.y).toBeCloseTo(antes.y, 6);
    expect(zoomNoPonto(inicio, G, { x: 0.5, y: 0.5 }, 100).zoom).toBe(3);
  });

  it('arrastar leva a foto junto do dedo e respeita a borda', () => {
    const e = moverPorPixels(ajustePadrao(), G, 48, 0);
    // 48 px do quadro = 10 px da foto na escala 4,8: o centro anda 10 px para a esquerda da foto.
    expect(e.centroX).toBeCloseTo(0.5 - 10 / 300, 6);
    expect(moverPorPixels(ajustePadrao(), G, 0, 300).centroY).toBe(0.5);
    expect(moverPorPixels(ajustePadrao(), G, 100000, 0).centroX).toBeCloseTo(536 / 4.8 / 300 / 2, 6);
  });

  it('tocar centraliza o ponto tocado', () => {
    const inicio = limitarAjuste({ zoom: 2, centroX: 0.5, centroY: 0.5, rotacao: 0 }, G);
    const alvo = pontoDaFoto(inicio, G, 0.75, 0.25);
    const e = centralizarEm(inicio, G, { x: 0.75, y: 0.25 });
    const centro = pontoDaFoto(e, G, 0.5, 0.5);
    expect(centro.x).toBeCloseTo(alvo.x, 6);
    expect(centro.y).toBeCloseTo(alvo.y, 6);
  });

  it('girar anda de 90 em 90 nos dois sentidos; duas vezes à direita dá 180', () => {
    expect(girar(0, 'esquerda')).toBe(270);
    expect(girar(270, 'direita')).toBe(0);
    expect(girar(girar(0, 'direita'), 'direita')).toBe(180);
  });

  it('girar o ajuste mantém o mesmo ponto da foto no centro', () => {
    const quadrado: Geometria = { foto: { largura: 400, altura: 400 }, quadro: { largura: 400, altura: 400 } };
    const e = { zoom: 2, centroX: 0.3, centroY: 0.4, rotacao: 0 as Rotacao };
    expect(girarAjuste(e, quadrado, 'direita')).toEqual({ zoom: 2, centroX: 0.6, centroY: 0.3, rotacao: 90 });
    expect(girarAjuste(e, quadrado, 'esquerda')).toEqual({ zoom: 2, centroX: 0.4, centroY: 0.7, rotacao: 270 });
    const ida = girarAjuste(e, quadrado, 'direita');
    const volta = girarAjuste(ida, quadrado, 'esquerda');
    expect(volta.centroX).toBeCloseTo(0.3, 9);
    expect(volta.centroY).toBeCloseTo(0.4, 9);
  });

  it('teclado: 2% do quadro por seta, 10% com Shift; zoom em passos de 25%', () => {
    expect(passoDoTeclado(false)).toBe(0.02);
    expect(passoDoTeclado(true)).toBe(0.1);
    const e = moverPorTeclado(ajustePadrao(), G, 1, 0, false);
    expect(e.centroX).toBeCloseTo(0.5 - (0.02 * 536) / 4.8 / 300, 9);
    expect(zoomPorPasso(ajustePadrao(), G, 1).zoom).toBe(1.25);
    expect(zoomPorPasso({ ...ajustePadrao(), zoom: 3 }, G, 1).zoom).toBe(3);
    expect(textoDoZoom(1.25)).toBe('125%');
  });

  it('a roda aproxima para cima e afasta para baixo', () => {
    expect(fatorDaRoda(-100)).toBeGreaterThan(1);
    expect(fatorDaRoda(100)).toBeLessThan(1);
    expect(fatorDaRoda(0)).toBe(1);
  });

  it('o pedido leva só fotos do pedido, presas e diferentes do padrão', () => {
    const ajustes = {
      f1: { zoom: 9, centroX: 0.5, centroY: 0.5, rotacao: 0 as Rotacao },
      f2: ajustePadrao(),
      fora: { zoom: 2, centroX: 0.5, centroY: 0.5, rotacao: 90 as Rotacao },
      f3: { zoom: 1, centroX: 0.5, centroY: 0.5, rotacao: 180 as Rotacao },
    };
    const fotos = ['f1', 'f2', 'f3', 'f4'].map((fotoId) => ({ fotoId, quadros: [STORIES] }));
    expect(ajustesDoPedido(ajustes, fotos, { f1: FOTO })).toEqual([
      { fotoId: 'f1', zoom: 3, centroX: 0.5, centroY: 0.5, rotacao: 0 },
      { fotoId: 'f3', zoom: 1, centroX: 0.5, centroY: 0.5, rotacao: 180 },
    ]);
    expect(ajustesDoPedido({}, fotos, {})).toEqual([]);
  });
});

/**
 * Paridade com o servidor (`EnquadramentoDaFoto.java`): os casos que a API publica em
 * `api/src/test/resources/paridade-enquadramento/enquadramento-casos.json`. Caso válido: o app prende o ajuste e chega à
 * mesma janela (px da foto girada, antes do arredondamento), ao mesmo zoom mínimo e às mesmas escalas. Caso com `erro`
 * (422 `AJUSTE_INVALIDO` no servidor): o app nunca manda aquele valor, porque `limitarAjuste` o muda.
 */
const arquivoDeCasos = resolve(__dirname, '../../../api/src/test/resources/paridade-enquadramento/enquadramento-casos.json');
interface Caso {
  nome: string;
  foto: { largura: number; altura: number };
  quadro: { largura: number; altura: number };
  ajuste: Enquadramento;
  erro?: keyof Enquadramento;
  esperado?: {
    fotoGirada: { largura: number; altura: number };
    zoomMinimo: number;
    janela: { x: number; y: number; largura: number; altura: number };
  };
}
(existsSync(arquivoDeCasos) ? describe : describe.skip)('paridade do enquadramento com o servidor', () => {
  const { casos, tolerancia } = existsSync(arquivoDeCasos)
    ? (JSON.parse(readFileSync(arquivoDeCasos, 'utf8')) as { casos: Caso[]; tolerancia: number })
    : { casos: [], tolerancia: 0 };
  const perto = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tolerancia);
  it.each(casos.map((c) => [c.nome, c] as const))('%s', (_nome, caso) => {
    const g: Geometria = { foto: caso.foto, quadro: caso.quadro };
    const preso = limitarAjuste(caso.ajuste, g);
    if (caso.erro) {
      expect(preso[caso.erro]).not.toBe(caso.ajuste[caso.erro]);
      return;
    }
    const esperado = caso.esperado!;
    const j = janelaNaFoto(preso, g);
    perto(j.x, esperado.janela.x);
    perto(j.y, esperado.janela.y);
    perto(j.largura, esperado.janela.largura);
    perto(j.altura, esperado.janela.altura);
    perto(limitesDoZoom(caso.foto.largura, caso.foto.altura, preso.rotacao, caso.quadro.largura, caso.quadro.altura).minimo, esperado.zoomMinimo);
  });
});

describe('zoom do controle deslizante', () => {
  it('o mínimo vale no quadro mais exigente ("Os dois")', () => {
    const soStories = zoomMinimo(FOTO, 0, [STORIES]);
    const dois = zoomMinimo(FOTO, 0, [STORIES, FEED]);
    expect(dois).toBeCloseTo(Math.max(soStories, zoomMinimo(FOTO, 0, [FEED])), 10);
    expect(dois).toBeLessThan(1);
    expect(zoomMinimo(FOTO, 0, [])).toBe(1);
  });

  it('vai ao zoom pedido e para nos limites', () => {
    expect(zoomEm(ajustePadrao(), G, 2).zoom).toBe(2);
    expect(zoomEm(ajustePadrao(), G, 9).zoom).toBe(ZOOM_MAXIMO);
    expect(zoomEm(ajustePadrao(), G, 0.01).zoom).toBeCloseTo(zoomMinimo(FOTO, 0, [STORIES]), 10);
  });

  it('restaurar volta ao padrão de qualquer ajuste', () => {
    const mexido = girarAjuste(zoomEm(moverPorPixels(ajustePadrao(), G, 40, 0), G, 2), G, 'direita');
    expect(ehPadrao(mexido)).toBe(false);
    expect(ehPadrao(limitarAjuste(ajustePadrao(), G))).toBe(true);
  });
});

describe('quadro = a própria foto (envio da atualização)', () => {
  const ORIGINAL = { largura: 1200, altura: 1600 };

  it('sem ajuste não recorta nem gira (a foto vai como está)', () => {
    expect(recorteFinal(ajustePadrao(), ORIGINAL)).toBeNull();
    // Abaixo de 100% não existe: o mínimo é a foto inteira.
    expect(recorteFinal({ ...ajustePadrao(), zoom: 0.5 }, ORIGINAL)).toBeNull();
    expect(zoomMinimo(ORIGINAL, 0, [geometriaNoFormato(ORIGINAL, 0).quadro])).toBeCloseTo(1, 10);
  });

  it('zoom de 200% no centro recorta a metade de cada lado, centrada', () => {
    expect(recorteFinal({ ...ajustePadrao(), zoom: 2 }, ORIGINAL)).toEqual({ rotacao: 0, originX: 300, originY: 400, width: 600, height: 800 });
  });

  it('o recorte anda com o centro e não sai da foto', () => {
    expect(recorteFinal({ zoom: 2, centroX: 0, centroY: 1, rotacao: 0 }, ORIGINAL)).toEqual({ rotacao: 0, originX: 0, originY: 800, width: 600, height: 800 });
  });

  it('girar 90° troca retrato por paisagem; o recorte é em px da foto girada', () => {
    const girada = girarNoFormato(ajustePadrao(), ORIGINAL, 'direita');
    expect(girada.rotacao).toBe(90);
    expect(recorteFinal(girada, ORIGINAL)).toEqual({ rotacao: 90, originX: 0, originY: 0, width: 1600, height: 1200 });
    const volta = girarNoFormato(girarNoFormato(girarNoFormato(girada, ORIGINAL, 'direita'), ORIGINAL, 'direita'), ORIGINAL, 'direita');
    expect(volta.rotacao).toBe(0);
    expect(girarNoFormato(ajustePadrao(), ORIGINAL, 'esquerda').rotacao).toBe(270);
  });

  it('girar mantém o zoom e leva junto o ponto do centro', () => {
    // Centro no terço de cima, à esquerda; girando à direita ele vai para o terço da direita, em cima.
    const antes = limitarAjuste({ zoom: 2, centroX: 0.3, centroY: 0.3, rotacao: 0 }, geometriaNoFormato(ORIGINAL, 0));
    const depois = girarNoFormato(antes, ORIGINAL, 'direita');
    expect(depois.zoom).toBe(2);
    expect(depois.centroX).toBeCloseTo(0.7, 10);
    expect(depois.centroY).toBeCloseTo(0.3, 10);
    expect(recorteFinal(depois, ORIGINAL)).toEqual({ rotacao: 90, originX: 720, originY: 60, width: 800, height: 600 });
  });

  it('arredonda para px inteiros sem passar da borda', () => {
    const r = recorteFinal({ zoom: 3, centroX: 0.999, centroY: 0.001, rotacao: 180 }, { largura: 1001, altura: 1333 })!;
    expect(Number.isInteger(r.originX) && Number.isInteger(r.width)).toBe(true);
    expect(r.originX).toBeGreaterThanOrEqual(0);
    expect(r.originY).toBe(0);
    expect(r.originX + r.width).toBeLessThanOrEqual(1001);
    expect(r.originY + r.height).toBeLessThanOrEqual(1333);
    expect(r.width).toBe(Math.round(1001 / 3));
  });

  it('com quadro próprio (cartão do treino) recorta sempre na proporção dele, coberto, também depois de girar', () => {
    const quadro = { largura: 1080, altura: 1920 };
    // Foto 1200 × 1600 sem ajuste: o centro, na altura toda.
    expect(recorteFinal(ajustePadrao(), ORIGINAL, quadro)).toEqual({ rotacao: 0, originX: 150, originY: 0, width: 900, height: 1600 });
    // Zoom abaixo de 1 deixaria faixa: volta a cobrir.
    expect(recorteFinal({ ...ajustePadrao(), zoom: 0.5 }, ORIGINAL, quadro)).toMatchObject({ width: 900, height: 1600 });
    expect(recorteFinal({ zoom: 2, centroX: 0, centroY: 1, rotacao: 0 }, ORIGINAL, quadro)).toEqual({ rotacao: 0, originX: 0, originY: 800, width: 450, height: 800 });
    // Girada fica 1600 × 1200.
    expect(recorteFinal({ ...ajustePadrao(), rotacao: 90 }, ORIGINAL, quadro)).toEqual({ rotacao: 90, originX: 463, originY: 0, width: 675, height: 1200 });
  });

  it('foto sem medidas não recorta', () => {
    expect(recorteFinal({ ...ajustePadrao(), zoom: 2 }, { largura: 0, altura: 10 })).toBeNull();
  });
});

describe('modo cobrir (comparação)', () => {
  const afastado = { zoom: 0.1, centroX: 0, centroY: 0.9, rotacao: 0 as Rotacao };

  it('o zoom mínimo é 1: nunca sobra faixa', () => {
    const g: Geometria = { ...G, cobrir: true };
    const preso = limitarAjuste(afastado, g);
    expect(preso.zoom).toBe(1);
    expect(janelaNaFoto(preso, g).x).toBeCloseTo(0, 6);
    expect(zoomEm(ajustePadrao(), g, 0.2).zoom).toBe(1);
    expect(zoomPorPasso(ajustePadrao(), g, -1).zoom).toBe(1);
    expect(zoomNoPonto(ajustePadrao(), g, { x: 0.5, y: 0.5 }, 0.1).zoom).toBe(1);
    expect(girarAjuste(afastado, g, 'direita').zoom).toBe(1);
    expect(zoomMinimo(FOTO, 0, [STORIES, FEED], true)).toBe(1);
    expect(limitarEmTodos(afastado, FOTO, [STORIES, FEED], true).zoom).toBe(1);
  });

  it('o pedido sobe o zoom a 1, também na foto sem tamanho; sem o modo, nada muda', () => {
    const ajustes = { f1: { ...ajustePadrao(), zoom: 0.5, rotacao: 90 as Rotacao }, f2: { ...ajustePadrao(), zoom: 0.5 } };
    const fotos = ['f1', 'f2'].map((fotoId) => ({ fotoId, quadros: [STORIES] }));
    expect(ajustesDoPedido(ajustes, fotos, { f1: FOTO }, true)).toEqual([{ fotoId: 'f1', zoom: 1, centroX: 0.5, centroY: 0.5, rotacao: 90 }]);
    expect(ajustesDoPedido(ajustes, fotos, {}).map((a) => a.zoom)).toEqual([0.5, 0.5]);
    expect(limitarAjuste(afastado, G).zoom).toBeLessThan(1);
  });
});
