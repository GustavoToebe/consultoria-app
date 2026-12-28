import { ajustarCargaVezes, ATRASO_DO_REPEAT_MS, checkHabilitado, comPlacas, gravacaoDaPreenchida, INTERVALO_DO_REPEAT_MS, marcarSerie, repeticoesAoSegurar, valoresDaSerie, type EntradaDaMarcacao } from './marcarSerie';

const base: EntradaDaMarcacao = { feita: false, carga: null, repeticoes: null, sugestaoKg: null, sugestaoReps: null, semCampoDePeso: false };
const com = (extra: Partial<EntradaDaMarcacao>): EntradaDaMarcacao => ({ ...base, ...extra });

describe('✓ da série', () => {
  it('sem digitar usa a sugestão de carga e de repetições da progressão', () => {
    const e = com({ sugestaoKg: 90, sugestaoReps: 7 });
    expect(valoresDaSerie(e)).toEqual({ carga: 90, repeticoes: 7, cargaEhSugestao: true, repeticoesEhSugestao: true });
    expect(checkHabilitado(e)).toBe(true);
    expect(marcarSerie(e)).toEqual({ carga: 90, repeticoes: 7, concluida: true });
  });
  it('o digitado vale mais que a sugestão, campo a campo', () => {
    expect(marcarSerie(com({ sugestaoKg: 90, sugestaoReps: 7, carga: 92.5, repeticoes: 6 }))).toEqual({ carga: 92.5, repeticoes: 6, concluida: true });
    expect(marcarSerie(com({ sugestaoKg: 90, repeticoes: 6 }))).toEqual({ carga: 90, repeticoes: 6, concluida: true });
    expect(valoresDaSerie(com({ sugestaoKg: 90, carga: 80 })).cargaEhSugestao).toBe(false);
  });
  it('só habilita com kg e repetições; repetição nunca vem da meta, só do digitado ou da progressão', () => {
    expect(checkHabilitado(com({}))).toBe(false);
    expect(checkHabilitado(com({ sugestaoKg: 90 }))).toBe(false);
    expect(checkHabilitado(com({ repeticoes: 7 }))).toBe(false);
    expect(checkHabilitado(com({ carga: 80, repeticoes: 7 }))).toBe(true);
    expect(marcarSerie(com({ sugestaoKg: 90 }))).toBeNull();
  });
  it('carga digitada zero conta como carga', () => {
    expect(marcarSerie(com({ carga: 0, repeticoes: 10 }))).toEqual({ carga: 0, repeticoes: 10, concluida: true });
  });
  it('sem campo de peso só precisa das repetições e nunca grava carga', () => {
    expect(checkHabilitado(com({ semCampoDePeso: true }))).toBe(false);
    expect(marcarSerie(com({ semCampoDePeso: true, repeticoes: 12, sugestaoKg: 50, carga: 30 }))).toEqual({ carga: null, repeticoes: 12, concluida: true });
    expect(valoresDaSerie(com({ semCampoDePeso: true, sugestaoKg: 50 })).cargaEhSugestao).toBe(false);
  });
  it('texto inválido trava o ✓', () => {
    expect(checkHabilitado(com({ carga: 80, repeticoes: 7, invalido: true }))).toBe(false);
    expect(marcarSerie(com({ carga: 80, repeticoes: 7, invalido: true }))).toBeNull();
  });
  it('feeder e aquecimento (dispensaCarga) marcam sem carga nem sugestão e gravam carga nula; as repetições seguem exigidas', () => {
    expect(checkHabilitado(com({ dispensaCarga: true }))).toBe(false);
    expect(checkHabilitado(com({ dispensaCarga: true, repeticoes: 10 }))).toBe(true);
    expect(marcarSerie(com({ dispensaCarga: true, repeticoes: 10 }))).toEqual({ carga: null, repeticoes: 10, concluida: true });
    // Sem digitar a carga, a repetição da progressão basta; com sugestão de carga ou digitada, ela continua valendo.
    expect(marcarSerie(com({ dispensaCarga: true, sugestaoReps: 8 }))).toEqual({ carga: null, repeticoes: 8, concluida: true });
    expect(marcarSerie(com({ dispensaCarga: true, repeticoes: 10, sugestaoKg: 40 }))).toEqual({ carga: 40, repeticoes: 10, concluida: true });
    expect(marcarSerie(com({ dispensaCarga: true, repeticoes: 10, carga: 30 }))).toEqual({ carga: 30, repeticoes: 10, concluida: true });
    expect(checkHabilitado(com({ dispensaCarga: true, repeticoes: 10, invalido: true }))).toBe(false);
  });
  it('a série de trabalho sem carga continua travada (sem dispensaCarga ou com ele falso)', () => {
    expect(checkHabilitado(com({ repeticoes: 10 }))).toBe(false);
    expect(checkHabilitado(com({ repeticoes: 10, dispensaCarga: false }))).toBe(false);
    expect(marcarSerie(com({ repeticoes: 10, dispensaCarga: false }))).toBeNull();
  });
  it('desmarcar sempre vale e mantém o gravado', () => {
    expect(checkHabilitado(com({ feita: true, invalido: true }))).toBe(true);
    expect(marcarSerie(com({ feita: true, carga: 90, repeticoes: 7, sugestaoKg: 95 }))).toEqual({ carga: 90, repeticoes: 7, concluida: false });
    expect(marcarSerie(com({ feita: true, carga: 90, repeticoes: 7, semCampoDePeso: true }))).toEqual({ carga: null, repeticoes: 7, concluida: false });
  });
});

describe('segurar − ou +', () => {
  it('não repete antes do atraso e depois dá um passo por intervalo', () => {
    expect(repeticoesAoSegurar(0)).toBe(0);
    expect(repeticoesAoSegurar(ATRASO_DO_REPEAT_MS - 1)).toBe(0);
    expect(repeticoesAoSegurar(ATRASO_DO_REPEAT_MS)).toBe(1);
    expect(repeticoesAoSegurar(ATRASO_DO_REPEAT_MS + INTERVALO_DO_REPEAT_MS * 3)).toBe(4);
  });
  it('anda de 0,5 kg em 0,5 kg a partir do vazio (sugestão ou zero) e nunca fica abaixo de zero', () => {
    expect(ajustarCargaVezes(null, 90, 0.5, 1, 1)).toBe(90.5);
    expect(ajustarCargaVezes(null, null, 0.5, 1, 3)).toBe(1.5);
    expect(ajustarCargaVezes(90, null, 0.5, -1, 4)).toBe(88);
    expect(ajustarCargaVezes(1, null, 0.5, -1, 10)).toBe(0);
  });
  it('em libra anda o passo da tela e devolve kg', () => {
    // 100 lb + 2 passos de 5 lb (o passo da tela de 2,5 kg) = 110 lb = 49,9 kg
    expect(ajustarCargaVezes(45.36, null, 2.5, 1, 2, 'lb')).toBeCloseTo(49.9, 1);
  });
});

describe('comPlacas: o que a série grava em placas', () => {
  it('a "carga" da marcação são as placas: grava kg (placas × peso), as placas e o peso da placa', () => {
    expect(comPlacas({ carga: 6, repeticoes: 8, concluida: true }, 7.5)).toEqual({ carga: 45, placas: 6, pesoDaPlacaKg: 7.5, repeticoes: 8, concluida: true });
  });
  it('sem peso informado conta 5 kg', () => {
    expect(comPlacas({ carga: 6, repeticoes: 8, concluida: true }, null)).toMatchObject({ carga: 30, placas: 6, pesoDaPlacaKg: 5 });
  });
  it('sem placas, fora da faixa ou acima de 2000 kg: carga e placas nulas (o servidor recusaria)', () => {
    expect(comPlacas({ carga: null, repeticoes: 8, concluida: true }, 5)).toMatchObject({ carga: null, placas: null, pesoDaPlacaKg: null });
    expect(comPlacas({ carga: 51, repeticoes: 8, concluida: true }, 5)).toMatchObject({ carga: null, placas: null, pesoDaPlacaKg: null });
    expect(comPlacas({ carga: 45, repeticoes: 8, concluida: true }, 50)).toMatchObject({ carga: null, placas: null });
  });
  it('desmarcar (o que `marcarSerie` devolve com a série feita) mantém as placas e a carga', () => {
    const desmarcar = marcarSerie({ feita: true, carga: 6, repeticoes: 8, sugestaoKg: null, sugestaoReps: null, semCampoDePeso: false });
    expect(comPlacas(desmarcar!, 5)).toEqual({ carga: 30, placas: 6, pesoDaPlacaKg: 5, repeticoes: 8, concluida: false });
  });
});

describe('comPlacas com carga extra', () => {
  const anilhas = [{ kg: 1.25, quantidade: 2 }];
  const extra = (base: number) => ({ base: { valor: base, unidade: 'kg' as const }, adicional: { valor: 2.5, unidade: 'kg' as const }, anilhas });
  it('a base são as placas de agora e a carga é a soma; o adicional e as anilhas ficam', () => {
    expect(comPlacas({ carga: 6, cargaExtra: extra(999) }, 5)).toEqual({ carga: 32.5, placas: 6, pesoDaPlacaKg: 5, cargaExtra: extra(30) });
  });
  it('sem placas não há base: a composição sai junto', () => {
    expect(comPlacas({ carga: null, cargaExtra: extra(30) }, 5)).toEqual({ carga: null, placas: null, pesoDaPlacaKg: null, cargaExtra: null });
  });
  it('o "Salvar treino" leva a composição, em placas e em kg', () => {
    expect(gravacaoDaPreenchida(32.5, 6, true, 5, extra(30))).toEqual({ carga: 32.5, placas: 6, pesoDaPlacaKg: 5, cargaExtra: extra(30) });
    expect(gravacaoDaPreenchida(32.5, null, false, null, extra(30))).toEqual({ carga: 32.5, placas: null, pesoDaPlacaKg: null, cargaExtra: extra(30) });
  });
});

describe('gravacaoDaPreenchida ("Salvar treino" marca as preenchidas)', () => {
  it('em placas, as placas digitadas (rascunho ou registro desmarcado) com o peso de agora', () => {
    expect(gravacaoDaPreenchida(30, 6, true, 7.5)).toMatchObject({ carga: 45, placas: 6, pesoDaPlacaKg: 7.5 });
  });
  it('em kg, ou sem placas digitadas: a carga em kg e placas nulas', () => {
    expect(gravacaoDaPreenchida(30, 6, false, 5)).toMatchObject({ carga: 30, placas: null, pesoDaPlacaKg: null });
    expect(gravacaoDaPreenchida(40, null, true, 5)).toMatchObject({ carga: 40, placas: null, pesoDaPlacaKg: null });
  });
  it('placas fora da faixa caem para a carga em kg (nunca placas que não fecham com a carga)', () => {
    expect(gravacaoDaPreenchida(30, 51, true, 5)).toMatchObject({ carga: 30, placas: null, pesoDaPlacaKg: null });
  });
});
