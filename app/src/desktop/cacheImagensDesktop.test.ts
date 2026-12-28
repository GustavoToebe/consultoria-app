import { CacheImagensLru } from './cacheImagensDesktop';

describe('desktop/cacheImagensDesktop', () => {
  const originalRevokeObjectURL = URL.revokeObjectURL;
  let mockRevokeObjectURL: jest.Mock;

  beforeEach(() => {
    mockRevokeObjectURL = jest.fn();
    URL.revokeObjectURL = mockRevokeObjectURL;
  });

  afterEach(() => {
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('evicta entradas menos recentes por quantidade e promove item acessado via obter()', () => {
    const cache = new CacheImagensLru({ limiteItens: 3, limiteBytes: 10 * 1024 * 1024 });

    cache.guardar('img-1', 'blob:img-1', 1000);
    cache.guardar('img-2', 'blob:img-2', 1000);
    cache.guardar('img-3', 'blob:img-3', 1000);

    // Promove img-1 para mais recente; img-2 passa a ser o menos recente.
    expect(cache.obter('img-1')).toBe('blob:img-1');

    cache.guardar('img-4', 'blob:img-4', 1000);

    expect(cache.tamanho).toBe(3);
    expect(cache.obter('img-2')).toBeUndefined();
    expect(cache.obter('img-1')).toBe('blob:img-1');
    expect(cache.obter('img-3')).toBe('blob:img-3');
    expect(cache.obter('img-4')).toBe('blob:img-4');
    expect(mockRevokeObjectURL).toHaveBeenCalledTimes(1);
    expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:img-2');
  });

  it('evicta entradas menos recentes ao ultrapassar limite de bytes chamando URL.revokeObjectURL', () => {
    const cache = new CacheImagensLru({ limiteItens: 10, limiteBytes: 1024 });

    cache.guardar('a', 'blob:a', 400);
    cache.guardar('b', 'blob:b', 400);
    expect(cache.bytesEmUso).toBe(800);

    // Ao guardar c (500 bytes), total iria para 1300 > 1024 -> evicta 'a' (fica 900 bytes).
    cache.guardar('c', 'blob:c', 500);
    expect(cache.obter('a')).toBeUndefined();
    expect(cache.obter('b')).toBe('blob:b');
    expect(cache.obter('c')).toBe('blob:c');
    expect(cache.bytesEmUso).toBe(900);
    expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:a');

    // Ao guardar d (700 bytes), 'b' é promovido? Não, 'c' foi acessado depois de 'b', então 'b' é evictado
    // e ainda ficaria 500 + 700 = 1200 > 1024 -> 'c' também é evictado, restando apenas 'd'.
    cache.guardar('d', 'blob:d', 700);
    expect(cache.tamanho).toBe(1);
    expect(cache.bytesEmUso).toBe(700);
    expect(cache.obter('d')).toBe('blob:d');
    expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:b');
    expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:c');
  });

  it('reduzirParaSegundoPlano() mantém no máximo 8 entradas mais recentes e revoga as antigas', () => {
    const cache = new CacheImagensLru({ limiteItens: 32, limiteBytes: 24 * 1024 * 1024 });

    for (let i = 1; i <= 12; i += 1) {
      cache.guardar(`foto-${i}`, `blob:foto-${i}`, 1024);
    }
    expect(cache.tamanho).toBe(12);

    const removidas = cache.reduzirParaSegundoPlano();
    expect(removidas).toBe(4);
    expect(cache.tamanho).toBe(8);
    expect(cache.bytesEmUso).toBe(8 * 1024);

    for (let i = 1; i <= 4; i += 1) {
      expect(cache.obter(`foto-${i}`)).toBeUndefined();
      expect(mockRevokeObjectURL).toHaveBeenCalledWith(`blob:foto-${i}`);
    }
    for (let i = 5; i <= 12; i += 1) {
      expect(cache.obter(`foto-${i}`)).toBe(`blob:foto-${i}`);
    }
  });

  it('limparPorAba() revoga apenas URLs da aba informada e limparTudo() revoga todas as restantes', () => {
    const cache = new CacheImagensLru();

    cache.guardar('k1', 'blob:k1', 500, { abaId: 'aba-1' });
    cache.guardar('k2', 'blob:k2', 700, { abaId: 'aba-1' });
    cache.guardar('k3', 'blob:k3', 300, { abaId: 'aba-2' });

    expect(cache.limparPorAba('aba-1')).toBe(2);
    expect(cache.tamanho).toBe(1);
    expect(cache.bytesEmUso).toBe(300);
    expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:k1');
    expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:k2');
    expect(mockRevokeObjectURL).not.toHaveBeenCalledWith('blob:k3');

    cache.limparTudo();
    expect(cache.tamanho).toBe(0);
    expect(cache.bytesEmUso).toBe(0);
    expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:k3');
  });
});
