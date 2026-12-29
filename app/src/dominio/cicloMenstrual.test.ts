import {
  contarSintomas, DIAS_MAXIMOS_DA_MENSTRUACAO, diaTemMarca, diasDeMenstruacaoRegistrada, faixasSobrePontos, faseNaData,
  fasesNoPeriodo, hojeDoCiclo, intervaloDoCiclo, janelasPrevistas, podeTerminarHoje, previsaoDoCiclo, segmentosDoPeriodo,
  semRegistroRecente, temInicioRecente, textoDaContagem, textoDaLeitura, textoDaPrevisao, type ConfigDoCiclo, type RegistroDeCiclo,
  comoMudarMomento, faltaNoMomento, textoDeHoje, textoDoMomentoInformado,
} from './cicloMenstrual';
import { dataParaTela, hojeIso, somarDias } from './formatos';

const config = (parcial: Partial<ConfigDoCiclo> = {}): ConfigDoCiclo => ({
  momentos: [],
  duracaoHabitual: null, mostrarFases: true, hoje: '2026-02-10', ...parcial,
});

const regular: RegistroDeCiclo[] = [
  { inicio: '2026-01-01', fim: '2026-01-05' },
  { inicio: '2026-01-29', fim: '2026-02-02' },
];

/** Inícios a partir de `primeiro`, um por duração de ciclo, cada menstruação com `menstruacao` dias. */
function inicios(primeiro: string, ciclos: number[], menstruacao = 5): RegistroDeCiclo[] {
  return ciclos.reduce((datas, dias) => [...datas, somarDias(datas.at(-1)!, dias)], [primeiro])
    .map((inicio) => ({ inicio, fim: somarDias(inicio, menstruacao - 1) }));
}

/** O exemplo do plano: inícios 01/10, 29/10, 28/11 e 26/12 (ciclos de 28, 30 e 28 dias). */
const exemplo = inicios('2026-10-01', [28, 30, 28]);
const em = (hoje: string, parcial: Partial<ConfigDoCiclo> = {}) => config({ hoje, ...parcial });
const fases = (registros: RegistroDeCiclo[], c: ConfigDoCiclo, ...datas: string[]) => datas.map((d) => faseNaData(registros, c, d).fase);

describe('previsão em intervalo', () => {
  it('três ciclos ou mais: do mais curto ao mais longo, com as fases do exemplo', () => {
    const c = em('2027-01-03');
    expect(intervaloDoCiclo(exemplo, null)).toEqual({ menor: 28, maior: 30, origem: 'REGISTROS' });
    expect(fases(exemplo, c, '2026-12-30', '2026-12-31', '2027-01-08', '2027-01-09', '2027-01-11', '2027-01-12', '2027-01-22'))
      .toEqual(['MENSTRUAL', 'FOLICULAR', 'FOLICULAR', 'OVULATORIA', 'OVULATORIA', 'LUTEA', 'LUTEA']);
    expect(textoDaLeitura(faseNaData(exemplo, c, c.hoje))).toBe('Dia 9 do ciclo · Folicular (estimativa)');
    for (const dia of ['2027-01-23', '2027-01-25']) expect(faseNaData(exemplo, c, dia)).toMatchObject({ fase: null, previsao: true });
    expect(textoDaLeitura(faseNaData(exemplo, em('2027-01-24'), '2027-01-24'))).toBe('Dia 30 do ciclo · Previsão da menstruação');
    expect(textoDaPrevisao(exemplo, c, 'ALUNA')).toBe('Próxima menstruação entre 23 e 25/01');
    expect(textoDaPrevisao(exemplo, c, 'TREINADOR')).toBe('Menstruação prevista entre 23 e 25/01 (estimativa)');
  });

  it('ciclos iguais não viram data única: um dia para cada lado', () => {
    expect(intervaloDoCiclo(inicios('2026-01-01', [28, 28, 28]), null)).toEqual({ menor: 27, maior: 29, origem: 'REGISTROS' });
    expect(intervaloDoCiclo(inicios('2026-01-01', [28, 29, 28]), null)).toEqual({ menor: 27, maior: 29, origem: 'REGISTROS' });
  });

  it('valem os seis últimos ciclos de 15 a 90 dias', () => {
    expect(intervaloDoCiclo(inicios('2026-01-01', [40, 28, 28, 28, 28, 28, 30]), null)).toMatchObject({ menor: 28, maior: 30 });
    expect(intervaloDoCiclo(inicios('2025-01-01', [28, 14, 91, 30, 28]), null)).toMatchObject({ menor: 28, maior: 30 });
  });

  it('variação de 8 a 14 dias: intervalo e dia do ciclo, sem fase', () => {
    const registros = inicios('2026-01-01', [24, 28, 34]);
    const c = em('2026-04-05');
    expect(previsaoDoCiclo(registros, c)).toMatchObject({ tipo: 'PREVISTA', de: '2026-04-21', ate: '2026-05-01' });
    expect(faseNaData(registros, c, c.hoje)).toEqual({ fase: null, diaDoCiclo: 9, estimada: false });
    expect(textoDaPrevisao(registros, c, 'ALUNA')).toBe('Próxima menstruação entre 21/04 e 01/05. Seus ciclos variam. Por isso não mostramos a fase.');
    // Ciclos já fechados continuam com as fases.
    expect(faseNaData(registros, c, '2026-01-07').fase).toBe('FOLICULAR');
  });

  it('variação acima de 14 dias: sem previsão', () => {
    const registros = inicios('2026-01-01', [24, 28, 52]);
    const c = em('2026-04-20');
    expect(janelasPrevistas(registros, c)).toEqual([]);
    expect(faseNaData(registros, c, c.hoje).fase).toBeNull();
    expect(textoDaPrevisao(registros, c, 'ALUNA')).toBe('Seus últimos ciclos variaram de 24 a 52 dias. Ainda não dá para prever.');
  });

  it.each([[[] as number[]], [[28]], [[28, 30]]])('menos de três ciclos (%j): só com a duração informada, três dias para cada lado', (ciclos) => {
    const registros = inicios('2026-01-01', ciclos);
    const ultimo = registros.at(-1)!.inicio;
    const sem = em(somarDias(ultimo, 8));
    expect(janelasPrevistas(registros, sem)).toEqual([]);
    expect(faseNaData(registros, sem, sem.hoje)).toMatchObject({ fase: null, diaDoCiclo: 9 });
    expect(textoDaPrevisao(registros, sem, 'ALUNA')).toBe('Registre mais ciclos para ver a previsão');
    const com = { ...sem, duracaoHabitual: 28 };
    expect(previsaoDoCiclo(registros, com)).toMatchObject({ tipo: 'PREVISTA', menor: 25, maior: 31, origem: 'INFORMADA' });
    expect(faseNaData(registros, com, com.hoje).fase).toBe('FOLICULAR');
    expect(textoDaPrevisao(registros, com, 'ALUNA')).toMatch(/, pela duração que você informou$/);
    expect(textoDaPrevisao(registros, com, 'TREINADOR')).toMatch(/\(estimativa\), pela duração que ela informou$/);
  });

  it('duração informada perto do limite: tem previsão, sem fase e sem falar em variação', () => {
    const registros = inicios('2026-01-01', []);
    const c = em('2026-01-09', { duracaoHabitual: 22 });
    expect(faseNaData(registros, c, c.hoje).fase).toBeNull();
    expect(textoDaPrevisao(registros, c, 'ALUNA')).toBe('Próxima menstruação entre 20 e 26/01, pela duração que você informou');
  });

  it('ciclos longos de 60 dias: previsão sem fase, e o registro recente vale até o mais longo mais 15', () => {
    const registros = inicios('2026-01-01', [60, 60, 60]);
    const ultimo = registros.at(-1)!.inicio;
    const c = em(somarDias(ultimo, 70));
    expect(previsaoDoCiclo(registros, c)).toMatchObject({ tipo: 'PASSOU', menor: 59, maior: 61 });
    expect(faseNaData(registros, c, c.hoje)).toMatchObject({ fase: null, diaDoCiclo: 71 });
    expect(faseNaData(registros, em(somarDias(ultimo, 30)), somarDias(ultimo, 30)).fase).toBeNull();
    expect(semRegistroRecente(registros, somarDias(ultimo, 76))).toBe(false);
    expect(semRegistroRecente(registros, somarDias(ultimo, 77))).toBe(true);
  });

  it('passou da previsão: diz a janela, sem fase e sem projetar o ciclo seguinte', () => {
    const c = em('2027-01-28');
    expect(textoDaPrevisao(exemplo, c, 'ALUNA')).toBe('A previsão era entre 23 e 25/01');
    expect(faseNaData(exemplo, c, c.hoje)).toEqual({ fase: null, diaDoCiclo: 34, estimada: false });
    expect(janelasPrevistas(exemplo, c)).toEqual([{ de: '2027-01-23', ate: '2027-01-25' }]);
    // As fases estimadas do ciclo aberto saem; a menstruação registrada e os ciclos fechados ficam.
    expect(fases(exemplo, c, '2026-12-30', '2027-01-09', '2027-02-05', '2026-12-20')).toEqual(['MENSTRUAL', null, null, 'LUTEA']);
  });

  it('sem registro recente: só a previsão e o dia somem', () => {
    const c = em('2027-02-25');
    expect(textoDaPrevisao(exemplo, c, 'ALUNA')).toBe('Sem registro recente');
    expect(janelasPrevistas(exemplo, c)).toEqual([]);
    expect(faseNaData(exemplo, c, c.hoje)).toEqual({ fase: null, diaDoCiclo: null, estimada: false });
  });

  it('próximas semanas: três ciclos, enquanto a variação somada for de até 7 dias', () => {
    const c = em('2027-01-03');
    expect(janelasPrevistas(exemplo, c)).toEqual([
      { de: '2027-01-23', ate: '2027-01-25' }, { de: '2027-02-20', ate: '2027-02-24' }, { de: '2027-03-20', ate: '2027-03-26' },
    ]);
    // Depois da janela, os dias da menstruação (média de 5) não viram fase.
    expect(fases(exemplo, c, '2027-01-26', '2027-01-29', '2027-01-30', '2027-02-06', '2027-02-10', '2027-02-11', '2027-02-19'))
      .toEqual([null, null, 'FOLICULAR', 'OVULATORIA', 'OVULATORIA', 'LUTEA', 'LUTEA']);
    expect(faseNaData(exemplo, c, '2027-02-06')).toEqual({ fase: 'OVULATORIA', diaDoCiclo: null, estimada: true });
    expect(fases(exemplo, c, '2027-03-19', '2027-03-27', '2027-04-10')).toEqual(['LUTEA', null, null]);
    // Sem média da menstruação não há como dizer onde a folicular projetada começa.
    const semFim = exemplo.map((r) => ({ ...r, fim: null }));
    expect(faseNaData(semFim, c, '2027-01-30').fase).toBeNull();
  });

  it('virada de ano no texto', () => {
    expect(textoDaPrevisao(inicios('2026-09-08', [28, 30, 28]), em('2026-12-10'), 'ALUNA')).toBe('Próxima menstruação entre 31/12 e 02/01');
  });

  it('"mostrar fases" desligado mantém a previsão e tira as fases estimadas', () => {
    const c = em('2027-01-03', { mostrarFases: false });
    expect(fases(exemplo, c, '2026-12-28', '2027-01-09', '2026-12-10')).toEqual(['MENSTRUAL', null, null]);
    expect(textoDaPrevisao(exemplo, c, 'ALUNA')).toBe('Próxima menstruação entre 23 e 25/01');
  });
});

describe('fase do ciclo', () => {
  it('ciclo passado de 28 dias: fases pela data real, com ovulatória de três dias', () => {
    expect(faseNaData(regular, config(), '2026-01-03')).toEqual({ fase: 'MENSTRUAL', diaDoCiclo: 3, estimada: false });
    expect(faseNaData(regular, config(), '2026-01-10')).toEqual({ fase: 'FOLICULAR', diaDoCiclo: 10, estimada: true });
    expect(fases(regular, config(), '2026-01-13', '2026-01-14', '2026-01-16', '2026-01-17')).toEqual(['FOLICULAR', 'OVULATORIA', 'OVULATORIA', 'LUTEA']);
    expect(previsaoDoCiclo(regular, config())).toEqual({ tipo: 'POUCOS_CICLOS' });
  });

  it('ciclo passado de 35 dias', () => {
    const registros = [{ inicio: '2026-01-01', fim: '2026-01-04' }, { inicio: '2026-02-05', fim: '2026-02-08' }];
    expect(fases(registros, config({ hoje: '2026-02-10' }), '2026-01-21', '2026-01-23', '2026-01-24')).toEqual(['OVULATORIA', 'OVULATORIA', 'LUTEA']);
  });

  it('ciclo curto inválido de 18 dias fica só com a menstrual', () => {
    const registros = [{ inicio: '2026-01-01', fim: '2026-01-03' }, { inicio: '2026-01-19', fim: '2026-01-21' }];
    expect(faseNaData(registros, config({ hoje: '2026-01-25' }), '2026-01-10')).toEqual({ fase: null, diaDoCiclo: 10, estimada: false });
    expect(faseNaData(registros, config({ hoje: '2026-01-25' }), '2026-01-02').fase).toBe('MENSTRUAL');
  });

  it('menstruação em andamento vai até hoje, no máximo 15 dias depois do início', () => {
    const registros = [{ inicio: '2026-02-08', fim: null }];
    expect(DIAS_MAXIMOS_DA_MENSTRUACAO).toBe(15);
    expect(faseNaData(registros, config({ duracaoHabitual: 28 }), '2026-02-10').fase).toBe('MENSTRUAL');
    expect(faseNaData(registros, config({ duracaoHabitual: 28 }), '2026-02-11').fase).not.toBe('MENSTRUAL');
    // Esquecida aberta: hoje está 40 dias depois e a menstruação não vale para sempre.
    const tarde = config({ duracaoHabitual: 28, hoje: '2026-03-20' });
    expect(faseNaData(registros, tarde, '2026-02-23').fase).toBe('MENSTRUAL');
    expect(faseNaData(registros, tarde, '2026-02-24').fase).not.toBe('MENSTRUAL');
    expect(faseNaData(registros, config({ mostrarFases: false, hoje: '2026-03-20' }), '2026-02-24').fase).toBeNull();
  });

  it('o calendário pinta a menstruação em andamento só até o limite', () => {
    const dias = diasDeMenstruacaoRegistrada([{ inicio: '2026-02-08', fim: null }], '2026-03-20');
    expect(dias.size).toBe(16);
    expect(dias.has('2026-02-23')).toBe(true);
    expect(dias.has('2026-02-24')).toBe(false);
    expect(diasDeMenstruacaoRegistrada([{ inicio: '2026-02-08', fim: null }], '2026-02-10').size).toBe(3);
    expect(diasDeMenstruacaoRegistrada([{ inicio: '2026-02-08', fim: '2026-02-12' }], '2026-03-20').size).toBe(5);
  });

  it('"terminou hoje" só vale enquanto o fim de hoje é aceito pela API', () => {
    const aberto = { id: 'r', inicio: '2026-02-08', fim: null };
    expect(podeTerminarHoje(aberto, '2026-02-08')).toBe(true);
    expect(podeTerminarHoje(aberto, '2026-02-23')).toBe(true);
    expect(podeTerminarHoje(aberto, '2026-02-24')).toBe(false);
    expect(podeTerminarHoje({ ...aberto, fim: '2026-02-12' }, '2026-02-10')).toBe(false);
  });

  it('sem registro recente apaga só a previsão: ciclos passados já fechados mantêm as fases', () => {
    const antigos = [{ inicio: '2025-11-01', fim: '2025-11-05' }, { inicio: '2025-11-29', fim: '2025-12-03' }];
    const hoje = config({ hoje: '2026-03-01' });
    expect(semRegistroRecente(antigos, hoje.hoje)).toBe(true);
    expect(faseNaData(antigos, hoje, '2025-11-03')).toMatchObject({ fase: 'MENSTRUAL', diaDoCiclo: 3 });
    expect(faseNaData(antigos, hoje, '2025-11-10')).toMatchObject({ fase: 'FOLICULAR', estimada: true });
    expect(faseNaData(antigos, hoje, '2025-11-15').fase).toBe('OVULATORIA');
    expect(faseNaData(antigos, hoje, '2025-11-20').fase).toBe('LUTEA');
    expect(fasesNoPeriodo(antigos, hoje, '2025-11-01', '2025-11-28').map((f) => f.fase)).toEqual(['MENSTRUAL', 'FOLICULAR', 'OVULATORIA', 'LUTEA']);
    // O ciclo seguinte ao último registro é previsão: não aparece.
    expect(faseNaData(antigos, hoje, '2025-12-20').fase).toBeNull();
    expect(faseNaData(antigos, hoje, '2025-12-02').fase).toBe('MENSTRUAL');
  });

  it('sem registro recente não mostra "Dia N" do ciclo que não tem como ter acabado', () => {
    const registros = [{ inicio: '2025-12-01', fim: '2025-12-05' }];
    const hoje = config({ hoje: '2026-03-07' });
    const leitura = faseNaData(registros, hoje, hoje.hoje);
    expect(leitura.diaDoCiclo).toBeNull();
    expect(textoDaLeitura(leitura)).toBe('—');
    expect(faseNaData(registros, config({ hoje: '2026-03-07', mostrarFases: false }), '2026-03-07').diaDoCiclo).toBeNull();
    // Os dias da janela de 60 dias seguem contados, e o limite é o mesmo de `semRegistroRecente`.
    expect(faseNaData(registros, hoje, '2025-12-20').diaDoCiclo).toBe(20);
    expect(faseNaData(registros, hoje, '2026-01-30').diaDoCiclo).toBe(61);
    expect(faseNaData(registros, hoje, '2026-01-31').diaDoCiclo).toBeNull();
    // Ciclo passado fechado por um início real continua com o dia.
    const fechado = [{ inicio: '2025-12-01', fim: null }, { inicio: '2026-01-05', fim: null }];
    expect(faseNaData(fechado, hoje, '2025-12-20').diaDoCiclo).toBe(20);
  });

  it('faixa do período: dias sem fase ocupam o lugar deles, e cada fase fica na data certa', () => {
    const faixas = fasesNoPeriodo(regular, config(), '2025-12-25', '2026-01-08');
    expect(segmentosDoPeriodo(faixas, '2025-12-25', '2026-01-08')).toEqual([
      { de: '2025-12-25', ate: '2025-12-31', fase: null, estimada: false, dias: 7 },
      { de: '2026-01-01', ate: '2026-01-05', fase: 'MENSTRUAL', estimada: false, dias: 5 },
      { de: '2026-01-06', ate: '2026-01-08', fase: 'FOLICULAR', estimada: true, dias: 3 },
    ]);
    const meio = [
      { de: '2026-01-03', ate: '2026-01-05', fase: 'MENSTRUAL' as const, estimada: false },
      { de: '2026-01-10', ate: '2026-01-12', fase: 'FOLICULAR' as const, estimada: true },
    ];
    const segmentos = segmentosDoPeriodo(meio, '2026-01-01', '2026-01-14');
    expect(segmentos.map((s) => [s.fase, s.dias])).toEqual([[null, 2], ['MENSTRUAL', 3], [null, 4], ['FOLICULAR', 3], [null, 2]]);
    expect(segmentos.reduce((soma, s) => soma + s.dias, 0)).toBe(14);
    expect(segmentosDoPeriodo([], '2026-01-01', '2026-01-04')).toEqual([{ de: '2026-01-01', ate: '2026-01-04', fase: null, estimada: false, dias: 4 }]);
  });

  it('faixa do período: a janela de previsão é um trecho próprio, recortado no período', () => {
    const janelas = [{ de: '2026-01-10', ate: '2026-01-12' }, { de: '2026-02-07', ate: '2026-02-11' }];
    expect(segmentosDoPeriodo([], '2026-01-11', '2026-01-14', janelas).map((s) => [s.de, s.dias, s.previsao === true]))
      .toEqual([['2026-01-11', 2, true], ['2026-01-13', 2, false]]);
  });

  describe('"hoje" do ciclo é o de Brasília, não o do aparelho', () => {
    // O `TZ` do processo não vale no Windows, então o aparelho em outro fuso é simulado: um `Date` do mesmo instante cujas
    // leituras "locais" (as que `hojeIso` usa) respondem como num fuso de `deslocamentoHoras` em relação ao UTC.
    class DateNoFuso extends Date {
      constructor(instante: string, private readonly deslocamentoHoras: number) { super(instante); }
      private local(): Date { return new Date(this.getTime() + this.deslocamentoHoras * 3_600_000); }
      getFullYear() { return this.local().getUTCFullYear(); }
      getMonth() { return this.local().getUTCMonth(); }
      getDate() { return this.local().getUTCDate(); }
    }

    it('aparelho em Tóquio (UTC+9), 01:00 UTC: lá já é dia 10, em Brasília ainda é dia 9', () => {
      const aparelho = new DateNoFuso('2026-06-10T01:00:00Z', 9);
      expect(aparelho.getDate()).toBe(10);
      expect(hojeIso(aparelho)).toBe('2026-06-10');
      expect(hojeDoCiclo(aparelho)).toBe('2026-06-09');
    });

    it('aparelho em Los Angeles (UTC−7), 03:00 UTC: lá é dia 9, em Brasília já é dia 10', () => {
      const aparelho = new DateNoFuso('2026-06-10T03:00:00Z', -7);
      expect(aparelho.getDate()).toBe(9);
      expect(hojeIso(aparelho)).toBe('2026-06-09');
      expect(hojeDoCiclo(aparelho)).toBe('2026-06-10');
    });

    it('sem argumento usa o relógio do sistema', () => {
      jest.useFakeTimers({ now: new Date('2026-06-10T02:30:00Z') });
      try {
        expect(hojeDoCiclo()).toBe('2026-06-09');
      } finally {
        jest.useRealTimers();
      }
    });
  });

  it('conta sintomas do período e o início recente', () => {
    const contas = contarSintomas([
      { data: '2026-01-02', colica: 'FORTE', sintomas: ['INCHACO'] },
      { data: '2026-01-03', colica: 'FORTE', sintomas: ['INCHACO', 'CANSACO'] },
      { data: '2026-02-01', sintomas: ['CANSACO'] },
    ], '2026-01-01', '2026-01-31');
    expect(textoDaContagem(contas)).toBe('Cólica forte: 2 dias · Inchaço: 2 dias · Cansaço: 1 dia');
    expect(textoDaContagem([])).toBe('Nenhum sintoma registrado');
    expect(temInicioRecente(regular, '2026-02-10')).toBe(true);
    expect(temInicioRecente(regular, '2026-04-01')).toBe(false);
  });

  it('"Sem cólica" não é sintoma: não entra na contagem nem marca o dia', () => {
    const contas = contarSintomas([
      { data: '2026-01-02', colica: 'NENHUMA' },
      { data: '2026-01-03', colica: 'NENHUMA', sintomas: ['INCHACO'] },
      { data: '2026-01-04', colica: 'LEVE' },
    ], '2026-01-01', '2026-01-31');
    expect(textoDaContagem(contas)).toBe('Cólica leve: 1 dia · Inchaço: 1 dia');
    expect(textoDaContagem(contarSintomas([{ data: '2026-01-02', colica: 'NENHUMA' }], '2026-01-01', '2026-01-31'))).toBe('Nenhum sintoma registrado');
    expect(diaTemMarca({ colica: 'NENHUMA' })).toBe(false);
    expect(diaTemMarca({ colica: 'NENHUMA', sintomas: [] })).toBe(false);
    expect(diaTemMarca({ colica: 'NENHUMA', fluxo: 'LEVE' })).toBe(true);
    expect(diaTemMarca({ colica: 'LEVE' })).toBe(true);
    expect(diaTemMarca({ sintomas: ['CANSACO'] })).toBe(true);
    expect(diaTemMarca({ observacao: 'x' })).toBe(true);
    expect(diaTemMarca(undefined)).toBe(false);
  });

  it('as faixas do gráfico acompanham a data de cada ponto', () => {
    const pontos = [{ data: '2026-01-03' }, { data: '2026-01-10' }, { data: '2026-01-20' }];
    const definidas = [
      { de: '2026-01-01', ate: '2026-01-05', rotulo: 'Menstrual', tom: '#111111' },
      { de: '2026-01-16', ate: '2026-01-28', rotulo: 'Lútea (estimativa)', tom: '#222222' },
    ];
    expect(faixasSobrePontos(pontos, definidas)).toEqual([
      { de: 0, ate: 0, rotulo: 'Menstrual', tom: '#111111' },
      { de: 2, ate: 2, rotulo: 'Lútea (estimativa)', tom: '#222222' },
    ]);
    expect(faixasSobrePontos([{}], definidas)).toEqual([]);
  });
});

describe('momentos', () => {
  // Ciclos regulares de 28 dias; hoje é o dia 9 do último.
  const inicios = ['2026-01-01', '2026-01-29', '2026-02-26', '2026-03-26'];
  const registros = inicios.map((inicio) => ({ inicio, fim: somarDias(inicio, 4) }));
  const hoje = '2026-04-03';
  const vazio = { fase: null, diaDoCiclo: null, estimada: false };

  it('sem momento informado conta como Ciclo natural', () => {
    expect(faseNaData(registros, em(hoje), hoje)).toEqual({ fase: 'FOLICULAR', diaDoCiclo: 9, estimada: true });
    expect(previsaoDoCiclo(registros, em(hoje)).tipo).toBe('PREVISTA');
  });

  it.each(['ANTICONCEPCIONAL_HORMONAL', 'GESTANTE', 'POS_PARTO', 'MENOPAUSA', 'SEM_MENSTRUAR', 'PREFIRO_NAO_DIZER'] as const)(
    '%s: sem dia, fase nem previsão, inclusive nos próximos dias', (tipo) => {
      const c = em(hoje, { momentos: [{ tipo, inicio: '2026-04-01' }], duracaoHabitual: 28 });
      for (const data of ['2026-04-01', hoje, '2026-04-23', '2026-05-10']) expect(faseNaData(registros, c, data)).toEqual(vazio);
      expect(previsaoDoCiclo(registros, c)).toEqual({ tipo: 'OUTRO_MOMENTO' });
      expect(janelasPrevistas(registros, c)).toEqual([]);
      // O que já era ciclo fechado antes da troca continua com a fase pela data real; o interrompido fica só com o dia.
      expect(faseNaData(registros, c, '2026-03-20').fase).toBe('LUTEA');
      expect(faseNaData(registros, c, '2026-03-28').fase).toBe('MENSTRUAL');
      expect(faseNaData(registros, c, '2026-03-31')).toEqual({ fase: null, diaDoCiclo: 6, estimada: false });
    });

  it('informar Ciclo natural desde hoje não apaga a previsão de antes', () => {
    const c = em(hoje, { momentos: [{ tipo: 'CICLO_NATURAL', inicio: hoje }] });
    expect(previsaoDoCiclo(registros, c)).toEqual(previsaoDoCiclo(registros, em(hoje)));
  });

  it('trocar de momento recomeça a conta, e dois naturais seguidos são um período só', () => {
    const pausa = [{ tipo: 'GESTANTE', inicio: '2026-02-10' }, { tipo: 'CICLO_NATURAL', inicio: '2026-02-20' }] as const;
    const c = em(hoje, { momentos: pausa });
    // Sobra um ciclo só depois da pausa: sem a duração informada, ainda não prevê; os de antes não entram na média.
    expect(previsaoDoCiclo(registros, c)).toEqual({ tipo: 'POUCOS_CICLOS' });
    expect(previsaoDoCiclo(registros, { ...c, duracaoHabitual: 30 })).toMatchObject({ tipo: 'PREVISTA', menor: 27, maior: 33, origem: 'INFORMADA' });
    expect(faseNaData(registros, c, '2026-02-15')).toEqual(vazio);
    // Voltou ao natural e ainda não registrou nada no período novo.
    expect(faseNaData(registros, c, '2026-02-22')).toEqual(vazio);
    const seguidos = em(hoje, { momentos: [...pausa, { tipo: 'CICLO_NATURAL', inicio: '2026-03-01' }], duracaoHabitual: 30 });
    expect(previsaoDoCiclo(registros, seguidos)).toMatchObject({ tipo: 'PREVISTA', de: '2026-04-22', ate: '2026-04-28' });
    expect(faseNaData(registros, seguidos, '2026-02-27')).toMatchObject({ fase: 'MENSTRUAL', diaDoCiclo: 2 });
  });

  it('textos da aluna e do treinador', () => {
    const gestante = { tipo: 'GESTANTE', inicio: '2026-03-01' } as const;
    expect(textoDeHoje(registros, em(hoje, { momentos: [gestante] }))).toBe('Gestante · desde 01/03/2026');
    expect(textoDeHoje(registros, em(hoje))).toBe('Dia 9 do ciclo · Folicular (estimativa)');
    expect(textoDoMomentoInformado(gestante)).toBe('Momento informado: Gestante');
    // Quem preferiu não dizer e quem ainda não revisou saem iguais.
    expect(textoDoMomentoInformado({ tipo: 'PREFIRO_NAO_DIZER', inicio: hoje })).toBe(textoDoMomentoInformado(null));
  });

  it('mudar o momento: data nova entra no histórico; mesma data, data antes ou o mesmo momento corrigem o atual', () => {
    const lista = [
      { id: 'a', tipo: 'CICLO_NATURAL', inicio: '2026-01-10' }, { id: 'b', tipo: 'GESTANTE', inicio: '2026-03-01' },
    ] as const;
    expect(comoMudarMomento([], 'GESTANTE', hoje)).toEqual({ acao: 'NOVO' });
    expect(comoMudarMomento(lista, 'POS_PARTO', hoje)).toEqual({ acao: 'NOVO' });
    expect(comoMudarMomento(lista, 'POS_PARTO', '2026-03-01')).toEqual({ acao: 'CORRIGIR', id: 'b' });
    expect(comoMudarMomento(lista, 'GESTANTE', hoje)).toEqual({ acao: 'CORRIGIR', id: 'b' });
    expect(comoMudarMomento(lista, 'GESTANTE', '2026-01-10')).toEqual({
      acao: 'RECUSAR', motivo: 'Use uma data depois de 10/01/2026, quando começou o momento anterior.',
    });
  });

  it('o que falta para gravar o momento, e o fim da menstruação aberta fora do Ciclo natural', () => {
    const dia = hojeIso();
    const aberta = { id: 'r', inicio: somarDias(dia, -3), fim: null };
    const form = { tipo: 'GESTANTE' as const, desde: dataParaTela(dia), fimDaAberta: '' };
    expect(faltaNoMomento({ ...form, tipo: null }, null, dia)).toBe('Escolha o seu momento.');
    expect(faltaNoMomento({ ...form, desde: '' }, null, dia)).toBe('Informe desde quando.');
    expect(faltaNoMomento({ ...form, desde: dataParaTela(somarDias(dia, 3)) }, null, dia)).toBe('Confira desde quando.');
    expect(faltaNoMomento(form, null, dia)).toBeNull();
    expect(faltaNoMomento({ ...form, tipo: 'CICLO_NATURAL' }, aberta, dia)).toBeNull();
    expect(faltaNoMomento(form, aberta, dia)).toBe('Informe quando a sua menstruação terminou.');
    expect(faltaNoMomento({ ...form, fimDaAberta: dataParaTela(somarDias(dia, -4)) }, aberta, dia)).toBe('Confira quando a sua menstruação terminou.');
    expect(faltaNoMomento({ ...form, fimDaAberta: dataParaTela(dia) }, aberta, dia)).toBeNull();
  });
});
