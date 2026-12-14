import { somar } from '../dominio/dieta';
import type { ItemDieta } from '../api/tipos';
import { fibraParcial, kcalComParcial, macrosParciais, textoDaFibra, valoresPorExtenso } from './ValoresDaDieta';

jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({}) }));
jest.mock('./Texto', () => ({ Texto: () => null }));
jest.mock('./Campos', () => ({ CampoNumerico: () => null }));

/** Fibra (V089, 18/11) nos valores da dieta: neutra, depois dos macros; "—" sem valor e "(parcial)" só com soma de uma parte. */
const macros = { kcal: 100, proteina: 1, carboidrato: 2, gordura: 3 };

describe('textoDaFibra', () => {
  it('sem a chave, não fala da fibra; nula é "—"; com valor, uma casa', () => {
    expect(textoDaFibra(macros)).toBeNull();
    expect(textoDaFibra({ ...macros, fibra: null })).toBe('Fibra —');
    expect(textoDaFibra({ ...macros, fibra: 2.75, fibraCompleta: true })).toBe('Fibra 2,8 g');
  });

  it('parcial só com valor e algum item sem fibra; "—" nunca é parcial', () => {
    expect(textoDaFibra({ ...macros, fibra: 12, fibraCompleta: false })).toBe('Fibra 12,0 g (parcial)');
    expect(fibraParcial({ ...macros, fibra: null, fibraCompleta: false })).toBe(false);
    expect(fibraParcial({ ...macros, fibra: 0, fibraCompleta: false })).toBe(true);
    // Alimento da biblioteca: sem `fibraCompleta`, nunca parcial.
    expect(fibraParcial({ ...macros, fibra: 1 })).toBe(false);
  });
});

describe('valoresPorExtenso com fibra', () => {
  it('lê a fibra depois dos macros; sem valor, "sem dado" (editor e aluno)', () => {
    expect(valoresPorExtenso({ ...macros, fibra: 1.5, fibraCompleta: false })).toBe('100 kcal, proteína 1,0 g, carboidrato 2,0 g, gordura 3,0 g, fibra 1,5 g, parcial');
    expect(valoresPorExtenso({ ...macros, fibra: null })).toBe('100 kcal, proteína 1,0 g, carboidrato 2,0 g, gordura 3,0 g, fibra sem dado');
  });
});

/** Kcal e macros parciais (hotfix 01/12): a regra da fibra, um "(parcial)" depois da kcal e "parcial" no leitor em cada valor. */
describe('kcal e macros parciais', () => {
  let n = 0;
  const item = (v: Partial<ItemDieta>): ItemDieta => ({ uid: `i${++n}`, alimentoId: null, nome: 'Item', quantidade: 1, unidade: 'g', kcal: null, proteina: null, carboidrato: null, gordura: null, manual: true, ...v });
  const cheio = item({ kcal: 100, proteina: 10, carboidrato: 5, gordura: 2 });

  it('todos com valor: soma inteira, sem parcial', () => {
    const t = somar([cheio, item({ kcal: 50, proteina: 1, carboidrato: 1, gordura: 1 })]);
    expect(kcalComParcial(t)).toBe('150 kcal');
    expect(valoresPorExtenso(t)).toBe('150 kcal, proteína 11,0 g, carboidrato 6,0 g, gordura 3,0 g, fibra sem dado');
  });

  it('parte com valor: soma do que tem e "parcial"', () => {
    const t = somar([cheio, item({})]);
    expect(kcalComParcial(t)).toBe('100 kcal (parcial)');
    expect(valoresPorExtenso(t)).toBe('100 kcal, parcial, proteína 10,0 g, parcial, carboidrato 5,0 g, parcial, gordura 2,0 g, parcial, fibra sem dado');
  });

  it('só um macro faltando: "(parcial)" depois da kcal, o leitor diz qual', () => {
    const t = somar([cheio, item({ kcal: 20, proteina: 1, carboidrato: 1 })]);
    expect(kcalComParcial(t)).toBe('120 kcal (parcial)');
    expect(valoresPorExtenso(t)).toBe('120 kcal, proteína 11,0 g, carboidrato 6,0 g, gordura 2,0 g, parcial, fibra sem dado');
  });

  it('nenhum com valor: "—", nunca zero nem parcial', () => {
    const t = somar([item({}), item({})]);
    expect(kcalComParcial(t)).toBe('— kcal');
    expect(valoresPorExtenso(t)).toBe('kcal sem dado, proteína sem dado, carboidrato sem dado, gordura sem dado, fibra sem dado');
  });

  it('item sozinho nunca é parcial', () => {
    expect(kcalComParcial(somar([item({})]))).toBe('— kcal');
  });
});

/** Dieta "Sem kcal" do aluno (D1 de 14/12): a kcal some também do leitor; o parcial passa a ser só o dos macros. */
describe('sem kcal', () => {
  it('o leitor não ouve a kcal', () => {
    expect(valoresPorExtenso({ ...macros, fibra: null }, true)).toBe('proteína 1,0 g, carboidrato 2,0 g, gordura 3,0 g, fibra sem dado');
  });
  it('macrosParciais ignora a kcal', () => {
    expect(macrosParciais({ ...macros, parcial: { kcal: true } })).toBe(false);
    expect(macrosParciais({ ...macros, parcial: { gordura: true } })).toBe(true);
    expect(macrosParciais(macros)).toBe(false);
  });
});
