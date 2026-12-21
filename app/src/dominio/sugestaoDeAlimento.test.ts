import type { Alimento } from '../api/tipos';
import { sugestoesDaBiblioteca, SUGESTOES_MAXIMAS, tituloDaSugestao } from './sugestaoDeAlimento';

const alimento = (id: string, nome: string, grupo: string | null = null): Alimento => ({
  id, nome, baseQuantidade: 100, baseUnidade: 'g', kcal: 100, proteina: 1, carboidrato: 1, gordura: 1, fibra: null,
  gramasPorUnidade: null, fonte: null, origem: 'CONSULTORIA', fatorCorrecao: null, fatorCoccao: null, grupo,
});

const BIBLIOTECA = [
  alimento('a1', 'Arroz cozido tipo 1', 'Cereais'),
  alimento('a2', 'Arroz integral cozido', 'Cereais'),
  alimento('a3', 'Arroz'),
  alimento('a4', 'Farinha de arroz'),
  alimento('a5', 'Feijão carioca', 'Leguminosas'),
  alimento('a6', 'Arroz branco com açafrão'),
];
const manual = (nome: string) => ({ manual: true, alimentoId: null, nome });

describe('sugestoesDaBiblioteca', () => {
  test('acha pelo mesmo caminho da folha de alimentos (sem acento nem caixa, cada palavra) e põe o nome igual primeiro', () => {
    const r = sugestoesDaBiblioteca(manual('ARROZ'), BIBLIOTECA);
    expect(r.map((a) => a.id)).toEqual(['a3', 'a1', 'a2']);
    expect(sugestoesDaBiblioteca(manual('feijao'), BIBLIOTECA).map((a) => a.id)).toEqual(['a5']);
    expect(sugestoesDaBiblioteca(manual('cozido arroz'), BIBLIOTECA).map((a) => a.id)).toEqual(['a1', 'a2']);
  });

  test('mostra no máximo 3', () => {
    expect(sugestoesDaBiblioteca(manual('arroz'), BIBLIOTECA)).toHaveLength(SUGESTOES_MAXIMAS);
  });

  test('só item manual sem vínculo recebe sugestão, e nome curto demais não sugere', () => {
    expect(sugestoesDaBiblioteca({ manual: false, alimentoId: 'a3', nome: 'Arroz' }, BIBLIOTECA)).toEqual([]);
    expect(sugestoesDaBiblioteca({ manual: true, alimentoId: 'a3', nome: 'Arroz' }, BIBLIOTECA)).toEqual([]);
    expect(sugestoesDaBiblioteca(manual('ar'), BIBLIOTECA)).toEqual([]);
    expect(sugestoesDaBiblioteca(manual('  '), BIBLIOTECA)).toEqual([]);
  });

  test('sem biblioteca ou sem combinação não há sugestão', () => {
    expect(sugestoesDaBiblioteca(manual('arroz'), undefined)).toEqual([]);
    expect(sugestoesDaBiblioteca(manual('arroz'), [])).toEqual([]);
    expect(sugestoesDaBiblioteca(manual('quinoa fictícia'), BIBLIOTECA)).toEqual([]);
  });

  test('o título concorda com a quantidade', () => {
    expect(tituloDaSugestao(1)).toBe('Parece com um alimento da biblioteca');
    expect(tituloDaSugestao(2)).toBe('Parece com alimentos da biblioteca');
  });
});
