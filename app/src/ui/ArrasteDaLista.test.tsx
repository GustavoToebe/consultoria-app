import { acaoDoSoltar } from './ArrasteDaLista';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({}) }));
jest.mock('./Aviso', () => ({ useAviso: () => ({ avisar: () => undefined }) }));

describe('acaoDoSoltar', () => {
  it('aoSoltar devolve função: o aviso tem Desfazer e ela desfaz', () => {
    const desfazer = jest.fn();
    const voltar = jest.fn();
    const acao = acaoDoSoltar(desfazer, voltar);
    expect(acao?.rotulo).toBe('Desfazer');
    acao?.aoTocar();
    expect(desfazer).toHaveBeenCalledTimes(1);
    expect(voltar).not.toHaveBeenCalled();
  });

  it('aoSoltar não devolve nada: o Desfazer leva o item de volta', () => {
    const voltar = jest.fn();
    const acao = acaoDoSoltar(undefined, voltar);
    expect(acao?.rotulo).toBe('Desfazer');
    acao?.aoTocar();
    expect(voltar).toHaveBeenCalledTimes(1);
  });

  it('aoSoltar devolve null (recusado): o aviso vai sem Desfazer', () => {
    expect(acaoDoSoltar(null, jest.fn())).toBeUndefined();
  });
});
