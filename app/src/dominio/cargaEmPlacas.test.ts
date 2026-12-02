import {
  CARGA_MAXIMA_KG,
  cargaDasPlacas,
  erroDasPlacas,
  erroDoPesoDaPlaca,
  maximoDePlacas,
  numeroDoRegistro,
  pesoDaPlacaNaoInformado,
  pesoEfetivoDaPlaca,
  placasDaSugestao,
  podeRegistrarEmPlacas,
  podeTrocarPorQualquerExercicio,
  textoDaTrocaSoHoje,
  textoDasPlacas,
  textoDoPesoDaPlaca,
  textoDoRegistro,
} from './cargaEmPlacas';

describe('peso da placa', () => {
  it('sem peso informado conta 5 kg', () => {
    expect(pesoEfetivoDaPlaca(null)).toBe(5);
    expect(pesoEfetivoDaPlaca(undefined)).toBe(5);
    expect(pesoEfetivoDaPlaca(7.5)).toBe(7.5);
    expect(pesoDaPlacaNaoInformado(null)).toBe(true);
    expect(pesoDaPlacaNaoInformado(5)).toBe(false);
  });

  it('aceita de 0,5 a 50 kg com até 2 casas', () => {
    expect(erroDoPesoDaPlaca(0.5)).toBeNull();
    expect(erroDoPesoDaPlaca(50)).toBeNull();
    expect(erroDoPesoDaPlaca(2.25)).toBeNull();
    expect(erroDoPesoDaPlaca(0.4)).not.toBeNull();
    expect(erroDoPesoDaPlaca(50.5)).not.toBeNull();
    expect(erroDoPesoDaPlaca(2.255)).not.toBeNull();
    expect(erroDoPesoDaPlaca(null)).not.toBeNull();
    expect(erroDoPesoDaPlaca(Number.NaN)).not.toBeNull();
  });
});

describe('número de placas', () => {
  it('é inteiro de 1 a 50', () => {
    expect(erroDasPlacas(1, 5)).toBeNull();
    expect(erroDasPlacas(50, 5)).toBeNull();
    expect(erroDasPlacas(0, 5)).not.toBeNull();
    expect(erroDasPlacas(51, 5)).not.toBeNull();
    expect(erroDasPlacas(2.5, 5)).not.toBeNull();
    expect(erroDasPlacas(null, 5)).not.toBeNull();
  });

  it('não deixa a carga passar de 2000 kg (50 × 50 daria 2500)', () => {
    expect(maximoDePlacas(50)).toBe(40);
    expect(maximoDePlacas(5)).toBe(50);
    expect(erroDasPlacas(40, 50)).toBeNull();
    expect(erroDasPlacas(41, 50)).toBe('A carga passa do limite de 2000 kg.');
    expect(cargaDasPlacas(40, 50)).toBe(CARGA_MAXIMA_KG);
    expect(cargaDasPlacas(41, 50)).toBeNull();
  });
});

describe('carga em kg', () => {
  it('é placas × peso, com 2 casas', () => {
    expect(cargaDasPlacas(6, 5)).toBe(30);
    expect(cargaDasPlacas(6, null)).toBe(30);
    expect(cargaDasPlacas(3, 7.25)).toBe(21.75);
    expect(cargaDasPlacas(7, 0.1)).toBeNull(); // peso fora da faixa
    expect(cargaDasPlacas(0, 5)).toBeNull();
  });

  it('a sugestão em kg vira placas (arredondada, de 1 ao máximo)', () => {
    expect(placasDaSugestao(30, 5)).toBe(6);
    expect(placasDaSugestao(32, 5)).toBe(6);
    expect(placasDaSugestao(33, 5)).toBe(7);
    expect(placasDaSugestao(1, 5)).toBe(1);
    expect(placasDaSugestao(5000, 5)).toBe(50);
    expect(placasDaSugestao(null, 5)).toBeNull();
    expect(placasDaSugestao(0, 5)).toBeNull();
  });
});

describe('textos', () => {
  it('singular e plural', () => {
    expect(textoDasPlacas(1)).toBe('1 placa');
    expect(textoDasPlacas(6)).toBe('6 placas');
  });

  it('aluno vê "6 placas" e treinador vê a estimativa em kg', () => {
    const r = { carga: 30, placas: 6, pesoDaPlacaKg: 5 };
    expect(textoDoRegistro(r, 'kg', 'aluno')).toBe('6 placas');
    expect(textoDoRegistro(r, 'kg', 'treinador')).toBe('6 placas (≈ 30 kg, estimado)');
    expect(numeroDoRegistro(r)).toBe('6');
  });

  it('em libra o treinador vê a estimativa convertida na tela', () => {
    expect(textoDoRegistro({ carga: 30, placas: 6, pesoDaPlacaKg: 5 }, 'lb', 'treinador')).toBe('6 placas (≈ 66,1 lb, estimado)');
  });

  it('registro em kg segue como sempre', () => {
    expect(textoDoRegistro({ carga: 62.5 }, 'kg', 'aluno')).toBe('62,5 kg');
    expect(textoDoRegistro({ carga: 62.5, placas: null, pesoDaPlacaKg: null }, 'kg', 'treinador')).toBe('62,5 kg');
    expect(numeroDoRegistro({ carga: 62.5 })).toBe('62,5');
  });

  it('o histórico mostra o peso usado no registro', () => {
    expect(textoDoPesoDaPlaca(5, 'kg')).toBe('placa de 5 kg');
    expect(textoDoPesoDaPlaca(7.5, 'kg')).toBe('placa de 7,5 kg');
  });

  it('a frase da troca de hoje', () => {
    expect(textoDaTrocaSoHoje('Leg press', 'Hack')).toBe('Trocou Leg press por Hack (só hoje)');
  });
});

describe('quando vale', () => {
  it('placas só em exercício do catálogo, sem etapas e com campo de peso', () => {
    expect(podeRegistrarEmPlacas({ exercicioId: 'x', comEtapas: false, semCarga: false })).toBe(true);
    expect(podeRegistrarEmPlacas({ exercicioId: null, comEtapas: false, semCarga: false })).toBe(false);
    expect(podeRegistrarEmPlacas({ exercicioId: 'x', comEtapas: true, semCarga: false })).toBe(false);
    expect(podeRegistrarEmPlacas({ exercicioId: 'x', comEtapas: false, semCarga: true })).toBe(false);
  });

  it('trocar por qualquer exercício depende da opção da consultoria', () => {
    expect(podeTrocarPorQualquerExercicio({ opcaoDaConsultoria: true, exercicioId: 'x' })).toBe(true);
    expect(podeTrocarPorQualquerExercicio({ opcaoDaConsultoria: false, exercicioId: 'x' })).toBe(false);
    expect(podeTrocarPorQualquerExercicio({ opcaoDaConsultoria: true, exercicioId: null })).toBe(false);
  });
});
