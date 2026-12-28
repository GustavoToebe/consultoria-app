import { prazoParaTela, percentualParaTela, retencaoDaPlataformaCentavos, simularForma, simularTodas, taxaDoAsaasCentavos, taxaParaTela, type TaxaDoAsaas } from './simulacaoDeTaxasAsaas';

// Números fictícios de teste: o app não conhece taxa nenhuma, ela vem da Central.
const t = (codigo: string, valorFixoCentavos: number, percentualMilesimos: number, prazoDias: number | null = null): TaxaDoAsaas => ({
  codigo, descricao: null, valorFixoCentavos, percentualMilesimos, unidade: null, franquiaMensal: null, prazoDias,
});
const TAXAS = [t('PIX', 199, 0, 0), t('BOLETO', 349, 0), t('CREDITO_1X', 49, 2990, 30)];
const ISENTO = { modo: 'ISENTO', percentualBps: 0 };

describe('taxa do Asaas', () => {
  it('soma o fixo e o percentual, arredondando uma vez (meio para cima)', () => {
    expect(taxaDoAsaasCentavos(10000, TAXAS[0])).toBe(199);
    expect(taxaDoAsaasCentavos(10000, TAXAS[2])).toBe(49 + 299);
    expect(taxaDoAsaasCentavos(10050, t('X', 0, 2995))).toBe(301); // 10050 x 2,995% = 301,0 (exato)
    expect(taxaDoAsaasCentavos(5000, t('X', 0, 2995))).toBe(150); // 149,75 -> 150
    expect(taxaDoAsaasCentavos(5001, t('X', 0, 100))).toBe(5); // 5,001 -> 5
    expect(taxaDoAsaasCentavos(500, t('X', 0, 1000))).toBe(5);
    expect(taxaDoAsaasCentavos(50, t('X', 0, 1000))).toBe(1); // 0,5 sobe
  });
});

describe('retenção da plataforma (mesmos casos do CalculadorDeSplitAsaasTest)', () => {
  it('TAXA_PLATAFORMA retém o percentual do valor cheio', () => {
    expect(retencaoDaPlataformaCentavos(20000, { modo: 'TAXA_PLATAFORMA', percentualBps: 500 })).toBe(1000);
    expect(retencaoDaPlataformaCentavos(10000, { modo: 'taxa_plataforma', percentualBps: 400 })).toBe(400);
    expect(retencaoDaPlataformaCentavos(20000, { modo: 'TAXA_PERCENTUAL', percentualBps: 500 })).toBe(1000);
  });
  it('não passa de valor - 1 centavo e some sem percentual', () => {
    expect(retencaoDaPlataformaCentavos(500, { modo: 'TAXA_PLATAFORMA', percentualBps: 10000 })).toBe(499);
    expect(retencaoDaPlataformaCentavos(1, { modo: 'TAXA_PLATAFORMA', percentualBps: 10000 })).toBe(0);
    expect(retencaoDaPlataformaCentavos(20000, { modo: 'TAXA_PLATAFORMA', percentualBps: 0 })).toBe(0);
  });
  it('ISENTO, ABATER_MENSALIDADE, modo desconhecido e sem direitos não retêm', () => {
    expect(retencaoDaPlataformaCentavos(20000, { modo: 'ISENTO', percentualBps: 500 })).toBe(0);
    expect(retencaoDaPlataformaCentavos(20000, { modo: 'ABATER_MENSALIDADE', percentualBps: 1000 })).toBe(0);
    expect(retencaoDaPlataformaCentavos(20000, { modo: 'OUTRO', percentualBps: 1000 })).toBe(0);
    expect(retencaoDaPlataformaCentavos(20000, null)).toBe(0);
  });
});

describe('simularForma', () => {
  it('R$ 100,00 por Pix: líquido pela taxa da Central, prazo "na hora"', () => {
    const s = simularForma(10000, 'PIX', TAXAS, ISENTO)!;
    expect(s).toMatchObject({ taxaDoAsaasCentavos: 199, retencaoCentavos: 0, voceRecebeCentavos: 9801, prazoDias: 0, abatimentoNaMensalidade: false });
  });

  it('TAXA_PLATAFORMA soma a retenção como linha própria', () => {
    const s = simularForma(10000, 'CREDITO_1X', TAXAS, { modo: 'TAXA_PLATAFORMA', percentualBps: 500 })!;
    expect(s).toMatchObject({ taxaDoAsaasCentavos: 348, retencaoCentavos: 500, voceRecebeCentavos: 10000 - 348 - 500, prazoDias: 30 });
  });

  it('ABATER_MENSALIDADE só marca a nota: nada é abatido na conta', () => {
    const s = simularForma(10000, 'PIX', TAXAS, { modo: 'ABATER_MENSALIDADE', percentualBps: 1000 })!;
    expect(s).toMatchObject({ retencaoCentavos: 0, voceRecebeCentavos: 9801, abatimentoNaMensalidade: true });
  });

  it('forma sem linha na Central e prazo vazio ficam nulos, nunca zero', () => {
    const sem = simularForma(10000, 'DEBITO', TAXAS, ISENTO)!;
    expect(sem).toMatchObject({ taxaDoAsaasCentavos: null, voceRecebeCentavos: null, prazoDias: null });
    expect(simularForma(10000, 'BOLETO', TAXAS, ISENTO)!.prazoDias).toBeNull();
    expect(simularForma(10000, 'PIX', [], ISENTO)!.voceRecebeCentavos).toBeNull(); // Central fora: tudo "—"
  });

  it('valor que não é inteiro positivo não simula; taxa maior que o valor não dá negativo', () => {
    for (const v of [0, -100, 10.5, Number.NaN]) expect(simularForma(v, 'PIX', TAXAS, ISENTO)).toBeNull();
    expect(simularForma(100, 'PIX', TAXAS, ISENTO)!.voceRecebeCentavos).toBe(0);
  });

  it('simularTodas devolve uma linha por forma, na ordem da folha', () => {
    expect(simularTodas(10000, TAXAS, ISENTO).map((s) => s.forma)).toEqual(['PIX', 'BOLETO', 'DEBITO', 'CREDITO_1X', 'CREDITO_2_A_6', 'CREDITO_7_A_12']);
    expect(simularTodas(0, TAXAS, ISENTO)).toEqual([]);
  });
});

describe('textos', () => {
  it('percentual, taxa e prazo em palavras; vazio é "—"', () => {
    expect(percentualParaTela(2990)).toBe('2,99%');
    expect(percentualParaTela(2995)).toBe('2,995%');
    expect(percentualParaTela(3000)).toBe('3%');
    expect(taxaParaTela(TAXAS[2])).toBe('R$\u00a00,49 + 2,99%');
    expect(taxaParaTela(TAXAS[0])).toBe('R$\u00a01,99');
    expect(taxaParaTela(t('X', 0, 0))).toBe('Sem taxa');
    expect(taxaParaTela(null)).toBe('—');
    expect(prazoParaTela(null)).toBe('—');
    expect(prazoParaTela(0)).toBe('Na hora');
    expect(prazoParaTela(1)).toBe('1 dia');
    expect(prazoParaTela(30)).toBe('30 dias');
  });
});
