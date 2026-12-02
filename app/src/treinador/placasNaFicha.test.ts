import type { DiaDeTreino, SerieFeita } from '../api/tipos';
import {
  motivoDoSalvarPeso, mostraPesoDaPlaca, pesosDasPlacas, seriesDeTrabalhoPorData, temRegistroEmPlacas, textoDaCargaNoProgresso, textoDoPesoDaPlacaAtual,
} from './placasNaFicha';

const serie = (s: Partial<SerieFeita> = {}): SerieFeita => ({
  id: 's', serieUid: 'u', tipo: 'WS', trabalho: true, carga: 30, unidade: 'kg', repeticoes: 10, concluida: true, observacao: null, ...s,
});
const dia = (data: string, exercicioId: string, series: SerieFeita[]): DiaDeTreino => ({
  data, sessoes: [{ sessaoUid: 'A', sessao: 'Treino A', planoVersaoId: 'v1', exercicios: [{ exercicioUid: 'x', exercicioId, nome: 'Leg press', series }] }],
});

describe('placas na ficha do treinador', () => {
  const dias = [
    dia('2026-11-30', 'leg', [serie({ placas: 6, pesoDaPlacaKg: 5 }), serie({ trabalho: false, carga: 10 })]),
    dia('2026-11-28', 'leg', [serie({ carga: 40 })]),
    dia('2026-11-30', 'supino', [serie({ carga: 60 })]),
  ];

  it('junta só as séries de trabalho do exercício, por data', () => {
    const mapa = seriesDeTrabalhoPorData(dias, 'leg');
    expect([...mapa.keys()]).toEqual(['2026-11-30', '2026-11-28']);
    expect(mapa.get('2026-11-30')).toHaveLength(1);
    expect(temRegistroEmPlacas(mapa)).toBe(true);
    expect(temRegistroEmPlacas(seriesDeTrabalhoPorData(dias, 'supino'))).toBe(false);
  });

  it('a carga da data usa as placas do registro, sem dividir kg', () => {
    const doDia = seriesDeTrabalhoPorData(dias, 'leg').get('2026-11-30');
    expect(textoDaCargaNoProgresso({ maiorCargaTrabalho: 30 }, doDia, 'kg')).toBe('6 placas (≈ 30 kg, estimado)');
    // Com placas no dia mas sem casar a carga: só o kg estimado, nunca placas inventadas.
    expect(textoDaCargaNoProgresso({ maiorCargaTrabalho: 32 }, doDia, 'kg')).toBe('≈ 32 kg, estimado');
    expect(textoDaCargaNoProgresso({ maiorCargaTrabalho: 40 }, [serie({ carga: 40 })], 'kg')).toBe('40 kg');
    expect(textoDaCargaNoProgresso({ maiorCargaTrabalho: 40 }, undefined, 'kg')).toBe('40 kg');
    expect(textoDaCargaNoProgresso({ maiorCargaTrabalho: null }, doDia, 'kg')).toBe('—');
  });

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
