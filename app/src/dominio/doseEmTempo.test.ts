import { iniciarRelogio, lerRelogio, pausarRelogio, retomarRelogio, segundosDaDose } from './doseEmTempo';

describe('segundosDaDose: só a dose inteira em tempo claro', () => {
  it.each([
    ['30 s', 30], ['30s', 30], ['30 seg', 30], ['30 segundos', 30], ['1 segundo', 1], ['45 Segundos', 45], ['90 segundos', 90],
    ['1 min', 60], ['2 minutos', 120], ['1 min 30', 90], ['1 min 30 s', 90], ['1min30s', 90], ['1 minuto e 30 segundos', 90],
    ['30 s cada lado', 30], ['30 segundos de cada lado', 30], ['30 s (cada lado)', 30], ['1 min 30 cada lado', 90],
    ['2x 30 s', 30], ['2 x 30 segundos', 30], ['3x 1 min', 60], ['2 séries de 30 segundos', 30], ['2 series de 1 min cada lado', 60],
    ['  30 s.  ', 30],
  ])('%s vira %d s', (dose, segundos) => { expect(segundosDaDose(dose)).toBe(segundos); });

  it.each([
    '30 a 45 segundos', '30-45 s', '30/45 s', 'até 30 s', 'cerca de 30 s', '10 repetições segurando 3 segundos', '10x segurando 3 s',
    '3 x 10', '8 a 10 transições controladas', '30', '1:30', '30\'\'', '1,5 min', '30 s + 10 repetições', '30 s ou 10 repetições',
    '30 s e descansa 10 s', '2 séries', '1 min 75', '0 s', '0 min', '2 a 3x 30 s', '30 s por série', '1 hora', 'livre', '', '   ', '—',
  ])('%s não vira tempo', (dose) => { expect(segundosDaDose(dose)).toBeNull(); });

  it('sem dose não há relógio', () => {
    expect(segundosDaDose(null)).toBeNull();
    expect(segundosDaDose(undefined)).toBeNull();
  });
});

describe('relógio da dose', () => {
  const T0 = 1_000_000;

  it('conta pelo horário de término: depois de um tempo sem tique, está certo', () => {
    const r = iniciarRelogio(30, T0);
    expect(lerRelogio(r, T0).texto).toBe('0:30');
    expect(lerRelogio(r, T0 + 12_000)).toMatchObject({ texto: '0:18', fase: 'CONTANDO' });
    expect(lerRelogio(r, T0 + 600_000)).toMatchObject({ texto: '0:00', fase: 'TERMINADO' });
  });

  it('pausado não anda; retomar continua de onde parou', () => {
    const parado = pausarRelogio(iniciarRelogio(30, T0), T0 + 10_000);
    expect(lerRelogio(parado, T0 + 500_000).texto).toBe('0:20');
    const r = retomarRelogio(parado, T0 + 500_000);
    expect(r.pausadoEm).toBeUndefined();
    expect(lerRelogio(r, T0 + 505_000).texto).toBe('0:15');
  });

  it('pausar duas vezes e retomar sem pausa não mudam nada', () => {
    const parado = pausarRelogio(iniciarRelogio(30, T0), T0 + 10_000);
    expect(pausarRelogio(parado, T0 + 20_000)).toBe(parado);
    const r = iniciarRelogio(30, T0);
    expect(retomarRelogio(r, T0 + 5_000)).toBe(r);
  });
});
