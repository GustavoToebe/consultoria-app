import { cargasPossiveis } from './cargasPossiveis';
import {
  comNumerosDaPilha, comPlacaCorrigida, erroDaPilha, indiceDaPlaca, janelaDaPilha, kgDasPlacas, montarPilha, normalizarPesos,
  pesosDoRascunho, placaVizinha, rascunhoDaPilha, textoDaPilha,
} from './pilhaDaMaquina';

// A foto do pedido: 10 a 295 lb, de 15 em 15.
const DA_FOTO = montarPilha(10, 15, 295, 'lb')!;
const KG_DA_FOTO = [4.5, 11, 18, 25, 32, 39, 45, 52, 59, 66, 73, 79, 86, 93, 100, 107, 113, 120, 127, 134];

describe('pilha da máquina', () => {
  it('monta as 20 placas da foto, com o kg arredondado como na máquina', () => {
    expect(kgDasPlacas(DA_FOTO, 'kg')).toEqual(KG_DA_FOTO);
    expect(DA_FOTO.placas.map((p) => p.escrito).slice(0, 3)).toEqual([10, 25, 40]);
    expect(textoDaPilha(DA_FOTO)).toBe('4,5 a 134 kg · 20 placas');
    expect(textoDaPilha(DA_FOTO, 'lb')).toBe('10 a 295 lb · 20 placas');
  });

  it('quem usa libra numa máquina em libra grava o que está escrito', () => {
    expect(kgDasPlacas(DA_FOTO, 'lb')[5]).toBeCloseTo(38.56, 1);
    expect(kgDasPlacas(montarPilha(5, 5, 20, 'kg'), 'lb')).toEqual([5, 10, 15, 20]);
  });

  it('a última entra mesmo fora do passo; sem os três números ou acima de 60 placas não monta', () => {
    expect(montarPilha(5, 10, 30, 'kg')!.placas.map((p) => p.kg)).toEqual([5, 15, 25, 30]);
    expect(montarPilha(null, 5, 30, 'kg')).toBeNull();
    expect(montarPilha(30, 5, 5, 'kg')).toBeNull();
    expect(montarPilha(1, 1, 61, 'kg')).toBeNull();
  });

  it('pilha irregular: cada placa se corrige, e peso que não cresce não passa', () => {
    const r = comNumerosDaPilha(rascunhoDaPilha(null, 'kg'), { primeira: 5, passo: 5, ultima: 20 });
    expect(pesosDoRascunho(comPlacaCorrigida(r, 1, 'kg', 7.5))!.placas.map((p) => p.kg)).toEqual([5, 7.5, 15, 20]);
    expect(erroDaPilha(comPlacaCorrigida(r, 1, 'kg', 15).placas)).toMatch(/placa 3/);
    expect(pesosDoRascunho(comPlacaCorrigida(r, 2, 'kg', null))).toBeNull();
    // Em libra, o kg corrigido fica; mudar o escrito sugere o kg de novo.
    const lb = comNumerosDaPilha(rascunhoDaPilha(null, 'lb'), { primeira: 10, passo: 15, ultima: 40 });
    expect(comPlacaCorrigida(lb, 1, 'kg', 11.5).placas[1]).toEqual({ escrito: 25, kg: 11.5 });
    expect(comPlacaCorrigida(lb, 1, 'escrito', 30).placas[1]).toEqual({ escrito: 30, kg: 14 });
  });

  it('o rascunho dos pesos salvos devolve os três números e as correções', () => {
    expect(rascunhoDaPilha(DA_FOTO, 'kg')).toMatchObject({ unidade: 'lb', primeira: 10, passo: 15, ultima: 295 });
    expect(pesosDoRascunho(rascunhoDaPilha(DA_FOTO, 'kg'))).toEqual(DA_FOTO);
  });

  it('lixo guardado vira sem pesos', () => {
    for (const lixo of [null, 3, {}, { unidade: 'st', placas: [] }, { unidade: 'kg', placas: [] }, { unidade: 'kg', placas: [null] },
      { unidade: 'kg', placas: [{ kg: 10, escrito: 10 }, { kg: 5, escrito: 5 }] }]) expect(normalizarPesos(lixo)).toBeNull();
    expect(normalizarPesos(JSON.parse(JSON.stringify(DA_FOTO)))).toEqual(DA_FOTO);
  });

  it('cinco à vista com a escolhida no meio, e − e + andam uma placa', () => {
    expect(janelaDaPilha(20, 5)).toEqual({ inicio: 3, fim: 8, acima: 3, abaixo: 12 });
    expect(janelaDaPilha(20, 0)).toEqual({ inicio: 0, fim: 5, acima: 0, abaixo: 15 });
    expect(janelaDaPilha(20, 19)).toEqual({ inicio: 15, fim: 20, acima: 15, abaixo: 0 });
    expect(janelaDaPilha(3, -1)).toEqual({ inicio: 0, fim: 3, acima: 0, abaixo: 0 });
    expect(indiceDaPlaca(KG_DA_FOTO, 39)).toBe(5);
    expect(indiceDaPlaca(KG_DA_FOTO, 40)).toBe(-1);
    expect(placaVizinha(KG_DA_FOTO, 39, 1)).toBe(6);
    expect(placaVizinha(KG_DA_FOTO, 40, 1)).toBe(6);
    expect(placaVizinha(KG_DA_FOTO, 40, -1)).toBe(5);
    expect(placaVizinha(KG_DA_FOTO, 134, 1)).toBe(19);
    expect(placaVizinha(KG_DA_FOTO, 4.5, -1)).toBe(0);
    expect(placaVizinha(KG_DA_FOTO, null, 1)).toBe(0);
  });

  it('a sugestão anda nas placas da máquina, com ou sem academia', () => {
    const possiveis = cargasPossiveis('PILHA', null, KG_DA_FOTO)!;
    expect(possiveis.proximaAcima(32)).toBe(39);
    expect(possiveis.maisProxima(33)).toBe(32);
    expect(cargasPossiveis('PILHA', null)).toBeNull();
  });
});
