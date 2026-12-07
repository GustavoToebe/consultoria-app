import { limiteDoCartaoDeAniversarios, quandoDoAniversario } from './aniversariosDoInicio';

describe('aniversariosDoInicio', () => {
  it('limite pelo tamanho do bloco: P 3, M 5, G 10', () => {
    expect(([1, 2, 3] as const).map((t) => limiteDoCartaoDeAniversarios(t))).toEqual([3, 5, 10]);
  });

  it.each([
    // 06/12/2026 é domingo.
    [0, 'Hoje', 'hoje', true],
    [1, 'Amanhã', 'amanhã', false],
    [2, 'Em 2 dias · ter. 08/12', 'em 2 dias, terça-feira, 08/12', false],
    [7, 'Em 7 dias · dom. 13/12', 'em 7 dias, domingo, 13/12', false],
    // Vira o ano sem mostrar o ano.
    [26, 'Em 26 dias · sex. 01/01', 'em 26 dias, sexta-feira, 01/01', false],
  ] as const)('%i dias: "%s"', (dias, texto, falado, ehHoje) => {
    expect(quandoDoAniversario(dias, '2026-12-06')).toEqual({ texto, falado, ehHoje });
  });
});
