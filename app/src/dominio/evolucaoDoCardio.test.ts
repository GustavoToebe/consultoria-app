import {
  recordesDoCardio, rotuloDoRitmo, serieDoCardio, textoPedidoXFeito, tiposRegistrados, totaisDoCardio, type RegistroDaEvolucao,
} from './evolucaoDoCardio';

const r = (data: string, extra: Partial<RegistroDaEvolucao> = {}): RegistroDaEvolucao => ({
  data, tipo: 'ESTEIRA', duracaoSeg: 1800, distanciaM: 5000, removido: false, ...extra,
});

describe('totais', () => {
  // 2026-12-28 é segunda: a semana vai até 03/01/2027 e o mês acaba antes dela.
  const lista = [
    r('2026-12-01'), r('2026-12-27'), r('2026-12-28'), r('2027-01-03'), r('2027-01-04'),
    r('2026-12-29', { removido: true }),
    r('2026-12-30', { tipo: 'ESCADA', distanciaM: null, duracaoSeg: 90 }),
  ];

  it('semana de segunda a domingo, virando o mês', () => {
    expect(totaisDoCardio(lista, '2026-12-28').semana).toEqual([
      { tipo: 'ESTEIRA', rotulo: 'Esteira', registros: 2, minutos: 60, distanciaM: 10000 },
      { tipo: 'ESCADA', rotulo: expect.any(String), registros: 1, minutos: 2, distanciaM: null },
    ]);
  });

  it('mês do dia informado', () => {
    expect(totaisDoCardio(lista, '2026-12-28').mes[0]).toMatchObject({ registros: 3, distanciaM: 15000 });
    expect(totaisDoCardio(lista, '2027-01-01').mes[0]).toMatchObject({ registros: 2, distanciaM: 10000 });
  });

  it('tipos registrados', () => {
    expect(tiposRegistrados(lista).map((t) => t.tipo)).toEqual(['ESTEIRA', 'ESCADA']);
  });
});

describe('gráficos e unidades por tipo', () => {
  it('em ordem de data, com o texto do ritmo', () => {
    expect(serieDoCardio([r('2026-12-02'), r('2026-12-01', { distanciaM: null })], 'ESTEIRA')).toEqual([
      { data: '2026-12-01', distanciaM: null, velocidade: null, ritmo: null },
      { data: '2026-12-02', distanciaM: 5000, velocidade: 5000 / 1800, ritmo: '6:00 min/km' },
    ]);
    expect(serieDoCardio([r('2026-12-01', { tipo: 'ELIPTICO' })], 'ELIPTICO')[0]).toMatchObject({ distanciaM: 5000, velocidade: null });
  });

  it('bike é velocidade; elíptico não tem', () => {
    expect([rotuloDoRitmo('ESTEIRA'), rotuloDoRitmo('REMO'), rotuloDoRitmo('BIKE'), rotuloDoRitmo('ELIPTICO')])
      .toEqual(['Ritmo médio', 'Ritmo médio', 'Velocidade média', null]);
  });
});

describe('recordes', () => {
  it('limiares de 1, 5 e 10 km', () => {
    const lista = [
      r('2026-12-01', { distanciaM: 999, duracaoSeg: 200 }),
      r('2026-12-02', { distanciaM: 1000, duracaoSeg: 300 }),
      r('2026-12-03', { distanciaM: 5000, duracaoSeg: 1800 }),
      r('2026-12-04', { distanciaM: 9999, duracaoSeg: 4000 }),
    ];
    expect(recordesDoCardio(lista, 'ESTEIRA')).toEqual({
      maiorDistancia: { data: '2026-12-04', texto: expect.stringMatching(/km$/) },
      maiorTempo: { data: '2026-12-04', texto: '1:06:40' },
      melhorRitmo: [
        { aPartirDeKm: 1, data: '2026-12-02', texto: '5:00 min/km' },
        { aPartirDeKm: 5, data: '2026-12-03', texto: '6:00 min/km' },
      ],
    });
  });

  it('empate fica com o mais antigo; removido não conta; sem registro, nada', () => {
    const lista = [r('2026-12-05'), r('2026-12-01'), r('2026-11-01', { distanciaM: 20000, removido: true })];
    expect(recordesDoCardio(lista, 'ESTEIRA').maiorDistancia?.data).toBe('2026-12-01');
    expect(recordesDoCardio(lista, 'BIKE')).toEqual({ maiorDistancia: null, maiorTempo: null, melhorRitmo: [] });
  });
});

describe('pedido x feito', () => {
  const feito = r('2026-12-01', { duracaoSeg: 1860, distanciaM: 4000 });

  it('tempo ou distância, conforme o pedido', () => {
    expect(textoPedidoXFeito({ duracaoSeg: 2400 }, feito)).toBe('Pedido 40 min · Feito 31 min');
    expect(textoPedidoXFeito({ duracaoSeg: 2400, distanciaM: 5000 }, feito)).toBe('Pedido 5 km · Feito 4 km');
  });

  it('pediu distância e o registro não tem: mostra o tempo feito', () => {
    const semDistancia = { ...feito, distanciaM: null };
    expect(textoPedidoXFeito({ distanciaM: 5000 }, semDistancia)).toBe('Pedido 5 km · Feito 31 min');
    expect(textoPedidoXFeito({ duracaoSeg: 2400, distanciaM: 5000 }, semDistancia)).toBe('Pedido 40 min · Feito 31 min');
  });

  it('só o ✓ e avulso', () => {
    expect(textoPedidoXFeito({ duracaoSeg: 2400 }, null)).toBe('Feito, sem tempo informado');
    expect(textoPedidoXFeito(null, feito)).toBeNull();
  });
});
