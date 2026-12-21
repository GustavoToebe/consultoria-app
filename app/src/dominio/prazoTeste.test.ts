import { ancorarPrazoTeste, estadoDoPrazo, ultimoDiaDoTeste } from './prazoTeste';

const terminaEm = '2026-12-22T03:00:00Z';

test.each([
  ['2026-12-15T03:00:00Z', 7, '168:00:00'],
  ['2026-12-19T14:00:00Z', 3, '61:00:00'],
  ['2026-12-21T03:00:00Z', 1, '24:00:00'],
  ['2026-12-22T02:59:59.500Z', 1, '00:00:01'],
  ['2026-12-22T03:00:00Z', 0, '00:00:00'],
])('usa os dias inclusivos no fuso de Brasília (%s)', (servidorEm, dias, cronometro) => {
  const relogio = ancorarPrazoTeste({ terminaEm, servidorEm }, 100)!;
  expect(estadoDoPrazo(relogio, 100)).toMatchObject({ dias, cronometro, diasNaBarra: dias });
  expect(ultimoDiaDoTeste(relogio.fim)).toBe('21/12');
});

test('avança pelo relógio monotônico, inclusive sem rede, e omite o prazo quando o plano é pago', () => {
  const relogio = ancorarPrazoTeste({ terminaEm, servidorEm: '2026-12-22T02:59:59Z' }, 100)!;
  expect(estadoDoPrazo(relogio, 1_099).dias).toBe(1);
  expect(estadoDoPrazo(relogio, 1_100).dias).toBe(0);
  expect(ancorarPrazoTeste(undefined, 200)).toBeNull();
});
