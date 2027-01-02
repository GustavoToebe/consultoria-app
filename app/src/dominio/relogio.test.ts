import {
  contagemEmTexto, cronometroEmTexto, descricaoDoAlarme, emOrdemDeHora, erroDoTemporizador, minutosDigitados, numerosDoFoco, restanteEm,
  segundosDigitados, temporizadorEmTexto, tituloDoPerdido, tituloDoToque, voltasComDuracao, type AlarmeDoRelogio,
} from './relogio';

const alarme = (extra: Partial<AlarmeDoRelogio> = {}): AlarmeDoRelogio => ({
  id: 'a', nome: '', hora: '07:00', dias: [], data: '2027-01-02', ligado: true, adiadoAte: null, ...extra,
});

describe('tempo na tela', () => {
  it('a contagem arredonda para cima: começa cheia e só chega a zero no fim', () => {
    expect(contagemEmTexto(25 * 60_000)).toBe('25:00');
    expect(contagemEmTexto(24 * 60_000 + 59_001)).toBe('25:00');
    expect(contagemEmTexto(1)).toBe('00:01');
    expect(contagemEmTexto(0)).toBe('00:00');
    expect(contagemEmTexto(3_600_000)).toBe('1:00:00');
  });

  it('o cronômetro mostra décimos, sem adiantar', () => {
    expect(cronometroEmTexto(0)).toBe('00:00,0');
    expect(cronometroEmTexto(61_999)).toBe('01:01,9');
    expect(cronometroEmTexto(3_661_050)).toBe('1:01:01,0');
  });

  it('o que resta anda com o tempo desde a resposta, parado não anda e nunca fica negativo', () => {
    expect(restanteEm({ totalMs: 60_000, restanteMs: 10_000, rodando: true }, 4_000)).toBe(6_000);
    expect(restanteEm({ totalMs: 60_000, restanteMs: 10_000, rodando: false }, 4_000)).toBe(10_000);
    expect(restanteEm({ totalMs: 60_000, restanteMs: 10_000, rodando: true }, 40_000)).toBe(0);
  });

  it('duração do temporizador por extenso', () => {
    expect(temporizadorEmTexto(300)).toBe('5 min');
    expect(temporizadorEmTexto(90)).toBe('1 min 30 s');
    expect(temporizadorEmTexto(4200)).toBe('1 h 10 min');
    expect(temporizadorEmTexto(20)).toBe('20 s');
  });

  it('voltas: a mais nova primeiro, com o tempo de cada uma', () => {
    expect(voltasComDuracao([10_000, 25_000])).toEqual([
      { numero: 2, duracaoMs: 15_000, totalMs: 25_000 },
      { numero: 1, duracaoMs: 10_000, totalMs: 10_000 },
    ]);
    expect(voltasComDuracao([])).toEqual([]);
  });
});

describe('números do foco', () => {
  const visao = (dias: Record<string, number>, metaMinutos = 60) => ({ hoje: '2027-01-02', dias, metaMinutos });

  it('hoje, ontem e quanto da meta', () => {
    expect(numerosDoFoco(visao({ '2027-01-02': 1500, '2027-01-01': 3000 }))).toEqual({ hoje: 25, ontem: 50, seguidos: 2, fracao: 25 / 60 });
  });

  it('passar da meta não passa de cheio', () => {
    expect(numerosDoFoco(visao({ '2027-01-02': 9000 })).fracao).toBe(1);
  });

  it('dias seguidos: hoje ainda sem foco não quebra a conta; um dia vazio no meio, sim', () => {
    expect(numerosDoFoco(visao({ '2027-01-01': 600, '2026-12-31': 600, '2026-12-29': 600 })).seguidos).toBe(2);
    expect(numerosDoFoco(visao({ '2026-12-31': 600 })).seguidos).toBe(0);
    expect(numerosDoFoco(visao({})).seguidos).toBe(0);
  });

  it('segundos soltos (menos de 1 min no dia) não contam como dia de foco', () => {
    expect(numerosDoFoco(visao({ '2027-01-02': 40 }))).toMatchObject({ hoje: 0, seguidos: 0 });
  });
});

describe('o que se digita', () => {
  it('minutos inteiros na faixa; fora dela diz a faixa', () => {
    expect(minutosDigitados('25', 600)).toEqual({ valor: 25 });
    expect(minutosDigitados(' 1 ', 600)).toEqual({ valor: 1 });
    for (const ruim of ['', '0', '601', '2,5', 'abc']) expect(minutosDigitados(ruim, 600)).toEqual({ erro: 'Informe de 1 a 600 minutos.' });
  });

  it('temporizador: minutos e segundos, vazio vale zero, até 24 h', () => {
    expect(segundosDigitados('1', '30')).toBe(90);
    expect(segundosDigitados('', '45')).toBe(45);
    expect(segundosDigitados('10', '')).toBe(600);
    expect(segundosDigitados('1440', '0')).toBe(86_400);
    expect(erroDoTemporizador('0', '0')).toBe('Informe quanto tempo contar.');
    expect(erroDoTemporizador('', '')).toBe('Informe quanto tempo contar.');
    expect(erroDoTemporizador('1', '60')).toBe('Os segundos vão de 0 a 59.');
    expect(erroDoTemporizador('1440', '1')).toBe('O máximo é 24 horas (1440 minutos).');
    expect(erroDoTemporizador('1,5', '')).toBe('Use só números inteiros.');
    expect(erroDoTemporizador('5', '')).toBeNull();
  });
});

describe('alarmes', () => {
  const HOJE = '2027-01-02';
  it('diz em que dias toca', () => {
    expect(descricaoDoAlarme(alarme(), HOJE)).toBe('Uma vez, hoje');
    expect(descricaoDoAlarme(alarme({ data: '2027-01-03' }), HOJE)).toBe('Uma vez, amanhã');
    expect(descricaoDoAlarme(alarme({ ligado: false }), HOJE)).toBe('Uma vez');
    expect(descricaoDoAlarme(alarme({ dias: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] }), HOJE)).toBe('Todo dia');
    expect(descricaoDoAlarme(alarme({ dias: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'] }), HOJE)).toBe('Segunda a sexta');
    expect(descricaoDoAlarme(alarme({ dias: ['FRIDAY', 'MONDAY'] }), HOJE)).toBe('Segunda e sexta');
  });

  it('adiado diz a que horas volta', () => {
    expect(descricaoDoAlarme(alarme({ adiadoAte: '07:05' }), HOJE)).toBe('Adiado: toca de novo às 07:05');
  });

  it('em ordem de hora', () => {
    expect(emOrdemDeHora([alarme({ id: 'b', hora: '12:00' }), alarme({ id: 'a', hora: '06:30' })]).map((a) => a.id)).toEqual(['a', 'b']);
  });
});

describe('avisos', () => {
  it('o que toca', () => {
    expect(tituloDoToque({ tipo: 'ALARME', hora: '07:00' })).toBe('Alarme das 07:00');
    expect(tituloDoToque({ tipo: 'TEMPORIZADOR', hora: '07:00' })).toBe('O tempo acabou');
  });

  it('o que não tocou, com o dia quando não é hoje', () => {
    expect(tituloDoPerdido({ tipo: 'ALARME', hora: '07:00', data: '2027-01-02' }, '2027-01-02')).toBe('Alarme das 07:00 não tocou');
    expect(tituloDoPerdido({ tipo: 'ALARME', hora: '07:00', data: '2027-01-01' }, '2027-01-02')).toBe('Alarme das 07:00 de ontem não tocou');
    expect(tituloDoPerdido({ tipo: 'TEMPORIZADOR', hora: '18:10', data: '2026-12-28' }, '2027-01-02')).toBe('Temporizador das 18:10 de 28/12 não tocou');
  });
});
