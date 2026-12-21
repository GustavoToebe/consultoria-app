import type { CatalogoAlimento, ItemDieta, Refeicao } from '../api/tipos';
import { recalcularItem, trocarAlimento, novoItem } from './dieta';
import { origemDoAlimento } from './escolhaDoAlimento';
import {
  alimentoDaTaco, baseadoNaTaco, CITACAO_DA_TACO, ehDaTaco, emLotes, fonteDaTaco, idsDosAlimentosDaDieta, LIMITE_DA_TACO, sodioNaTela, tacoDaBusca,
  temTracoNaLinhaComSodio, valorComMarca,
} from './taco';

jest.mock('./uid', () => ({ novoUid: () => 'uid' }));

const FONTE = 'TACO 4ª ed. (2011), NEPA/UNICAMP';
const catalogo = (extra: Partial<CatalogoAlimento> = {}): CatalogoAlimento => ({
  id: 'c0000000-0000-4000-8000-000000000001', nome: 'Arroz fictício, cozido', baseQuantidade: 100, baseUnidade: 'g', kcal: 128,
  proteina: 2.5, carboidrato: 28.1, gordura: 0.2, fibra: 1.6, sodio: 1, fonte: FONTE, grupo: 'Cereais e derivados', codigoFonte: '3',
  tracos: [], fatorCorrecao: 1, fatorCoccao: 2.5, naBiblioteca: false, medidasCaseiras: [{ nome: 'colher de sopa', quantidade: 25 }], ...extra,
});

describe('alimentoDaTaco', () => {
  it('leva id, valores, fatores, grupo e medidas do catálogo, com a citação e a origem TACO', () => {
    const a = alimentoDaTaco(catalogo());
    expect(a).toMatchObject({
      id: 'c0000000-0000-4000-8000-000000000001', nome: 'Arroz fictício, cozido', baseQuantidade: 100, baseUnidade: 'g', kcal: 128, proteina: 2.5,
      carboidrato: 28.1, gordura: 0.2, fibra: 1.6, fonte: CITACAO_DA_TACO, origem: 'TACO', fatorCorrecao: 1, fatorCoccao: 2.5,
      grupo: 'Cereais e derivados', medidasCaseiras: [{ nome: 'colher de sopa', quantidade: 25 }], gramasPorUnidade: null,
    });
    expect(ehDaTaco(a)).toBe(true);
    expect(baseadoNaTaco(a)).toBe(false);
    expect(origemDoAlimento(a)).toBe('TACO');
  });

  it('nulo continua nulo: kcal, macros e fibra sem dado nunca viram zero', () => {
    const a = alimentoDaTaco(catalogo({ kcal: null, proteina: null, fibra: undefined, medidasCaseiras: undefined }));
    expect(a.kcal).toBeNull();
    expect(a.proteina).toBeNull();
    expect(a.fibra).toBeNull();
    expect(a.medidasCaseiras).toEqual([]);
  });

  it('o item da dieta guarda o id do catálogo e os valores proporcionais, sem recalcular a kcal pelos macros', () => {
    const a = alimentoDaTaco(catalogo());
    const item = recalcularItem({ ...novoItem(a), quantidade: 150 }, a);
    expect(item).toMatchObject({ alimentoId: a.id, manual: false, kcal: 192, proteina: 3.75, carboidrato: 42.15, gordura: 0.3, fibra: 2.4 });
    expect(trocarAlimento({ ...novoItem(), quantidade: 50 }, alimentoDaTaco(catalogo({ kcal: null }))))
      .toMatchObject({ alimentoId: a.id, manual: false, kcal: null, proteina: 1.25 });
  });
});

describe('selos', () => {
  it('"Baseado na TACO": cópia da biblioteca (origem CATALOGO) com a fonte da TACO', () => {
    expect(baseadoNaTaco({ origem: 'CATALOGO', fonte: FONTE })).toBe(true);
    expect(baseadoNaTaco({ origem: 'CATALOGO', fonte: 'Batel Grill. Tabela de informação nutricional.' })).toBe(false);
    expect(baseadoNaTaco({ origem: 'MANUAL', fonte: 'TACO' })).toBe(false);
    expect(ehDaTaco({ origem: 'CATALOGO' })).toBe(false);
  });
  it('fonte da TACO sem caixa e sem espaço nas pontas', () => {
    expect(fonteDaTaco('  taco 4ª ed.')).toBe(true);
    expect(fonteDaTaco(null)).toBe(false);
  });
});

describe('valor com marca', () => {
  const g = (v: number) => `${v} g`;
  it('"Tr" no traço (o valor vem 0), "—" sem dado, senão o número', () => {
    expect(valorComMarca(0, true, g)).toBe('Tr');
    expect(valorComMarca(null, false, g)).toBe('—');
    expect(valorComMarca(undefined, false, g)).toBe('—');
    expect(valorComMarca(0, false, g)).toBe('0 g');
  });
  it('sódio em mg', () => {
    expect(sodioNaTela(catalogo({ sodio: 1234 }))).toBe('1.234 mg');
    expect(sodioNaTela(catalogo({ sodio: 0, tracos: ['sodio'] }))).toBe('Tr');
    expect(sodioNaTela(catalogo({ sodio: null }))).toBe('—');
  });
  it('o "Tr" do sódio acende a legenda na linha da TACO', () => {
    expect(temTracoNaLinhaComSodio({ tracos: ['sodio'] })).toBe(true);
    expect(temTracoNaLinhaComSodio({ tracos: ['gordura'] })).toBe(true);
    expect(temTracoNaLinhaComSodio({ tracos: [] })).toBe(false);
  });
});

describe('tacoDaBusca', () => {
  it('tira o Batel Grill, mostra até 30 e conta os que casaram', () => {
    const itens = [...Array.from({ length: 40 }, (_, i) => catalogo({ id: `t${i}` })), catalogo({ id: 'b', fonte: 'Batel Grill. Tabela.' })];
    const r = tacoDaBusca({ itens, total: 41 });
    expect(r.itens).toHaveLength(LIMITE_DA_TACO);
    expect(r.itens.some((c) => c.id === 'b')).toBe(false);
    expect(r.total).toBe(40);
  });
  it('além da página, o resto conta como TACO', () => {
    expect(tacoDaBusca({ itens: [catalogo()], total: 250 }).total).toBe(250);
  });
});

describe('ids da dieta', () => {
  const item = (uid: string, alimentoId: string | null, extra: Partial<ItemDieta> = {}): ItemDieta =>
    ({ uid, alimentoId, nome: uid, quantidade: 100, unidade: 'g', kcal: null, proteina: null, carboidrato: null, gordura: null, manual: alimentoId === null, ...extra });
  const ref = (...itens: ItemDieta[]): Refeicao => ({ uid: 'r', nome: 'R', horario: null, observacao: null, modoDePreparo: null, opcoes: [{ uid: 'o', rotulo: 'A', itens }, { uid: 'o2', rotulo: 'B', itens: [item('b', 'z')] }] });
  it('raiz, variações, todas as opções e os substitutos, sem o manual e sem repetir', () => {
    const c = {
      refeicoes: [ref(item('1', 'b'), item('2', null), item('3', 'a', { substitutos: [{ alimentoId: 'c', nome: 'C', quantidade: 1, unidade: 'g' }, { alimentoId: null, nome: 'D', quantidade: 1, unidade: 'g' }] }))],
      variacoes: [{ uid: 'v', rotulo: 'V', dias: [1], refeicoes: [ref(item('4', 'a'), item('5', 'x', { manual: true }))] }],
    };
    expect(idsDosAlimentosDaDieta(c)).toEqual(['a', 'b', 'c', 'z']);
  });
  it('lotes de 100', () => {
    const ids = Array.from({ length: 201 }, (_, i) => String(i));
    expect(emLotes(ids).map((l) => l.length)).toEqual([100, 100, 1]);
    expect(emLotes([])).toEqual([]);
  });
});
