import { ajustePadrao } from '../../../dominio/enquadramento';
import { aplicarAjuste } from './aplicarAjuste';

const mockChamadas: string[] = [];
const mockRecortada = {
  width: 800, height: 600, release: jest.fn(),
  saveAsync: jest.fn(async (o: object) => { mockChamadas.push(`save:${JSON.stringify(o)}`); return { uri: 'file:///cache/sem-tarja.jpg', base64: 'QUJD' }; }),
};

jest.mock('expo-image-manipulator', () => {
  const contexto = {
    rotate: (graus: number) => { mockChamadas.push(`rotate:${graus}`); return contexto; },
    crop: (r: object) => { mockChamadas.push(`crop:${JSON.stringify(r)}`); return contexto; },
    renderAsync: async () => { mockChamadas.push('render'); return mockRecortada; },
  };
  return { SaveFormat: { JPEG: 'jpeg' }, ImageManipulator: { manipulate: (uri: string) => { mockChamadas.push(`manipulate:${uri}`); return contexto; } } };
});

const mockPrepararFoto = jest.fn(async () => ({ uri: 'file:///pronta.jpg', bytes: 10, arquivo: null }));
const mockApagar = jest.fn(async (_uri: string) => undefined);
jest.mock('./fotosLocais', () => ({ apagarTemporaria: (uri: string) => mockApagar(uri) }));
jest.mock('./prepararFoto', () => ({ prepararFoto: (...a: unknown[]) => mockPrepararFoto(...(a as [])) }));

beforeEach(() => {
  mockChamadas.length = 0;
  mockPrepararFoto.mockClear();
  mockRecortada.release.mockClear();
  mockApagar.mockClear();
});

const TARJA = { id: 't', tipo: 'rosto' as const, x: 0.25, y: 0, largura: 0.5, altura: 0.25 };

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

  it('com tarja e sem recorte: pinta a foto inteira e reduz a pintada; intermediários saem do cache', async () => {
    const descartar = jest.fn(async () => undefined);
    const pintar = jest.fn(async () => ({ uri: 'file:///cache/pintada.jpg', descartar }));
    const pronta = await aplicarAjuste('file:///a.jpg', { largura: 800, altura: 600 }, ajustePadrao(), { tarjas: [TARJA], pintar });
    expect(mockChamadas).toEqual(['manipulate:file:///a.jpg', 'render', `save:${JSON.stringify({ format: 'jpeg', compress: 1, base64: true })}`]);
    expect(pintar).toHaveBeenCalledWith('QUJD', [{ x: 200, y: 0, largura: 400, altura: 150 }]);
    // A redução recebe a pintada, nunca a foto original nem o JPEG sem tarja.
    expect(mockPrepararFoto).toHaveBeenCalledWith('file:///cache/pintada.jpg', 800, 600);
    expect(mockApagar).toHaveBeenCalledWith('file:///cache/sem-tarja.jpg');
    expect(descartar).toHaveBeenCalledTimes(1);
    expect(mockRecortada.release).toHaveBeenCalledTimes(1);
    expect(pronta?.uri).toBe('file:///pronta.jpg');
  });

  it('pintor que falha não deixa subir nada: o erro sobe e o JPEG sem tarja é apagado', async () => {
    const pintar = jest.fn(async () => { throw new Error('sem canvas'); });
    await expect(aplicarAjuste('file:///a.jpg', { largura: 800, altura: 600 }, ajustePadrao(), { tarjas: [TARJA], pintar }))
      .rejects.toThrow('sem canvas');
    expect(mockPrepararFoto).not.toHaveBeenCalled();
    expect(mockApagar).toHaveBeenCalledWith('file:///cache/sem-tarja.jpg');
    expect(mockRecortada.release).toHaveBeenCalledTimes(1);
  });

  it('com recorte e giro, a tarja é medida na imagem já recortada (frações do quadro de saída)', async () => {
    const pintar = jest.fn(async () => ({ uri: 'file:///cache/pintada.jpg', descartar: async () => undefined }));
    await aplicarAjuste('file:///a.jpg', { largura: 1200, altura: 1600 }, { zoom: 2, centroX: 0.7, centroY: 0.3, rotacao: 90 }, { tarjas: [TARJA], pintar });
    expect(mockChamadas).toEqual([
      'manipulate:file:///a.jpg',
      'rotate:90',
      `crop:${JSON.stringify({ originX: 720, originY: 60, width: 800, height: 600 })}`,
      'render',
      `save:${JSON.stringify({ format: 'jpeg', compress: 1, base64: true })}`,
    ]);
    expect(pintar).toHaveBeenCalledWith('QUJD', [{ x: 200, y: 0, largura: 400, altura: 150 }]);
    expect(mockPrepararFoto).toHaveBeenCalledWith('file:///cache/pintada.jpg', 800, 600);
  });

  it('tudo ou nada: se uma tarja não vira retângulo, nada é pintado nem sobe', async () => {
    const pintar = jest.fn();
    const vazia = { id: 'v', tipo: 'intimas' as const, x: 1, y: 1, largura: 0, altura: 0 };
    await expect(aplicarAjuste('file:///a.jpg', { largura: 800, altura: 600 }, ajustePadrao(), { tarjas: [TARJA, vazia], pintar }))
      .rejects.toThrow('Não foi possível cobrir a foto');
    expect(pintar).not.toHaveBeenCalled();
    expect(mockPrepararFoto).not.toHaveBeenCalled();
    expect(mockApagar).toHaveBeenCalledWith('file:///cache/sem-tarja.jpg');
    expect(mockRecortada.release).toHaveBeenCalledTimes(1);
  });

  it('lista de tarjas vazia é como sem tarja', async () => {
    const pintar = jest.fn();
    expect(await aplicarAjuste('file:///a.jpg', { largura: 800, altura: 600 }, ajustePadrao(), { tarjas: [], pintar })).toBeNull();
    expect(pintar).not.toHaveBeenCalled();
  });
});
