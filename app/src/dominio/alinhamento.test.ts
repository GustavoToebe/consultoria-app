import { alinhar, desgirarPonto, girarPonto, limitesJuntas, marcasServem, moverJuntas, moverPonto, textoDaReferencia, type FotoMarcada } from './alinhamento';
import { janelaNaFoto, type Enquadramento, type Rotacao, type Tamanho } from './enquadramento';

/** Proporção 2/3 (com moldura, duas fotos 9:16 e 3:4). */
const QUADRO = { largura: 494, altura: 741 };

/** Foto já de pé, com pescoço e referência em px dela. */
const marcada = (largura: number, altura: number, pescoco: number, referencia: number): FotoMarcada => ({
  foto: { largura, altura },
  rotacao: 0,
  marcas: { pescoco: { x: 0.5, y: pescoco / altura }, referencia: { x: 0.5, y: referencia / altura } },
});

/** Onde os pontos caem no quadro, medido pela janela que o servidor recorta. */
function noQuadro(f: FotoMarcada, e: Enquadramento, quadro: Tamanho = QUADRO) {
  const j = janelaNaFoto(e, { foto: f.foto, quadro });
  const s = quadro.largura / j.largura;
  const girada = f.rotacao % 180 ? { largura: f.foto.altura, altura: f.foto.largura } : f.foto;
  const y = (p: { x: number; y: number }) => (girarPonto(p, f.rotacao).y * girada.altura - j.y) * s;
  return { janela: j, girada, pescoco: y(f.marcas.pescoco), referencia: y(f.marcas.referencia) };
}

function cobre(f: FotoMarcada, e: Enquadramento) {
  const { janela: j, girada } = noQuadro(f, e);
  expect(e.zoom).toBeGreaterThanOrEqual(1 - 1e-9);
  expect(e.zoom).toBeLessThanOrEqual(3 + 1e-9);
  expect(j.x).toBeGreaterThanOrEqual(-1e-6);
  expect(j.y).toBeGreaterThanOrEqual(-1e-6);
  expect(j.x + j.largura).toBeLessThanOrEqual(girada.largura + 1e-6);
  expect(j.y + j.altura).toBeLessThanOrEqual(girada.altura + 1e-6);
}

/** Todas cobrem o quadro, com o mesmo tamanho de corpo e o pescoço na mesma altura. */
function iguais(fotos: FotoMarcada[], ajustes: Enquadramento[]) {
  const pontos = fotos.map((f, i) => {
    cobre(f, ajustes[i]);
    return noQuadro(f, ajustes[i]);
  });
  for (const p of pontos) {
    expect(p.pescoco).toBeCloseTo(pontos[0].pescoco, 4);
    expect(p.referencia - p.pescoco).toBeCloseTo(pontos[0].referencia - pontos[0].pescoco, 4);
  }
}

function alinhadas(fotos: FotoMarcada[]) {
  const r = alinhar(QUADRO, fotos)!;
  expect(r.aproximado).toBe(false);
  iguais(fotos, r.ajustes);
  return r.ajustes;
}

const A = marcada(1080, 1920, 400, 900);
const B = marcada(900, 1200, 300, 540);

describe('alinhar corpos', () => {
  it('o exemplo do plano: 9:16 com 3:4', () => {
    const [a, b] = alinhadas([A, B]);
    expect(a.zoom).toBeCloseTo(1, 6);
    expect(b.zoom).toBeCloseTo(1.54, 2);
    expect(noQuadro(A, a).pescoco).toBeCloseTo(99.5, 0);
    expect(a.centroY).toBeCloseTo(0.517, 3);
    expect(b.centroY).toBeCloseTo(0.487, 3);
    expect(a).toEqual({ zoom: expect.any(Number), centroX: 0.5, centroY: expect.any(Number), rotacao: 0 });
  });

  it('cabeça cortada: todas aproximam e cortam na mesma linha', () => {
    const semCabeca = marcada(900, 1200, 0, 300);
    const inteira = marcada(900, 1200, 300, 600);
    const ajustes = alinhadas([semCabeca, inteira]);
    expect(noQuadro(semCabeca, ajustes[0]).pescoco).toBeCloseTo(0, 4);
    expect(noQuadro(inteira, ajustes[1]).pescoco).toBeCloseTo(0, 4);
  });

  it('foto deitada, foto girada e foto pequena', () => {
    alinhadas([A, marcada(1600, 1200, 250, 600)]);
    // Guardada deitada: os pontos são da foto sem giro e a conta vale na foto em pé.
    const deitada: FotoMarcada = {
      foto: { largura: 1600, altura: 1200 },
      rotacao: 90,
      marcas: { pescoco: desgirarPonto({ x: 0.45, y: 0.25 }, 90), referencia: desgirarPonto({ x: 0.55, y: 0.5 }, 90) },
    };
    alinhadas([A, deitada]);
    alinhadas([A, marcada(120, 160, 40, 80)]);
  });

  it('três e quatro fotos', () => {
    const C = marcada(1200, 1600, 450, 800);
    const D = marcada(720, 1280, 300, 560);
    expect(alinhadas([A, B, C])).toHaveLength(3);
    expect(alinhadas([A, B, C, D])).toHaveLength(4);
  });

  it('sem área nem a zoom 3: chega perto, avisa e continua cobrindo', () => {
    // Um corpo mais de 3 vezes maior que o outro.
    const perto = marcada(900, 1200, 100, 900);
    const longe = marcada(900, 1200, 500, 600);
    const r = alinhar(QUADRO, [perto, longe])!;
    expect(r.aproximado).toBe(true);
    expect(r.ajustes[0].zoom).toBeCloseTo(1, 9);
    expect(r.ajustes[1].zoom).toBeCloseTo(3, 9);
    cobre(perto, r.ajustes[0]);
    cobre(longe, r.ajustes[1]);
    // Sem área acima em uma e abaixo em outra: a faixa do pescoço se inverte e cada foto fica presa nela.
    const topo = marcada(900, 1200, 0, 60);
    const base = marcada(900, 1200, 1140, 1200);
    const s = alinhar(QUADRO, [topo, base])!;
    expect(s.aproximado).toBe(true);
    cobre(topo, s.ajustes[0]);
    cobre(base, s.ajustes[1]);
  });

  it('pontos invertidos, juntos ou que o giro estragou são recusados', () => {
    expect(alinhar(QUADRO, [A, marcada(900, 1200, 540, 300)])).toBeNull();
    expect(alinhar(QUADRO, [A, marcada(900, 1200, 300, 340)])).toBeNull();
    expect(marcasServem(marcada(100, 100, 40, 45).marcas, 0)).toBe(true);
    expect(marcasServem(A.marcas, 90)).toBe(false);
    expect(alinhar(QUADRO, [])).toBeNull();
  });
});

describe('pontos', () => {
  it('girar e desgirar se desfazem', () => {
    const p = { x: 0.2, y: 0.7 };
    expect(girarPonto(p, 90).x).toBeCloseTo(0.3, 9);
    expect(girarPonto(p, 90).y).toBeCloseTo(0.2, 9);
    for (const r of [0, 90, 180, 270] as Rotacao[]) {
      const volta = desgirarPonto(girarPonto(p, r), r);
      expect(volta.x).toBeCloseTo(p.x, 9);
      expect(volta.y).toBeCloseTo(p.y, 9);
    }
  });

  it('setas: 1% da foto, 10% com Shift, sem sair dela', () => {
    expect(moverPonto({ x: 0.5, y: 0.5 }, 1, 0, false)).toEqual({ x: 0.51, y: 0.5 });
    expect(moverPonto({ x: 0.5, y: 0.95 }, 0, 1, true)).toEqual({ x: 0.5, y: 1 });
  });

  it('o texto do segundo ponto segue a pose', () => {
    expect(textoDaReferencia('Foto de COSTAS em jejum')).toBe('Toque no cós do short');
    expect(textoDaReferencia('Lado direito')).toBe('Toque no cós do short');
    expect(textoDaReferencia('Perfil')).toBe('Toque no cós do short');
    expect(textoDaReferencia('Frente relaxado')).toBe('Toque no umbigo');
    expect(textoDaReferencia('Fotos em jejum')).toBe('Toque no umbigo (de costas ou de lado, no cós do short)');
    expect(textoDaReferencia('Deitado de bruços, soltado')).toBe('Toque no umbigo (de costas ou de lado, no cós do short)');
  });
});

describe('mexer juntas', () => {
  const fotos = [A, B];
  const inicio = alinhar(QUADRO, fotos)!.ajustes;
  const grupo = (ajustes: Enquadramento[]) => fotos.map((f, i) => ({ foto: f.foto, ajuste: ajustes[i] }));
  const corpo = (ajustes: Enquadramento[]) => noQuadro(A, ajustes[0]).referencia - noQuadro(A, ajustes[0]).pescoco;

  it('arrastar leva as duas o mesmo tanto, e para quando a primeira chega na borda', () => {
    const um = moverJuntas(QUADRO, grupo(inicio), { dy: 10 });
    iguais(fotos, um);
    fotos.forEach((f, i) => expect(noQuadro(f, um[i]).pescoco - noQuadro(f, inicio[i]).pescoco).toBeCloseTo(10, 4));
    for (const longe of [{ dx: 1e5, dy: 1e5 }, { dx: -1e5, dy: -1e5 }]) iguais(fotos, moverJuntas(QUADRO, grupo(inicio), longe));
  });

  it('o zoom é o mesmo fator nas duas, preso em quem chega primeiro a 100% ou 300%', () => {
    const maximo = moverJuntas(QUADRO, grupo(inicio), { fator: 100 });
    iguais(fotos, maximo);
    expect(Math.max(...maximo.map((e) => e.zoom))).toBeCloseTo(3, 9);
    expect(corpo(maximo) / corpo(inicio)).toBeCloseTo(limitesJuntas(QUADRO, grupo(inicio)).maximo, 6);
    // Já no mínimo (a foto A está em 100%): afastar não faz nada.
    expect(limitesJuntas(QUADRO, grupo(inicio)).minimo).toBeCloseTo(1, 6);
    const minimo = moverJuntas(QUADRO, grupo(maximo), { fator: 0.001 });
    iguais(fotos, minimo);
    expect(Math.min(...minimo.map((e) => e.zoom))).toBeCloseTo(1, 6);
  });

  it('o zoom num ponto mantém parado o que está sob ele em cada foto, também preso no limite', () => {
    const ponto = { x: 0.3, y: 0.7 };
    const sobOPonto = (ajustes: Enquadramento[]) => fotos.map((f, i) => {
      const j = janelaNaFoto(ajustes[i], { foto: f.foto, quadro: QUADRO });
      return { x: j.x + ponto.x * j.largura, y: j.y + ponto.y * j.altura };
    });
    for (const fator of [1.3, 100]) {
      const depois = moverJuntas(QUADRO, grupo(inicio), { fator, ponto });
      iguais(fotos, depois);
      sobOPonto(depois).forEach((p, i) => {
        expect(p.x).toBeCloseTo(sobOPonto(inicio)[i].x, 4);
        expect(p.y).toBeCloseTo(sobOPonto(inicio)[i].y, 4);
      });
    }
  });

  it('ajuste abaixo de 100% entra preso, e sem foto não há o que mexer', () => {
    const solto = { zoom: 0.5, centroX: 0, centroY: 0, rotacao: 0 as Rotacao };
    moverJuntas(QUADRO, grupo([solto, solto]), {}).forEach((e, i) => cobre(fotos[i], e));
    expect(moverJuntas(QUADRO, [], { dx: 1 })).toEqual([]);
  });
});
