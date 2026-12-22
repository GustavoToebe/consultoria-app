import type { SerieFeita } from '../api/tipos';
import { motivoDoSalvarPeso, mostraPesoDaPlaca, pesosDasPlacas, textoDoPesoDaPlacaAtual } from './placasNaFicha';

const serie = (s: Partial<SerieFeita> = {}): SerieFeita => ({
  id: 's', serieUid: 'u', tipo: 'WS', trabalho: true, carga: 30, unidade: 'kg', repeticoes: 10, concluida: true, observacao: null, ...s,
});

describe('placas na ficha do treinador', () => {
  it('o peso de cada registro em placas, sem repetir', () => {
    expect(pesosDasPlacas([serie({ placas: 6, pesoDaPlacaKg: 5 }), serie({ placas: 4, pesoDaPlacaKg: 5 }), serie({ placas: 2, pesoDaPlacaKg: 7.5 })]))
      .toBe('placa de 5 kg, placa de 7,5 kg');
    expect(pesosDasPlacas([serie()])).toBeNull();
  });

  it('a linha do peso só existe em placas ou com peso informado', () => {
    expect(mostraPesoDaPlaca(undefined)).toBe(false);
    expect(mostraPesoDaPlaca({ exercicioId: 'leg', emPlacas: false, pesoDaPlacaKg: null, alteradoEm: '' })).toBe(false);
    expect(mostraPesoDaPlaca({ exercicioId: 'leg', emPlacas: true, pesoDaPlacaKg: null, alteradoEm: '' })).toBe(true);
    expect(mostraPesoDaPlaca({ exercicioId: 'leg', emPlacas: false, pesoDaPlacaKg: 7.5, alteradoEm: '' })).toBe(true);
    expect(textoDoPesoDaPlacaAtual({ pesoDaPlacaKg: null })).toBe('Sem peso informado: conta 5 kg');
    expect(textoDoPesoDaPlacaAtual({ pesoDaPlacaKg: 7.5 })).toBe('Peso da placa: 7,5 kg');
  });

  it('o Salvar da folha diz o motivo', () => {
    expect(motivoDoSalvarPeso(null, null)).toBe('Informe o peso da placa.');
    expect(motivoDoSalvarPeso(60, 5)).toBe('Use de 0,5 a 50 kg por placa.');
    expect(motivoDoSalvarPeso(5, 5)).toBe('O peso é o mesmo de agora.');
    expect(motivoDoSalvarPeso(5, null)).toBeNull();
    expect(motivoDoSalvarPeso(7.5, 5)).toBeNull();
  });
});
