import type { Alimento, ItemDieta } from '../api/tipos';
import { comQuantidadeDigitada, normalizarDieta, trocarAlimento } from './dieta';
import { comMedidaCaseira, medidasDoAlimento, pesoDaMedidaDoItem, pluralDaMedida, textoDaQuantidade } from './medidaCaseira';

jest.mock('./uid', () => ({ novoUid: () => 'uid' }));

/** Alimentos e números fictícios. */
const item = (extra: Partial<ItemDieta> = {}): ItemDieta => ({
  uid: 'i', alimentoId: 'arroz', nome: 'Arroz', quantidade: 100, unidade: 'g', kcal: 128, proteina: 2.5, carboidrato: 28,
  gordura: 0.2, manual: false, ...extra,
});
const arroz: Alimento = {
  id: 'arroz', nome: 'Arroz', baseQuantidade: 100, baseUnidade: 'g', kcal: 128, proteina: 2.5, carboidrato: 28, gordura: 0.2,
  gramasPorUnidade: null, fonte: null, origem: 'CATALOGO', fatorCorrecao: null, fatorCoccao: null, grupo: null,
  medidasCaseiras: [{ nome: 'colher de sopa', quantidade: 25 }],
};

describe('medida caseira', () => {
  it('plural do núcleo e do que concorda com ele, até a preposição', () => {
    expect(pluralDaMedida('colher de sopa')).toBe('colheres de sopa');
    expect(pluralDaMedida('fatia')).toBe('fatias');
    expect(pluralDaMedida('porção')).toBe('porções');
    // Antes saía "pasteis" (sem acento) e "copos americano": o teste fixava o erro.
    expect(pluralDaMedida('pastel')).toBe('pastéis');
    expect(pluralDaMedida('pão')).toBe('pães');
    expect(pluralDaMedida('copo americano')).toBe('copos americanos');
    expect(pluralDaMedida('pão francês')).toBe('pães franceses');
    expect(pluralDaMedida('fatia média')).toBe('fatias médias');
    expect(pluralDaMedida('xícara (chá)')).toBe('xícaras (chá)');  });

  it('mostra a medida e o peso real; sem medida, só o peso; sem quantidade, "—"', () => {
    expect(textoDaQuantidade(item({ medidaCaseira: 'colher de sopa', medidaCaseiraQtd: 4 }))).toBe('4 colheres de sopa (100 g)');
    expect(textoDaQuantidade(item({ medidaCaseira: 'fatia', medidaCaseiraQtd: 1, quantidade: 25 }))).toBe('1 fatia (25 g)');
    expect(textoDaQuantidade(item())).toBe('100 g');
    expect(textoDaQuantidade(item({ quantidade: null, medidaCaseira: 'fatia', medidaCaseiraQtd: 2 }))).toBe('—');
  });

  it('escolher a medida grava o peso real em g e editar os gramas tira a medida', () => {
    const com = comMedidaCaseira(item({ quantidade: 10 }), arroz.medidasCaseiras![0], 4, arroz);
    expect(com).toMatchObject({ medidaCaseira: 'colher de sopa', medidaCaseiraQtd: 4, quantidade: 100, unidade: 'g' });
    expect(pesoDaMedidaDoItem(com)).toBe(25);
    expect(comQuantidadeDigitada(com, { quantidade: 120 })).toMatchObject({ quantidade: 120, medidaCaseira: null, medidaCaseiraQtd: null });
  });

  it('trocar o alimento tira a medida (o peso era do anterior)', () => {
    const outro = { ...arroz, id: 'feijao', nome: 'Feijão' };
    expect(trocarAlimento(item({ medidaCaseira: 'colher de sopa', medidaCaseiraQtd: 4 }), outro).medidaCaseira).toBeNull();
  });

  it('só oferece medidas de alimento em g ou ml', () => {
    expect(medidasDoAlimento(arroz)).toHaveLength(1);
    expect(medidasDoAlimento({ ...arroz, baseUnidade: 'un' })).toEqual([]);
    expect(medidasDoAlimento(undefined)).toEqual([]);
  });

  it('normalizar mantém medida, substitutos e nome da biblioteca (o próximo salvar não os apaga)', () => {
    const lido = normalizarDieta({ refeicoes: [{ uid: 'r', nome: 'Almoço', opcoes: [{ uid: 'o', rotulo: 'A', itens: [{
      ...item(), medidaCaseira: 'colher de sopa', medidaCaseiraQtd: 4, nomeBiblioteca: 'Arroz, tipo 1, cozido',
      substitutos: [{ alimentoId: 'm', nome: 'Macarrão', quantidade: 110, unidade: 'g' }],
    }] }] }] });
    expect(lido.refeicoes[0].opcoes[0].itens[0]).toMatchObject({
      medidaCaseira: 'colher de sopa', medidaCaseiraQtd: 4, nomeBiblioteca: 'Arroz, tipo 1, cozido',
      substitutos: [{ alimentoId: 'm', nome: 'Macarrão', quantidade: 110, unidade: 'g' }],
    });
    expect(normalizarDieta({ refeicoes: [{ uid: 'r', nome: 'A', opcoes: [{ uid: 'o', rotulo: 'A', itens: [item()] }] }] })
      .refeicoes[0].opcoes[0].itens[0]).toMatchObject({ medidaCaseira: null, substitutos: [], nomeBiblioteca: null });
  });
});
