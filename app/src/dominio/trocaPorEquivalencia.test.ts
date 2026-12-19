import type { Alimento, ItemDieta, Refeicao } from '../api/tipos';
import { novoItem, recalcularItem } from './dieta';
import {
  arredondarNoPasso, AVISO_COZIDO_POR_CRU, AVISO_PARECIDO_COM_O_ATUAL, AVISO_CRU_POR_COZIDO, AVISO_TRES_VEZES, calcularTroca, diferencaNaTela, estadoDoPreparo,
  manterAoAbrir, nomesParecidos, textoDaDiferencaDeKcal, textoDaTroca, textoDoResto, tomDaDiferenca, trocarAlimentoMantendo, trocarAlimentoNasRefeicoesMantendo, type Manter,
} from './trocaPorEquivalencia';

/** Valores por 100 g no formato da TACO (dados de teste; nomes fictícios no padrão "Nome, estado"). */
const alimento = (id: string, nome: string, kcal: number | null, p: number | null, c: number | null, g: number | null, extra: Partial<Alimento> = {}): Alimento => ({
  id, nome, baseQuantidade: 100, baseUnidade: 'g', kcal, proteina: p, carboidrato: c, gordura: g, gramasPorUnidade: null, fonte: null, origem: 'TACO',
  fatorCorrecao: null, fatorCoccao: null, grupo: 'Cereais e derivados', ...extra,
});
const ARROZ = alimento('arroz', 'Arroz fictício, tipo 1, cozido', 128, 2.5, 28.1, 0.2);
const BATATA = alimento('batata', 'Batata fictícia, inglesa, cozida', 52, 1.2, 11.9, 0, { grupo: 'Verduras, hortaliças e derivados' });
const MANDIOCA = alimento('mandioca', 'Mandioca fictícia, cozida', 125, 0.6, 30.1, 0.3, { grupo: 'Verduras, hortaliças e derivados', medidasCaseiras: [{ nome: 'Colher de sopa', quantidade: 30 }] });
const MACARRAO = alimento('macarrao', 'Macarrão fictício, trigo, cozido', 102, 3.4, 19.9, 1.2);
const MACARRAO_CRU = alimento('macarrao-cru', 'Macarrão fictício, trigo, cru', 371, 10, 77.9, 1.3);
const FRANGO = alimento('frango', 'Frango fictício, peito, grelhado', 159, 32, 0, 2.5, { grupo: 'Carnes e derivados' });
const ALFACE = alimento('alface', 'Alface fictícia, crua', 15, 1.3, 1.7, 0.2, { grupo: 'Verduras, hortaliças e derivados' });
const AZEITE = alimento('azeite', 'Azeite fictício', 884, 0, 0, 100, { grupo: 'Gorduras e óleos' });
const SEM_MACROS = alimento('sem', 'Prato fictício só com kcal', 200, null, null, null);
const PAO = alimento('pao', 'Pão fictício', 135, 4, 26, 1.5, { baseQuantidade: 1, baseUnidade: 'un' });

const doAlimento = (a: Alimento, quantidade: number, extra: Partial<ItemDieta> = {}): ItemDieta => recalcularItem({ ...novoItem(a), uid: 'i1', quantidade, ...extra }, a);
const ARROZ_150 = doAlimento(ARROZ, 150); // 192 kcal, P 3,75, C 42,15, G 0,3

describe('calcularTroca', () => {
  it('aviso âmbar "Parecido com o alimento atual": outro id com o mesmo nome (normalizado); o próprio alimento e nomes diferentes, não', () => {
    const paoDeForma = alimento('pao-forma', 'Pão, trigo, forma, branco', 253, 7.6, 49.9, 2.7);
    const item = doAlimento(paoDeForma, 50);
    const parecido = alimento('pao-consultoria', 'Pão de forma branco', 250, 8, 49, 3, { origem: 'MANUAL' });
    expect(calcularTroca(item, parecido, 'kcal').avisos).toEqual([AVISO_PARECIDO_COM_O_ATUAL]);
    expect(calcularTroca(item, parecido, 'kcal', undefined, true).avisos).toEqual([AVISO_PARECIDO_COM_O_ATUAL]);
    expect(calcularTroca(item, paoDeForma, 'kcal').avisos).not.toContain(AVISO_PARECIDO_COM_O_ATUAL);
    expect(calcularTroca(item, PAO, 'kcal').avisos).not.toContain(AVISO_PARECIDO_COM_O_ATUAL);
    // Item renomeado: vale também o nome da biblioteca.
    expect(calcularTroca({ ...item, nome: 'Pão do café', nomeBiblioteca: 'Pão, trigo, forma, branco' }, parecido, 'kcal').avisos).toEqual([AVISO_PARECIDO_COM_O_ATUAL]);
  });

  it('nomesParecidos: sem acento, pontuação, ordem nem "de"; uma palavra só não basta contra um nome maior', () => {
    expect(nomesParecidos('Pão, trigo, forma, branco', 'Pão de forma branco')).toBe(true);
    expect(nomesParecidos('arroz FICTICIO, cozido', 'Arroz fictício cozido')).toBe(true);
    expect(nomesParecidos('Arroz', 'arroz')).toBe(true);
    expect(nomesParecidos('Arroz', 'Arroz integral cozido')).toBe(false);
    expect(nomesParecidos('Feijão preto cozido', 'Feijão carioca cozido')).toBe(false);
    expect(nomesParecidos('', 'Arroz')).toBe(false);
    expect(nomesParecidos(null, null)).toBe(false);
  });

  it.each<[string, ItemDieta, Alimento, Manter, string | null, string | null]>([
    ['arroz → batata mantendo calorias', ARROZ_150, BATATA, 'kcal', '370 g · 192 kcal · P +1 g · C +2 g · G 0 g', '≈ mesmas calorias'],
    ['arroz → frango mantendo proteína (abaixo de 50 g, de 1 em 1)', ARROZ_150, FRANGO, 'proteina', '12 g · 19 kcal · P 0 g · C −42 g · G 0 g', 'diferença de +0,09 g'],
    ['arroz → batata mantendo carboidrato', ARROZ_150, BATATA, 'carboidrato', '355 g · 185 kcal · P +1 g · C 0 g · G 0 g', 'diferença de +0,095 g'],
    ['arroz → batata mantendo a quantidade', ARROZ_150, BATATA, 'quantidade', '150 g · 78 kcal · P −2 g · C −24 g · G 0 g', null],
  ])('%s', (_, item, candidato, manter, linha, resto) => {
    const t = calcularTroca(item, candidato, manter);
    expect(textoDaTroca(t)).toBe(linha);
    expect(textoDoResto(t)).toBe(resto);
    expect(t.bloqueio).toBeNull();
  });

  it('valores e diferença saem da quantidade arredondada (os mesmos que a troca grava)', () => {
    const t = calcularTroca(ARROZ_150, BATATA, 'kcal');
    expect(t).toMatchObject({ quantidade: 370, unidade: 'g', medida: null, valores: { kcal: 192.4, proteina: 4.44, carboidrato: 44.03, gordura: 0 } });
    expect(t.diferenca).toEqual({ kcal: 0.4, proteina: 0.69, carboidrato: 1.88, gordura: -0.3 });
    expect(t.resto).toEqual({ nutriente: 'kcal', valor: 0.4 });
    const gravado = trocarAlimentoMantendo(ARROZ_150, BATATA, 'kcal');
    expect(gravado).toMatchObject({ alimentoId: 'batata', quantidade: 370, kcal: 192.4, proteina: 4.44, carboidrato: 44.03, gordura: 0 });
  });

  it('mantém gordura informada pelo item e recalcula os demais valores', () => {
    const item = doAlimento(FRANGO, 200);
    const troca = trocarAlimentoMantendo(item, AZEITE, 'gordura');
    expect(troca).toMatchObject({ quantidade: 5, gordura: 5, kcal: 44.2, proteina: 0, carboidrato: 0 });
  });

  it('modo quantidade: mantém quantidade e unidade, sem resto nem aviso de quantidade', () => {
    const t = calcularTroca(ARROZ_150, ALFACE, 'quantidade');
    expect(t).toMatchObject({ quantidade: 150, unidade: 'g', resto: null });
    expect(t.avisos).not.toContain(AVISO_TRES_VEZES);
  });

  it('arredondamento: g de 5 em 5, abaixo de 50 de 1 em 1, un em ½, nunca zero', () => {
    expect([arredondarNoPasso(369.2, 'g'), arredondarNoPasso(52, 'g'), arredondarNoPasso(49.6, 'g'), arredondarNoPasso(47.4, 'ml'), arredondarNoPasso(0.2, 'g')]).toEqual([370, 50, 50, 47, 1]);
    expect([arredondarNoPasso(1.3, 'un'), arredondarNoPasso(1.2, 'un'), arredondarNoPasso(0.1, 'un')]).toEqual([1.5, 1, 0.5]);
    // 192 kcal ÷ 135 kcal por unidade = 1,42 → 1,5 un.
    const t = calcularTroca(ARROZ_150, PAO, 'kcal');
    expect(t).toMatchObject({ quantidade: 1.5, unidade: 'un', valores: { kcal: 202.5 } });
    expect(textoDoResto(t)).toBe('diferença de +11 kcal');
  });

  it('medida caseira: ½ medida quando o candidato tem a mesma medida; senão, gramas', () => {
    const emColheres = doAlimento(ARROZ, 150, { medidaCaseira: 'colher de sopa', medidaCaseiraQtd: 6 });
    // 192 ÷ 125 × 100 = 153,6 g = 5,12 colheres de 30 g → 5 colheres (150 g).
    const t = calcularTroca(emColheres, MANDIOCA, 'kcal');
    expect(t).toMatchObject({ quantidade: 150, unidade: 'g', medida: { nome: 'Colher de sopa', qtd: 5 } });
    expect(textoDaTroca(t)).toBe('5 Colheres de sopa (150 g) · 188 kcal · P −3 g · C +3 g · G 0 g');
    expect(trocarAlimentoMantendo(emColheres, MANDIOCA, 'kcal')).toMatchObject({ quantidade: 150, medidaCaseira: 'Colher de sopa', medidaCaseiraQtd: 5, kcal: 187.5 });
    // A batata não tem "colher de sopa": gramas, e a medida do arroz sai.
    expect(calcularTroca(emColheres, BATATA, 'kcal')).toMatchObject({ quantidade: 370, medida: null });
    expect(trocarAlimentoMantendo(emColheres, BATATA, 'kcal')).toMatchObject({ quantidade: 370, medidaCaseira: null, medidaCaseiraQtd: null });
  });

  it('bloqueio: nutriente zero ou sem dado no candidato, item sem o valor, item com zero', () => {
    expect(calcularTroca(ARROZ_150, BATATA, 'gordura').bloqueio).toBe('Não dá para igualar a gordura com este alimento.');
    expect(calcularTroca(ARROZ_150, SEM_MACROS, 'proteina').bloqueio).toBe('Não dá para igualar a proteína com este alimento.');
    expect(calcularTroca(ARROZ_150, alimento('x', 'Sem kcal', null, 1, 1, 1), 'kcal').bloqueio).toBe('Não dá para igualar as calorias com este alimento.');
    expect(calcularTroca(ARROZ_150, FRANGO, 'carboidrato').bloqueio).toBe('Não dá para igualar o carboidrato com este alimento.');
    const bloqueada = calcularTroca(ARROZ_150, BATATA, 'gordura');
    expect(bloqueada).toMatchObject({ quantidade: null, resto: null, avisos: [] });
    expect(textoDaTroca(bloqueada)).toBeNull();
    // Item sem valor (manual sem kcal): só a quantidade vale; a diferença sem dado é "—", nunca 0.
    const semValor: ItemDieta = { uid: 'm', alimentoId: null, nome: 'Prato fictício', quantidade: 200, unidade: 'g', kcal: null, proteina: null, carboidrato: null, gordura: null, manual: true };
    expect(calcularTroca(semValor, BATATA, 'kcal').bloqueio).toBe('Este item não tem calorias informadas.');
    expect(calcularTroca(semValor, BATATA, 'proteina').bloqueio).toBe('Este item não tem proteína informada.');
    expect(textoDaTroca(calcularTroca(semValor, BATATA, 'quantidade'))).toBe('200 g · 104 kcal · P — · C — · G —');
    expect(calcularTroca({ ...ARROZ_150, gordura: 0 }, AZEITE, 'gordura').bloqueio).toBe('Este item não tem gordura para igualar.');
  });

  it('item manual com o valor informado: troca normalmente pelo valor dele', () => {
    const manual: ItemDieta = { uid: 'm', alimentoId: null, nome: 'Arroz da casa', quantidade: 100, unidade: 'g', kcal: 130, proteina: 2.5, carboidrato: 28, gordura: 0.5, manual: true };
    expect(calcularTroca(manual, BATATA, 'kcal')).toMatchObject({ quantidade: 250, bloqueio: null, valores: { kcal: 130 } });
  });

  it('avisos âmbar: mais de 3× a quantidade atual e mais de 1 kg; não bloqueiam', () => {
    // 159 kcal de frango (100 g) em alface a 15 kcal: 1.060 g.
    const t = calcularTroca(doAlimento(FRANGO, 100), ALFACE, 'kcal');
    expect(t).toMatchObject({ quantidade: 1060, bloqueio: null });
    // Grelhado → crua também avisa.
    expect(t.avisos).toEqual([AVISO_TRES_VEZES, 'Passa de 1 kg: confira a quantidade.', AVISO_COZIDO_POR_CRU]);
    expect(calcularTroca(doAlimento({ ...FRANGO, baseUnidade: 'ml' }, 100), { ...ALFACE, baseUnidade: 'ml' }, 'kcal').avisos).toContain('Passa de 1 litro: confira a quantidade.');
    expect(calcularTroca(ARROZ_150, BATATA, 'kcal').avisos).toEqual([]);
    // Unidades diferentes (g → un) não comparam o 3×.
    expect(calcularTroca(doAlimento(ARROZ, 10), PAO, 'kcal').avisos).toEqual([]);
  });

  it('cozido → cru e cru → cozido avisam; o estado do alimento vale mais que o nome', () => {
    expect(calcularTroca(ARROZ_150, MACARRAO_CRU, 'kcal').avisos).toEqual([AVISO_COZIDO_POR_CRU]);
    expect(calcularTroca(doAlimento(MACARRAO_CRU, 50), ARROZ, 'kcal').avisos).toContain(AVISO_CRU_POR_COZIDO);
    expect(calcularTroca(ARROZ_150, MACARRAO, 'kcal').avisos).toEqual([]);
    // O atual marcado como cru na biblioteca, mesmo com "cozido" no nome do item.
    expect(calcularTroca(ARROZ_150, MACARRAO, 'kcal', { ...ARROZ, estadoPreparo: 'CRU' }).avisos).toContain(AVISO_CRU_POR_COZIDO);
    // Estado desconhecido de um dos lados: sem aviso.
    expect(calcularTroca(ARROZ_150, AZEITE, 'kcal').avisos).toEqual([]);
  });
});

describe('estadoDoPreparo', () => {
  it.each<[string, 'CRU' | 'COZIDO' | null]>([
    ['Arroz, tipo 1, cru', 'CRU'], ['Alface, crespa, crua', 'CRU'], ['Arroz, tipo 1, cozido', 'COZIDO'], ['Batata, inglesa, frita', 'COZIDO'],
    ['Frango, peito, sem pele, grelhado', 'COZIDO'], ['Carne, bovina, acém, moído, refogado', 'COZIDO'], ['Peixe, assado', 'COZIDO'],
    ['Banana, prata', null], ['Crustáceo fictício', null], ['Feijão, cru e cozido', null],
  ])('%s → %s', (nome, estado) => expect(estadoDoPreparo({ nome })).toBe(estado));

  it('o estadoPreparo do alimento vence o nome', () => expect(estadoDoPreparo({ nome: 'Arroz, cozido', estadoPreparo: 'CRU' })).toBe('CRU'));
});

describe('textos', () => {
  it('diferença com sinal tipográfico, 0 sem sinal (também o −0), "—" sem dado', () => {
    expect([diferencaNaTela(1.2), diferencaNaTela(-3.4), diferencaNaTela(-0.3), diferencaNaTela(0), diferencaNaTela(null)]).toEqual(['+1 g', '−3 g', '0 g', '0 g', '—']);
  });
  it('mostra a diferença com a precisão gravada e diz "exato" quando é zero', () => {
    expect(textoDoResto({ resto: { nutriente: 'kcal', valor: 12.4 } })).toBe('diferença de +12 kcal');
    expect(textoDoResto({ resto: { nutriente: 'kcal', valor: -7.6 } })).toBe('diferença de −8 kcal');
    expect(textoDoResto({ resto: { nutriente: 'proteina', valor: -0.44 } })).toBe('diferença de −0,44 g');
    expect(textoDoResto({ resto: { nutriente: 'gordura', valor: 0.02 } })).toBe('diferença de +0,02 g');
    expect(textoDoResto({ resto: { nutriente: 'gordura', valor: 0 } })).toBe('exato');
    expect(textoDoResto({ resto: null })).toBeNull();
  });
  it('calorias: abaixo de 5 kcal (em módulo) são "≈ mesmas calorias", nunca com casa decimal', () => {
    expect(textoDoResto({ resto: { nutriente: 'kcal', valor: 0.291 } })).toBe('≈ mesmas calorias');
    expect([textoDaDiferencaDeKcal(0), textoDaDiferencaDeKcal(-4.9), textoDaDiferencaDeKcal(4.9)]).toEqual(['≈ mesmas calorias', '≈ mesmas calorias', '≈ mesmas calorias']);
    expect([textoDaDiferencaDeKcal(5), textoDaDiferencaDeKcal(-5), textoDaDiferencaDeKcal(12.4), textoDaDiferencaDeKcal(null)]).toEqual(['+5 kcal', '−5 kcal', '+12 kcal', null]);
  });
  it.each<[number, string]>([[-11, 'sucesso'], [-10, 'neutro'], [0, 'neutro'], [10, 'neutro'], [11, 'perigo'], [10.4, 'neutro'], [10.6, 'perigo'], [-10.6, 'sucesso']])(
    'diferença de %s g de macro: tom %s', (g, tom) => { expect(tomDaDiferenca(g)).toBe(tom); });
  it('sem dado a diferença é neutra', () => { expect([tomDaDiferenca(null), tomDaDiferenca(undefined)]).toEqual(['neutro', 'neutro']); });
});

describe('manterAoAbrir e a troca nas refeições', () => {
  it('abre no lembrado (Calorias por padrão), ou na quantidade se o item não tem o nutriente', () => {
    expect(manterAoAbrir(ARROZ_150, undefined)).toBe('kcal');
    expect(manterAoAbrir(ARROZ_150, 'proteina')).toBe('proteina');
    expect(manterAoAbrir({ ...ARROZ_150, kcal: null }, undefined)).toBe('quantidade');
    expect(manterAoAbrir({ ...ARROZ_150, gordura: 0 }, 'gordura')).toBe('quantidade');
  });

  it('troca só o item do uid, também na opção B, sem mexer nos outros', () => {
    const outro = doAlimento(FRANGO, 100, { uid: 'outro' });
    const refeicoes: Refeicao[] = [{
      uid: 'r', nome: 'Almoço', horario: null, observacao: null,
      opcoes: [{ uid: 'a', rotulo: 'A', itens: [outro] }, { uid: 'b', rotulo: 'B', itens: [{ ...ARROZ_150, uid: 'b1' }] }],
    }];
    const depois = trocarAlimentoNasRefeicoesMantendo(refeicoes, 'b1', BATATA, 'kcal');
    expect(depois[0].opcoes[0].itens[0]).toBe(outro);
    expect(depois[0].opcoes[1].itens[0]).toMatchObject({ uid: 'b1', alimentoId: 'batata', quantidade: 370, kcal: 192.4 });
  });

  it('bloqueada, a troca preserva o item (a folha nem deixa escolher)', () => {
    expect(trocarAlimentoMantendo(ARROZ_150, BATATA, 'gordura')).toBe(ARROZ_150);
  });
});
