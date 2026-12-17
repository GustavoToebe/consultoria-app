import type { Alimento, ItemDieta } from '../api/tipos';
import { comQuantidadeDigitada, normalizarDieta, trocarAlimento } from './dieta';
import { comMedidaCaseira, MEDIDAS_CASEIRAS_PADRAO, medidaDoTexto, medidasDoAlimento, pesoDaMedidaDoItem, pluralDaMedida, sugestoesDeMedida, textoDaQuantidade } from './medidaCaseira';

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
  it('preserva a descrição e o peso da porção composta no snapshot sem mudar itens antigos', () => {
    const medida = { nome: 'porção', quantidade: 37.25, padrao: true, descricao: '3 unidades (6 metades)' };
    const resultado = comMedidaCaseira(item(), medida, 2, arroz);
    expect(comMedidaCaseira(item(), medida, 1, arroz).quantidade).toBe(37.25);
    expect(resultado).toMatchObject({ medidaCaseira: 'porção (3 unidades (6 metades))', medidaCaseiraQtd: 2, quantidade: 74.5 });
    expect(textoDaQuantidade(resultado)).toBe('2 porções (3 unidades (6 metades)) (74,5 g)');
    expect(textoDaQuantidade(item({ medidaCaseira: 'colher de sopa', medidaCaseiraQtd: 0.5 }))).toBe('0,5 colher de sopa (100 g)');
  });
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

describe('sugestões do nome da medida', () => {
  const com = (...nomes: string[]) => ({ medidasCaseiras: nomes.map((nome) => ({ nome, quantidade: 10 })) });

  it('sem nada gravado, só as padrão, em ordem alfabética', () => {
    expect(sugestoesDeMedida([], '')).toEqual([...MEDIDAS_CASEIRAS_PADRAO].sort((a, b) => a.localeCompare(b, 'pt-BR')));
  });

  it('o nome gravado entra uma vez só e vence a forma padrão (sem acento, caixa e espaços sobrando)', () => {
    const lista = sugestoesDeMedida([com('Colher de cha ', 'Marmita'), com('marmita'), { medidasCaseiras: undefined }], '');
    expect(lista).toContain('Colher de cha');
    expect(lista).not.toContain('colher de chá');
    expect(lista.filter((n) => n.toLowerCase() === 'marmita')).toEqual(['Marmita']);
  });

  it('o texto atual, se novo, vai no topo; nome vazio não entra', () => {
    expect(sugestoesDeMedida([com('  ')], 'Tigela  média')[0]).toBe('Tigela média');
    expect(sugestoesDeMedida([], 'xícara').filter((n) => n === 'xícara')).toHaveLength(1);
  });

  it('o digitado reaproveita a sugestão parecida ou vira medida nova', () => {
    const lista = sugestoesDeMedida([], '');
    expect(medidaDoTexto('XICARA', lista)).toBe('xícara');
    expect(medidaDoTexto(' tigela ', lista)).toBe('tigela');
    expect(medidaDoTexto('   ', lista)).toBeNull();
  });
});
