import type { Alimento, ItemDieta } from '../api/tipos';
import { comQuantidadeDigitada, somar } from './dieta';
import { calcularQuantidadeEquivalente, escalarSubstitutos, novoSubstituto, podeSubstituir, SUBSTITUTOS_MAXIMO, textoDoSubstituto } from './substitutos';

/** Alimentos e números fictícios (por 100 g). */
const alimento = (id: string, extra: Partial<Alimento> = {}): Alimento => ({
  id, nome: id, baseQuantidade: 100, baseUnidade: 'g', kcal: 150, proteina: 5, carboidrato: 30, gordura: 1,
  gramasPorUnidade: null, fonte: null, origem: 'MANUAL', fatorCorrecao: null, fatorCoccao: null, grupo: null, ...extra,
});
const arroz: ItemDieta = {
  uid: 'i', alimentoId: 'arroz', nome: 'Arroz', quantidade: 100, unidade: 'g', kcal: 128, proteina: 2.5, carboidrato: 28,
  gordura: 0.2, manual: false,
};

describe('substitutos', () => {
  it('equivalência pelo macro dominante (carboidrato), arredondada a 5 g', () => {
    // 28 g de carboidrato ÷ (25 g por 100 g) = 112 g → 110 g.
    expect(calcularQuantidadeEquivalente(arroz, alimento('macarrao', { carboidrato: 25 }))).toBe(110);
  });

  it('sem o macro dominante no substituto, vai pela kcal; sem dado nenhum, não inventa', () => {
    // 128 kcal ÷ (200 kcal por 100 g) = 64 g → 65 g.
    expect(calcularQuantidadeEquivalente(arroz, alimento('pao', { carboidrato: null, kcal: 200 }))).toBe(65);
    expect(calcularQuantidadeEquivalente(arroz, alimento('nada', { kcal: null, proteina: null, carboidrato: null, gordura: null }))).toBeNull();
    expect(calcularQuantidadeEquivalente({ ...arroz, kcal: null, proteina: null, carboidrato: null, gordura: null }, alimento('x'))).toBeNull();
  });

  it('em unidade arredonda a meia unidade e nunca dá zero', () => {
    expect(calcularQuantidadeEquivalente(arroz, alimento('ovo', { baseQuantidade: 1, baseUnidade: 'un', carboidrato: 300 }))).toBe(0.5);
  });

  it('novo substituto: a equivalência ou a base do alimento', () => {
    expect(novoSubstituto(arroz, alimento('macarrao', { carboidrato: 25 }))).toEqual({ alimentoId: 'macarrao', nome: 'macarrao', quantidade: 110, unidade: 'g' });
    expect(novoSubstituto(arroz, alimento('nada', { kcal: null, proteina: null, carboidrato: null, gordura: null })).quantidade).toBe(100);
  });

  it('até 6, sem o próprio alimento nem repetido', () => {
    const cheio = { ...arroz, substitutos: Array.from({ length: SUBSTITUTOS_MAXIMO }, (_, n) => ({ alimentoId: `s${n}`, nome: 's', quantidade: 1, unidade: 'g' as const })) };
    expect(podeSubstituir(arroz, alimento('arroz'))).toBe(false);
    expect(podeSubstituir(cheio, alimento('novo'))).toBe(false);
    expect(podeSubstituir({ ...arroz, substitutos: [{ alimentoId: 'm', nome: 'm', quantidade: 1, unidade: 'g' }] }, alimento('m'))).toBe(false);
    expect(podeSubstituir(arroz, alimento('m'))).toBe(true);
  });

  it('mudar a quantidade do item leva os substitutos na mesma proporção', () => {
    const subs = [{ alimentoId: 'm', nome: 'Macarrão', quantidade: 110, unidade: 'g' as const }];
    expect(escalarSubstitutos(subs, 100, 150)).toEqual([{ ...subs[0], quantidade: 165 }]);
    expect(comQuantidadeDigitada({ ...arroz, substitutos: subs }, { quantidade: 200 }).substitutos?.[0].quantidade).toBe(220);
    expect(escalarSubstitutos(subs, null, 150)).toBe(subs);
  });

  it('substituto nunca soma no total', () => {
    const comSub = { ...arroz, substitutos: [{ alimentoId: 'm', nome: 'Macarrão', quantidade: 500, unidade: 'g' as const }] };
    expect(somar([comSub]).kcal).toBe(128);
  });

  it('texto do substituto', () => {
    expect(textoDoSubstituto({ alimentoId: null, nome: 'Macarrão', quantidade: 110, unidade: 'g' })).toBe('Macarrão · 110 g');
    expect(textoDoSubstituto({ alimentoId: null, nome: 'Macarrão', quantidade: null, unidade: 'g' })).toBe('Macarrão · —');
  });
});
