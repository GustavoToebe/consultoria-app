import { juntarSemRepetir, rotuloDoAdicionarVarios, textoDosMarcados } from './escolhaDeVarios';

describe('marcar vários e adicionar de uma vez', () => {
  it('o rodapé diz quantos e quais, na ordem da escolha', () => {
    expect(textoDosMarcados([])).toBe('Nenhum marcado');
    expect(textoDosMarcados(['Ovo'])).toBe('1 marcado: Ovo');
    expect(textoDosMarcados(['Ovo', 'Arroz', 'Banana'])).toBe('3 marcados: Ovo, Arroz, Banana');
  });

  it('o já marcado não entra de novo pelo "Usar este"; o manual, sem id, entra', () => {
    expect(juntarSemRepetir([{ id: 'a' }], [{ id: 'a' }, { id: 'b' }, { id: '' }])).toEqual([{ id: 'a' }, { id: 'b' }, { id: '' }]);
  });

  it('o botão conta a partir de dois', () => {
    expect(rotuloDoAdicionarVarios(0, ['alimento', 'alimentos'])).toBe('Adicionar alimento');
    expect(rotuloDoAdicionarVarios(1, ['alimento', 'alimentos'])).toBe('Adicionar alimento');
    expect(rotuloDoAdicionarVarios(4, ['suplemento', 'suplementos'])).toBe('Adicionar 4 suplementos');
  });
});
