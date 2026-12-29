import { lerAcademiaNaConta, mesclarAcademia, mesmaAcademia, type ConteudoDaAcademia } from './academiaSincronizada';
import type { Academia } from './cargasPossiveis';

const academia = (anilhasKg: number[], halteresKg: number[] = []): Academia => ({ anilhasKg, halteresKg, pilha: { auxiliaresKg: [] } });
const VAZIA: ConteudoDaAcademia = { academia: null, equipamentos: {} };

describe('academia na conta', () => {
  it('primeira vez com a conta vazia: o que está no celular sobe', () => {
    const local: ConteudoDaAcademia = { academia: academia([20, 10]), equipamentos: { a: 'PILHA' } };
    expect(mesclarAcademia(null, local, VAZIA)).toEqual(local);
    expect(mesmaAcademia(mesclarAcademia(null, VAZIA, VAZIA), VAZIA)).toBe(true);
  });

  it('primeira vez com a conta já preenchida: ela vence e o celular só completa', () => {
    const junto = mesclarAcademia(null, { academia: academia([5], [2, 4]), equipamentos: { a: 'BARRA', b: 'HALTER' } },
      { academia: academia([20]), equipamentos: { a: 'PILHA' } });
    expect(junto).toEqual({ academia: academia([20], [2, 4]), equipamentos: { a: 'PILHA', b: 'HALTER' } });
  });

  it('depois, vale o que o celular mudou e o resto vem da conta', () => {
    const base: ConteudoDaAcademia = { academia: academia([20], [2]), equipamentos: { a: 'PILHA', b: 'BARRA' } };
    const local: ConteudoDaAcademia = { academia: academia([20, 15], [2]), equipamentos: { a: 'HALTER', b: 'BARRA' } };
    const servidor: ConteudoDaAcademia = { academia: academia([20], [2, 4]), equipamentos: { a: 'PILHA', b: 'PLACAS_POR_LADO', c: 'PILHA' } };
    expect(mesclarAcademia(base, local, servidor)).toEqual({ academia: academia([20, 15], [2, 4]), equipamentos: { a: 'HALTER', b: 'PLACAS_POR_LADO', c: 'PILHA' } });
  });

  it('tirar tudo no celular também é mudança', () => {
    const base: ConteudoDaAcademia = { academia: academia([20]), equipamentos: {} };
    expect(mesclarAcademia(base, VAZIA, base).academia).toBeNull();
  });

  it('resposta do servidor ou lixo guardado', () => {
    expect(lerAcademiaNaConta({ versao: 0, academia: null, equipamentos: {} })).toEqual({ versao: 0, academia: null, equipamentos: {} });
    expect(lerAcademiaNaConta({ academia: null })).toBeNull();
    expect(lerAcademiaNaConta('x')).toBeNull();
  });
});
