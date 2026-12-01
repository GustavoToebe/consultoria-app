import { intervaloPorExtenso, SEPARADOR_DO_INTERVALO, textoDoIntervalo } from './horarioDaAgenda';

describe('textoDoIntervalo', () => {
  it('escreve o intervalo com o travessão de intervalo e espaços', () => {
    expect(textoDoIntervalo('02:00', '03:00')).toBe('02:00 – 03:00');
    expect(textoDoIntervalo('14:30', '15:00')).toBe('14:30 – 15:00');
    expect(SEPARADOR_DO_INTERVALO).toBe(' – ');
  });

  it('sem fim, só o início', () => {
    expect(textoDoIntervalo('02:00')).toBe('02:00');
    expect(textoDoIntervalo('02:00', null)).toBe('02:00');
    expect(textoDoIntervalo('02:00', '')).toBe('02:00');
  });

  it('passando da meia-noite, só o texto (o dia seguinte não é indicado)', () => {
    expect(textoDoIntervalo('23:00', '00:30')).toBe('23:00 – 00:30');
  });
});

describe('intervaloPorExtenso', () => {
  it('hora cheia sem minutos, com minutos "14h30"', () => {
    expect(intervaloPorExtenso('02:00', '03:00')).toBe('das 2h às 3h');
    expect(intervaloPorExtenso('14:30', '15:00')).toBe('das 14h30 às 15h');
    expect(intervaloPorExtenso('02:00', '03:30')).toBe('das 2h às 3h30');
  });

  it('a 0h e a 1h no singular', () => {
    expect(intervaloPorExtenso('01:00', '02:00')).toBe('da 1h às 2h');
    expect(intervaloPorExtenso('23:00', '01:00')).toBe('das 23h à 1h do dia seguinte');
  });

  it('passando da meia-noite, o nome acessível diz o dia seguinte', () => {
    expect(intervaloPorExtenso('23:00', '00:30')).toBe('das 23h à 0h30 do dia seguinte');
    expect(intervaloPorExtenso('15:00', '00:30')).toBe('das 15h à 0h30 do dia seguinte');
    expect(intervaloPorExtenso('23:00', '00:00')).toBe('das 23h à 0h do dia seguinte');
    expect(intervaloPorExtenso('23:30', '02:00')).toBe('das 23h30 às 2h do dia seguinte');
  });

  it('no mesmo dia, mesmo perto da meia-noite, não diz o dia seguinte', () => {
    expect(intervaloPorExtenso('23:00', '23:55')).toBe('das 23h às 23h55');
    expect(intervaloPorExtenso('00:00', '00:30')).toBe('da 0h à 0h30');
    expect(intervaloPorExtenso('00:30', '01:00')).toBe('da 0h30 à 1h');
  });

  it('sem fim, só o início', () => {
    expect(intervaloPorExtenso('02:00')).toBe('às 2h');
    expect(intervaloPorExtenso('01:15', null)).toBe('à 1h15');
  });
});
