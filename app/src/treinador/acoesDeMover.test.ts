import { acaoMoverPara, acoesDeMover } from './acoesDeMover';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

describe('Mover para…', () => {
  const nomes = ['Peito', 'Costas', 'Pernas'];

  it('lista as posições com quem está em cada uma; a atual não se escolhe', () => {
    const aoMoverPara = jest.fn();
    const opcoes = acaoMoverPara({ posicao: 1, total: 3, aoMoverPara, nomes })!.opcoes!;
    expect(opcoes.map((o) => [o.rotulo, o.detalhe, o.desabilitado])).toEqual([
      ['Posição 1', 'Agora: Peito', false], ['Posição 2', 'Posição atual', true], ['Posição 3', 'Agora: Pernas', false],
    ]);
    opcoes[2].aoTocar();
    expect(aoMoverPara).toHaveBeenCalledWith(2);
  });

  it('com um item só não aparece, e sem `aoMoverPara` ficam só as setas', () => {
    expect(acaoMoverPara({ posicao: 0, total: 1, aoMoverPara: jest.fn() })).toBeNull();
    expect(acoesDeMover({ nome: 'x', posicao: 1, total: 3, aoMover: jest.fn() }).map((a) => a.rotulo)).toEqual(['Mover para cima', 'Mover para baixo']);
  });
});
