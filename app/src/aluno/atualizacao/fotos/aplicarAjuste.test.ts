import { ajustePadrao } from '../../../dominio/enquadramento';
import { aplicarAjuste } from './aplicarAjuste';

const mockChamadas: string[] = [];
const mockRecortada = { width: 800, height: 600, release: jest.fn() };

jest.mock('expo-image-manipulator', () => {
  const contexto = {
    rotate: (graus: number) => { mockChamadas.push(`rotate:${graus}`); return contexto; },
    crop: (r: object) => { mockChamadas.push(`crop:${JSON.stringify(r)}`); return contexto; },
    renderAsync: async () => { mockChamadas.push('render'); return mockRecortada; },
  };
  return { ImageManipulator: { manipulate: (uri: string) => { mockChamadas.push(`manipulate:${uri}`); return contexto; } } };
});

const mockPrepararFoto = jest.fn(async () => ({ uri: 'file:///pronta.jpg', bytes: 10, arquivo: null }));
jest.mock('./prepararFoto', () => ({ prepararFoto: (...a: unknown[]) => mockPrepararFoto(...(a as [])) }));

beforeEach(() => {
  mockChamadas.length = 0;
  mockPrepararFoto.mockClear();
  mockRecortada.release.mockClear();
});

describe('aplicarAjuste', () => {
  it('sem ajuste não reencoda: a foto pronta vai como está', async () => {
    expect(await aplicarAjuste('file:///a.jpg', { largura: 1200, altura: 1600 }, ajustePadrao())).toBeNull();
    expect(mockChamadas).toEqual([]);
  });

  it('gira antes de recortar, recorta em pixels inteiros e passa pela mesma redução do envio', async () => {
    const pronta = await aplicarAjuste('file:///a.jpg', { largura: 1200, altura: 1600 }, { zoom: 2, centroX: 0.7, centroY: 0.3, rotacao: 90 });
    expect(mockChamadas).toEqual([
      'manipulate:file:///a.jpg',
      'rotate:90',
      `crop:${JSON.stringify({ originX: 720, originY: 60, width: 800, height: 600 })}`,
      'render',
    ]);
    expect(mockPrepararFoto).toHaveBeenCalledWith(mockRecortada, 800, 600);
    expect(mockRecortada.release).toHaveBeenCalledTimes(1);
    expect(pronta?.uri).toBe('file:///pronta.jpg');
  });

  it('só recorte (sem giro) não chama rotate e solta a imagem mesmo se a redução falhar', async () => {
    mockPrepararFoto.mockRejectedValueOnce(new Error('grande demais'));
    await expect(aplicarAjuste('file:///a.jpg', { largura: 1200, altura: 1600 }, { zoom: 2, centroX: 0.5, centroY: 0.5, rotacao: 0 }))
      .rejects.toThrow('grande demais');
    expect(mockChamadas[1]).toBe(`crop:${JSON.stringify({ originX: 300, originY: 400, width: 600, height: 800 })}`);
    expect(mockRecortada.release).toHaveBeenCalledTimes(1);
  });
});
