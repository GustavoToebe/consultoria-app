import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';

import { areaDaRota, areaDoEndereco, type Area } from './areaDaRota';
import { recarregarPorFalha } from './recarregarPorFalha';

const PASTA = join(__dirname, '../app');
const arquivos = (readdirSync(PASTA, { recursive: true }) as string[])
  .map((a) => './' + a.split(sep).join('/'))
  .filter((a) => a.endsWith('.tsx'));

/** A expressão escrita no `require.context` do arquivo (o Metro exige que ela seja literal). */
function filtroDe(arquivo: string): RegExp {
  const fonte = readFileSync(join(__dirname, arquivo), 'utf8');
  return new RegExp(fonte.match(/require\.context\([\s\S]*?true,\s*\/(.+)\/,?\s*\)/)![1]);
}

describe('divisão das rotas por área', () => {
  it('cada tela está em exatamente um pedaço, o mesmo que `areaDaRota` diz', () => {
    const filtros: [Area | null, RegExp][] = [
      [null, filtroDe('rotasPorArea.ts')],
      ['aluno', filtroDe('areas/aluno.ts')],
      ['treinador', filtroDe('areas/treinador.ts')],
      ['publicas', filtroDe('areas/publicas.ts')],
    ];
    expect(arquivos.length).toBeGreaterThan(100);
    for (const arquivo of arquivos) {
      const donos = filtros.filter(([, filtro]) => filtro.test(arquivo)).map(([area]) => area);
      expect([arquivo, donos]).toEqual([arquivo, [areaDaRota(arquivo)]]);
    }
  });

  it('o endereço diz a área a adiantar; na raiz e na entrada vale a última usada no aparelho', () => {
    expect(areaDoEndereco('/aluno/treino', null)).toBe('aluno');
    expect(areaDoEndereco('/treinador', 'aluno')).toBe('treinador');
    expect(areaDoEndereco('/montador', null)).toBe('treinador');
    expect(areaDoEndereco('/inscricao/abc', 'aluno')).toBe('publicas');
    expect(areaDoEndereco('/', 'aluno')).toBe('aluno');
    expect(areaDoEndereco('/entrar', null)).toBeNull();
    expect(areaDoEndereco('/treinador/entrar', null)).toBeNull();
  });
});

describe('carregarArea', () => {
  let areas: typeof import('./areas');
  beforeEach(() => {
    jest.useFakeTimers();
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      areas = require('./areas') as typeof import('./areas');
    });
  });
  afterEach(() => jest.useRealTimers());

  const telas = () => ({ default: () => null });

  it('baixa uma vez só e fica pronta', async () => {
    const buscar = jest.fn(async () => telas);
    areas.registrarArea('aluno', buscar);
    await Promise.all([areas.carregarArea('aluno'), areas.carregarArea('aluno')]);
    await areas.carregarArea('aluno');
    expect(buscar).toHaveBeenCalledTimes(1);
    expect(areas.estadoDaArea('aluno')).toBe('pronta');
    expect(areas.telasDaArea('aluno')).toBe(telas);
  });

  it('repete uma vez a falha passageira; na segunda, vira "falhou" e dá para tentar de novo', async () => {
    const buscar = jest.fn().mockRejectedValueOnce(new Error('rede')).mockRejectedValueOnce(new Error('rede')).mockResolvedValue(telas);
    areas.registrarArea('aluno', buscar);
    const primeira = areas.carregarArea('aluno');
    await jest.advanceTimersByTimeAsync(1500);
    await primeira;
    expect(areas.estadoDaArea('aluno')).toBe('falhou');
    await areas.carregarArea('aluno');
    expect(buscar).toHaveBeenCalledTimes(3);
    expect(areas.estadoDaArea('aluno')).toBe('pronta');
  });

  it('sem ninguém registrado (celular e desenvolvimento) não faz nada', async () => {
    await areas.carregarArea('treinador');
    expect(areas.estadoDaArea('treinador')).toBe('parada');
  });
});

describe('recarregarPorFalha', () => {
  const guardado = new Map<string, string>();
  const originais = { window: globalThis.window, sessionStorage: globalThis.sessionStorage, navigator: globalThis.navigator };
  const definir = (nome: keyof typeof originais, value: unknown) =>
    Object.defineProperty(globalThis, nome, { value, configurable: true, writable: true });

  beforeEach(() => {
    guardado.clear();
    definir('window', originais.window ?? {});
    definir('navigator', { onLine: true });
    definir('sessionStorage', { getItem: (c: string) => guardado.get(c) ?? null, setItem: (c: string, v: string) => void guardado.set(c, v) });
  });
  afterEach(() => (Object.keys(originais) as (keyof typeof originais)[]).forEach((nome) => definir(nome, originais[nome])));

  it('recarrega uma vez por minuto, no máximo', () => {
    const recarregar = jest.fn();
    expect(recarregarPorFalha(1_000_000, recarregar)).toBe(true);
    expect(recarregarPorFalha(1_030_000, recarregar)).toBe(false);
    expect(recarregarPorFalha(1_060_001, recarregar)).toBe(true);
    expect(recarregar).toHaveBeenCalledTimes(2);
  });

  it('sem internet não recarrega: a tela explica e oferece tentar de novo', () => {
    definir('navigator', { onLine: false });
    const recarregar = jest.fn();
    expect(recarregarPorFalha(1_000_000, recarregar)).toBe(false);
    expect(recarregar).not.toHaveBeenCalled();
  });
});
