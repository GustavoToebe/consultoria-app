import { buscarPaises, PAISES, paisPeloPrefixo, paisPorDdi, paisPorIso } from './paises';

describe('paises', () => {
  it('abre com a região na ordem combinada e segue em ordem alfabética sem acento', () => {
    expect(PAISES.slice(0, 7).map((p) => p.iso)).toEqual(['BR', 'AR', 'UY', 'PY', 'CL', 'BO', 'PT']);
    const resto = PAISES.slice(7).map((p) => p.nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase());
    expect(resto).toEqual([...resto].sort());
    expect(PAISES.slice(7)[0].nome).toBe('Afeganistão');
    expect(PAISES.findIndex((p) => p.iso === 'AT')).toBeLessThan(PAISES.findIndex((p) => p.iso === 'AZ'));
  });

  it('cada ISO e cada DDI aparecem uma vez, o DDI só com dígitos', () => {
    expect(new Set(PAISES.map((p) => p.iso)).size).toBe(PAISES.length);
    expect(new Set(PAISES.map((p) => p.ddi)).size).toBe(PAISES.length);
    for (const p of PAISES) {
      expect(p.iso).toMatch(/^[A-Z]{2}$/);
      expect(p.ddi).toMatch(/^[1-9]\d{0,3}$/);
    }
    expect(PAISES.length).toBeGreaterThan(200);
  });

  it('acha por ISO, por DDI e pelo maior prefixo', () => {
    expect(paisPorIso('PT')?.ddi).toBe('351');
    expect(paisPorDdi('1')?.nome).toBe('Estados Unidos e Canadá');
    expect(paisPorDdi('7')?.nome).toBe('Rússia e Cazaquistão');
    expect(paisPeloPrefixo('351912345678')?.iso).toBe('PT');
    expect(paisPeloPrefixo('18095551234')?.iso).toBe('DO');
    expect(paisPeloPrefixo('12025550123')?.iso).toBe('US');
    expect(paisPeloPrefixo('999')).toBeUndefined();
  });

  it('busca por nome sem acento e pelo DDI, com ou sem "+"', () => {
    expect(buscarPaises('para').map((p) => p.iso)).toEqual(['PY']);
    expect(buscarPaises('595').map((p) => p.iso)).toEqual(['PY']);
    expect(buscarPaises('+595').map((p) => p.iso)).toEqual(['PY']);
    expect(buscarPaises('JAPAO').map((p) => p.iso)).toEqual(['JP']);
    expect(buscarPaises('canada').map((p) => p.iso)).toEqual(['US']);
    expect(buscarPaises('  ')).toBe(PAISES);
  });
});
