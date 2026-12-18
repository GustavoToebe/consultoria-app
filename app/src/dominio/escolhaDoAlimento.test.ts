import type { Alimento, ItemDieta } from '../api/tipos';
import {
  alimentoCoincideComABusca, categoriaDoAlimento, chipsDosAlimentos, contagemDasOrigens, contagemDosGruposDeAlimento, contagemDosMacros,
  filtrosDoAlimentoAoAbrir, origemDoAlimento, passaNosFiltrosDoAlimento, porParecido, SEM_FILTROS_DE_ALIMENTOS, semOFiltroDoAlimento,
  textoDaQuantidadeSugerida,
} from './escolhaDoAlimento';
import { novoSubstituto } from './substitutos';

/** Dados fictícios. */
const alimento = (a: Partial<Alimento> & Pick<Alimento, 'id' | 'nome'>): Alimento => ({
  baseQuantidade: 100, baseUnidade: 'g', kcal: null, proteina: null, carboidrato: null, gordura: null, fibra: null, gramasPorUnidade: null,
  fonte: null, origem: 'MANUAL', fatorCorrecao: null, fatorCoccao: null, grupo: null, ...a,
});
const ARROZ_TACO = alimento({ id: 'a1', nome: 'Arroz, tipo 1, cozido', kcal: 128, proteina: 2.5, carboidrato: 28.1, gordura: 0.2, fibra: 1.6,
  fonte: 'TACO 4ª ed. (2011), NEPA/UNICAMP', origem: 'CATALOGO', grupo: 'Cereais e derivados', medidasCaseiras: [{ nome: 'colher de sopa', quantidade: 25 }] });
const ARROZ_CONSULTORIA = alimento({ id: 'a2', nome: 'Arroz branco cozido', kcal: 130, proteina: 2.7, carboidrato: 28, gordura: 0.3, grupo: 'Cereais e derivados' });
const FRANGO = alimento({ id: 'f', nome: 'Frango grelhado', kcal: 159, proteina: 32, carboidrato: 0, gordura: 2.5, fonte: 'Batel Grill. Tabela', origem: 'CATALOGO', grupo: 'Carnes' });
const AZEITE = alimento({ id: 'z', nome: 'Azeite', kcal: 884, proteina: 0, carboidrato: 0, gordura: 100, origem: 'IMPORTACAO', grupo: 'Gorduras e óleos' });
const SEM_MACRO = alimento({ id: 's', nome: 'Chá', kcal: null });
const BATATA = alimento({ id: 'b', nome: 'Batata cozida', kcal: 52, proteina: 1.2, carboidrato: 11.9, gordura: 0, grupo: 'Verduras, hortaliças e derivados' });
const TODOS = [ARROZ_TACO, ARROZ_CONSULTORIA, FRANGO, AZEITE, SEM_MACRO, BATATA];

const item = (i: Partial<ItemDieta>): ItemDieta => ({
  uid: 'i', alimentoId: 'a1', nome: 'Arroz', quantidade: 100, unidade: 'g', kcal: 128, proteina: 2.5, carboidrato: 28.1, gordura: 0.2, manual: false, ...i,
} as ItemDieta);

describe('origem do alimento', () => {
  it('a tabela pela fonte; sem ela, pela origem do cadastro', () => {
    expect(origemDoAlimento(ARROZ_TACO)).toBe('TACO');
    expect(origemDoAlimento(FRANGO)).toBe('Batel Grill');
    expect(origemDoAlimento(ARROZ_CONSULTORIA)).toBe('Consultoria');
    expect(origemDoAlimento(AZEITE)).toBe('Importado');
    expect(origemDoAlimento(alimento({ id: 'c', nome: 'X', origem: 'CATALOGO' }))).toBe('Catálogo');
  });
});

describe('contagens sobre a lista inteira', () => {
  it('grupos e origens em ordem alfabética; macros em P, C, G com zero também', () => {
    expect(contagemDosGruposDeAlimento(TODOS)).toEqual([
      { valor: 'Carnes', rotulo: 'Carnes', contagem: 1 },
      { valor: 'Cereais e derivados', rotulo: 'Cereais e derivados', contagem: 2 },
      { valor: 'Gorduras e óleos', rotulo: 'Gorduras e óleos', contagem: 1 },
      { valor: 'Verduras, hortaliças e derivados', rotulo: 'Verduras, hortaliças e derivados', contagem: 1 },
    ]);
    expect(contagemDasOrigens(TODOS).map((o) => [o.valor, o.contagem])).toEqual([['Batel Grill', 1], ['Consultoria', 3], ['Importado', 1], ['TACO', 1]]);
    expect(contagemDosMacros(TODOS).map((o) => [o.valor, o.contagem])).toEqual([['proteina', 1], ['carboidrato', 3], ['gordura', 1]]);
  });
});

describe('filtros', () => {
  const passam = (f: Partial<typeof SEM_FILTROS_DE_ALIMENTOS>) => TODOS.filter((a) => passaNosFiltrosDoAlimento(a, { ...SEM_FILTROS_DE_ALIMENTOS, ...f })).map((a) => a.id);
  it('cada filtro, e em E entre eles', () => {
    expect(passam({})).toEqual(['a1', 'a2', 'f', 'z', 's', 'b']);
    expect(passam({ grupos: new Set(['Cereais e derivados']) })).toEqual(['a1', 'a2']);
    expect(passam({ origens: new Set(['TACO', 'Importado']) })).toEqual(['a1', 'z']);
    expect(passam({ macros: new Set(['carboidrato']) })).toEqual(['a1', 'a2', 'b']);
    expect(passam({ medida: 'COM' })).toEqual(['a1']);
    expect(passam({ fibra: 'SEM' })).toEqual(['a2', 'f', 'z', 's', 'b']);
    expect(passam({ macros: new Set(['carboidrato']), fibra: 'COM' })).toEqual(['a1']);
  });
  it('chips na ordem do painel e o ✕ tira só aquele', () => {
    const f = { ...SEM_FILTROS_DE_ALIMENTOS, macros: new Set(['carboidrato']), fibra: 'COM' as const };
    expect(chipsDosAlimentos(f)).toEqual([{ chave: 'macros', texto: 'Macro predominante: Carboidrato' }, { chave: 'fibra', texto: 'Fibra: Com fibra' }]);
    expect(chipsDosAlimentos(semOFiltroDoAlimento(f, 'macros'))).toEqual([{ chave: 'fibra', texto: 'Fibra: Com fibra' }]);
  });
  it('abre filtrado pelo macro predominante do item; sem macro, sem filtro', () => {
    expect([...filtrosDoAlimentoAoAbrir(item({})).macros]).toEqual(['carboidrato']);
    expect([...filtrosDoAlimentoAoAbrir(item({ proteina: 30, carboidrato: 5, gordura: 1 })).macros]).toEqual(['proteina']);
    expect(filtrosDoAlimentoAoAbrir(item({ proteina: null, carboidrato: null, gordura: null }))).toEqual(SEM_FILTROS_DE_ALIMENTOS);
    expect(filtrosDoAlimentoAoAbrir(undefined)).toEqual(SEM_FILTROS_DE_ALIMENTOS);
  });
  it('a busca acha cada palavra no nome ou no grupo, sem acento', () => {
    expect(alimentoCoincideComABusca(ARROZ_TACO, 'arroz cozido')).toBe(true);
    expect(alimentoCoincideComABusca(BATATA, 'hortalicas')).toBe(true);
    expect(alimentoCoincideComABusca(FRANGO, 'arroz')).toBe(false);
  });
});

describe('quantidade sugerida do substituto', () => {
  it('é a mesma que o substituto novo grava: por calorias (padrão) mostra o que sobra; pelo macro, o macro', () => {
    const doItem = item({});
    expect(textoDaQuantidadeSugerida(doItem, BATATA)).toMatch(new RegExp(`^${novoSubstituto(doItem, BATATA).quantidade} g · (≈ mesmas calorias|diferença de [+−]\\d+ kcal)$`));
    expect(textoDaQuantidadeSugerida(doItem, BATATA, 'carboidrato')).toMatch(/^235 g · (exato|diferença de [+−][\d,]+ g)$/);
    expect(textoDaQuantidadeSugerida(doItem, BATATA, 'quantidade')).toBe(`${doItem.quantidade} ${doItem.unidade}`);
    // O frango não tem carboidrato: mantendo o carboidrato não há conta (não cai em outra base).
    expect(textoDaQuantidadeSugerida(doItem, FRANGO, 'carboidrato')).toBeNull();
    // Por calorias o frango entra (128 kcal ÷ 159 por 100 g = 80 g) e sobra menos de 5 kcal.
    expect(textoDaQuantidadeSugerida(doItem, FRANGO)).toBe('80 g · ≈ mesmas calorias');
    expect(textoDaQuantidadeSugerida(doItem, BATATA)).toBe('245 g · ≈ mesmas calorias');
    expect(textoDaQuantidadeSugerida(doItem, SEM_MACRO)).toBeNull();
    expect(novoSubstituto(doItem, SEM_MACRO).quantidade).toBeNull();
  });
  it('"Mais parecido com o atual": mesmo macro primeiro, depois a kcal mais próxima; sem conta, no fim', () => {
    expect(porParecido(item({}), [SEM_MACRO, AZEITE, FRANGO, BATATA, ARROZ_CONSULTORIA]).map((a) => a.id)).toEqual(['a2', 'b', 'f', 'z', 's']);
  });
});

describe('ícone pela categoria', () => {
  it('grupos do catálogo têm categoria; outro grupo ou sem grupo, nenhuma', () => {
    expect(categoriaDoAlimento('Cereais e derivados')).toBe('cereais');
    expect(categoriaDoAlimento('Verduras, hortaliças e derivados')).toBe('verduras');
    expect(categoriaDoAlimento('Produtos açucarados')).toBe('doces');
    expect(categoriaDoAlimento('Sucos naturais')).toBe('bebidas');
    expect(categoriaDoAlimento('Lanches da casa')).toBeNull();
    expect(categoriaDoAlimento(null)).toBeNull();
  });
});
