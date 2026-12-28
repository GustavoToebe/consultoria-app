import { erroDaCargaExtra, lerCargaExtra, montagensDaCargaExtra, mudancaDaMontagem, somaDaCargaExtra, textoDaCargaExtra, type CargaExtra } from './unidadeDeCarga';

const c = (bv: number, bu: 'kg' | 'lb', av: number, au: 'kg' | 'lb'): CargaExtra => ({ base: { valor: bv, unidade: bu }, adicional: { valor: av, unidade: au } });

/** Mesma tabela do `RegrasDeCargaExtraTest` (Java): o servidor tem de concordar com o app, senão recusa o registro. */
const CASOS: [CargaExtra, number | null][] = [
  [c(230, 'lb', 2.5, 'kg'), 106.83],
  [c(100, 'kg', 1.25, 'kg'), 101.25],
  [c(45, 'lb', 45, 'lb'), 40.82],
  [c(0.5, 'lb', 0.5, 'kg'), 0.73],
  [c(1999, 'kg', 1, 'kg'), 2000],
  [c(1999.5, 'kg', 1, 'kg'), null], // passa de 2000
  [c(0, 'kg', 2.5, 'kg'), null], // base zero
  [c(100, 'kg', 0, 'kg'), null], // adicional zero
  [c(-5, 'kg', 2.5, 'kg'), null],
  [c(100.005, 'kg', 2.5, 'kg'), null], // 3 casas em kg
  [c(230.25, 'lb', 2.5, 'kg'), null], // 2 casas em lb
  [c(Number.NaN, 'kg', 2.5, 'kg'), null],
];

describe('carga extra: a soma em kg', () => {
  it.each(CASOS)('%j → %s', (carga, kg) => {
    expect(somaDaCargaExtra(carga)).toBe(kg);
  });

  it('unidade desconhecida e composição ausente não valem', () => {
    expect(somaDaCargaExtra({ base: { valor: 1, unidade: 'oz' as never }, adicional: { valor: 1, unidade: 'kg' } })).toBeNull();
    expect(somaDaCargaExtra(null)).toBeNull();
    expect(somaDaCargaExtra(undefined)).toBeNull();
  });

  it('trocar a unidade de exibição não muda a soma (a composição guarda o que foi digitado)', () => {
    const composicao = c(230, 'lb', 2.5, 'kg');
    expect(somaDaCargaExtra(composicao)).toBe(somaDaCargaExtra(JSON.parse(JSON.stringify(composicao)))); // sem estado escondido
  });
});

describe('carga extra: texto e erro', () => {
  it('mostra a montagem como foi digitada', () => {
    expect(textoDaCargaExtra(c(230, 'lb', 2.5, 'kg'))).toBe('230 lb + 2,5 kg');
    expect(textoDaCargaExtra(c(100, 'kg', 1.25, 'kg'))).toBe('100 kg + 1,25 kg');
  });

  it('sem composição não há erro; composição ruim diz qual parte e nunca repete o valor', () => {
    expect(erroDaCargaExtra(null)).toBeNull();
    expect(erroDaCargaExtra(c(230, 'lb', 2.5, 'kg'))).toBeNull();
    expect(erroDaCargaExtra(c(0, 'kg', 2.5, 'kg'))).toMatch(/base/);
    expect(erroDaCargaExtra(c(100, 'kg', 100.123, 'kg'))).toMatch(/adicional/);
    expect(erroDaCargaExtra(c(1999.5, 'kg', 1, 'kg'))).toMatch(/2000/);
  });
});

describe('montagens para o histórico', () => {
  it('junta as montagens sem repetir e ignora as séries simples', () => {
    expect(montagensDaCargaExtra([{ cargaExtra: c(100, 'kg', 1.25, 'kg') }, { cargaExtra: null }, { cargaExtra: c(100, 'kg', 1.25, 'kg') }, { cargaExtra: c(230, 'lb', 2.5, 'kg') }]))
      .toBe('100 kg + 1,25 kg, 230 lb + 2,5 kg');
    expect(montagensDaCargaExtra([{ cargaExtra: null }, {}])).toBeNull();
    expect(montagensDaCargaExtra([{ etapas: [{ cargaExtra: c(100, 'kg', 1.25, 'kg') }, { cargaExtra: null }] }])).toBe('100 kg + 1,25 kg');
  });
});

describe('o que o bloco grava a cada tecla', () => {
  it('montagem válida grava a soma; só a base grava a base em kg; o resto não grava', () => {
    expect(mudancaDaMontagem({ valor: 230, unidade: 'lb' }, { valor: 2.5, unidade: 'kg' })).toEqual({ carga: 106.83, cargaExtra: c(230, 'lb', 2.5, 'kg') });
    expect(mudancaDaMontagem({ valor: 100, unidade: 'kg' }, { valor: null, unidade: 'kg' })).toEqual({ carga: 100, cargaExtra: null });
    expect(mudancaDaMontagem({ valor: 100, unidade: 'lb' }, { valor: null, unidade: 'kg' })?.carga).toBe(45.35); // a conversão de sempre (`telaParaKg`)
    expect(mudancaDaMontagem({ valor: null, unidade: 'kg' }, { valor: 2, unidade: 'kg' })).toBeNull();
    expect(mudancaDaMontagem({ valor: 100, unidade: 'kg' }, { valor: 0, unidade: 'kg' })).toBeNull();
  });
});

describe('carga extra: anilhas que formam o adicional', () => {
  const duas = [{ kg: 1.25, quantidade: 2 }];
  const com = (adicional: number, anilhas = duas, unidade: 'kg' | 'lb' = 'kg'): CargaExtra => ({ ...c(100, 'kg', adicional, unidade), anilhas });

  it('o adicional é a soma delas, em kg; o que não confere não vale', () => {
    expect(somaDaCargaExtra(com(2.5))).toBe(102.5);
    expect(somaDaCargaExtra(com(5))).toBeNull();
    expect(somaDaCargaExtra(com(2.5, duas, 'lb'))).toBeNull();
    expect(somaDaCargaExtra(com(2.5, []))).toBeNull();
  });

  it('a composição digitada leva as anilhas e a leitura do aparelho as preserva', () => {
    const m = mudancaDaMontagem({ valor: 100, unidade: 'kg' }, { valor: null, unidade: 'kg' }, duas)!;
    expect(m).toEqual({ carga: 102.5, cargaExtra: com(2.5) });
    expect(lerCargaExtra(JSON.stringify(m.cargaExtra))).toEqual(com(2.5));
    expect(mudancaDaMontagem({ valor: null, unidade: 'kg' }, { valor: null, unidade: 'kg' }, duas)).toBeNull();
  });
});
