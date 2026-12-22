import {
  CARGA_MAXIMA_KG,
  cargaDasPlacas,
  erroDasPlacas,
  erroDoPesoDaPlaca,
  escolhaDePlacasValeNaFicha,
  maximoDePlacas,
  numeroDoRegistro,
  pesoDaPlacaNaoInformado,
  pesoEfetivoDaPlaca,
  placasDaSugestao,
  exercicioEhDeMaquina,
  podeRegistrarEmPlacas,
  podeTerCargaExtra,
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
    // "% acima da série anterior": para cima (8 placas de 10 kg + 5% = 84 kg → 9), sem pular a conta exata.
    expect(placasDaSugestao(84, 10, 'cima')).toBe(9);
    expect(placasDaSugestao(30.000000001, 5, 'cima')).toBe(6);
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
  it('carga extra (21/12): só em máquina, com campo de peso, fora das placas e nunca em Cluster ou Rest-pause', () => {
    const base = { modalidade: 'MAQUINA', comEtapas: false, semCampoDePeso: false, emPlacas: false, montagemGravada: false };
    expect(podeTerCargaExtra(base)).toBe(true);
    for (const modalidade of ['LIVRE', 'PESO_CORPORAL', 'ELASTICO', 'CARDIO', 'OUTRO', null, undefined]) {
      expect(podeTerCargaExtra({ ...base, modalidade })).toBe(false);
    }
    expect(podeTerCargaExtra({ ...base, comEtapas: true })).toBe(false);
    expect(podeTerCargaExtra({ ...base, semCampoDePeso: true })).toBe(false);
    expect(podeTerCargaExtra({ ...base, emPlacas: true })).toBe(false);
  });

  it('montagem já gravada continua à mostra fora da máquina (corrigir ou remover), mas nunca em etapas', () => {
    const gravada = { modalidade: 'LIVRE', comEtapas: false, semCampoDePeso: false, emPlacas: false, montagemGravada: true };
    expect(podeTerCargaExtra(gravada)).toBe(true);
    expect(podeTerCargaExtra({ ...gravada, comEtapas: true })).toBe(false);
    expect(podeTerCargaExtra({ ...gravada, emPlacas: true })).toBe(false);
  });

  it('placas só em exercício de máquina do catálogo, sem etapas e com campo de peso', () => {
    const base = { exercicioId: 'x', modalidade: 'MAQUINA', comEtapas: false, semCarga: false };
    expect(podeRegistrarEmPlacas(base)).toBe(true);
    expect(podeRegistrarEmPlacas({ ...base, exercicioId: null })).toBe(false);
    expect(podeRegistrarEmPlacas({ ...base, comEtapas: true })).toBe(false);
    expect(podeRegistrarEmPlacas({ ...base, semCarga: true })).toBe(false);
  });

  it('fora da máquina é só kg (D20): peso livre, peso corporal, elástico, cardio, outro e sem modalidade', () => {
    for (const modalidade of ['LIVRE', 'PESO_CORPORAL', 'ELASTICO', 'CARDIO', 'OUTRO', null, undefined, '']) {
      expect(exercicioEhDeMaquina(modalidade)).toBe(false);
      expect(podeRegistrarEmPlacas({ exercicioId: 'x', modalidade, comEtapas: false, semCarga: false })).toBe(false);
    }
    expect(exercicioEhDeMaquina('MAQUINA')).toBe(true);
  });

  it('na ficha do treinador a escolha lembrada só vale em máquina; modalidade desconhecida fica como antes', () => {
    expect(escolhaDePlacasValeNaFicha('MAQUINA')).toBe(true);
    for (const modalidade of ['LIVRE', 'PESO_CORPORAL', 'ELASTICO', 'CARDIO', 'OUTRO', null]) {
      expect(escolhaDePlacasValeNaFicha(modalidade)).toBe(false);
    }
    // `undefined` = não se sabe (sem BIBLIOTECA_LER, arquivado, biblioteca chegando ou com erro): não esconde nada.
    expect(escolhaDePlacasValeNaFicha(undefined)).toBe(true);
  });

  it('trocar por qualquer exercício depende da opção da consultoria', () => {
    expect(podeTrocarPorQualquerExercicio({ opcaoDaConsultoria: true, exercicioId: 'x' })).toBe(true);
    expect(podeTrocarPorQualquerExercicio({ opcaoDaConsultoria: false, exercicioId: 'x' })).toBe(false);
    expect(podeTrocarPorQualquerExercicio({ opcaoDaConsultoria: true, exercicioId: null })).toBe(false);
  });
});
