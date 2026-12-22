import { buscarNoPeriodo, dataNaTabela, noPeriodo, periodoAnterior, periodoDaEscolha, periodoDigitado } from './periodoDaEvolucao';

const HOJE = '2026-12-22';

describe('período único da Evolução', () => {
  it('conta hoje nas opções prontas; "Tudo" não tem começo', () => {
    expect(periodoDaEscolha('30', HOJE)).toEqual({ de: '2026-11-23', ate: HOJE });
    expect(periodoDaEscolha('365', HOJE)).toEqual({ de: '2025-12-23', ate: HOJE });
    expect(periodoDaEscolha('TUDO', HOJE)).toEqual({ de: null, ate: HOJE });
    expect(noPeriodo('2001-01-01', periodoDaEscolha('TUDO', HOJE))).toBe(true);
    expect(noPeriodo('2026-11-22', periodoDaEscolha('30', HOJE))).toBe(false);
    expect(noPeriodo('2026-11-23', periodoDaEscolha('30', HOJE))).toBe(true);
  });

  it('o anterior tem o mesmo tamanho e termina na véspera', () => {
    expect(periodoAnterior(periodoDaEscolha('30', HOJE))).toEqual({ de: '2026-10-24', ate: '2026-11-22' });
    expect(periodoAnterior({ de: null, ate: HOJE })).toBeNull();
  });

  it('o digitado só vale com as duas datas, em ordem e sem futuro', () => {
    expect(periodoDigitado('01/10/2026', '15/10/2026', HOJE)).toEqual({ periodo: { de: '2026-10-01', ate: '2026-10-15' }, erroDe: null, erroAte: null });
    expect(periodoDigitado('', '15/10/2026', HOJE)).toMatchObject({ periodo: null, erroDe: 'Informe a data.', erroAte: null });
    expect(periodoDigitado('16/10/2026', '15/10/2026', HOJE)).toMatchObject({ periodo: null, erroAte: 'O fim vem antes do início.' });
    expect(periodoDigitado('01/10/2026', '23/12/2026', HOJE)).toMatchObject({ periodo: null, erroAte: 'A data não pode ser futura.' });
  });

  it('a data da tabela só leva o ano quando é outro', () => {
    expect(dataNaTabela('2026-12-21', HOJE)).toBe('21/12');
    expect(dataNaTabela('2025-12-21', HOJE)).toBe('21/12/2025');
  });
});

describe('buscarNoPeriodo', () => {
  const dia = (data: string) => ({ data });

  it('cabe num ano: uma consulta só, com as pontas do período', async () => {
    const buscar = jest.fn(async () => [dia('2026-10-01')]);
    await expect(buscarNoPeriodo(periodoDaEscolha('365', HOJE), buscar)).resolves.toEqual([dia('2026-10-01')]);
    expect(buscar.mock.calls).toEqual([['2025-12-23', HOJE]]);
  });

  it('período maior que um ano vira consultas seguidas, sem buraco nem repetição, e volta em ordem', async () => {
    const buscar = jest.fn(async (de: string) => [dia(de)]);
    await expect(buscarNoPeriodo({ de: '2025-06-01', ate: HOJE }, buscar)).resolves.toEqual([dia('2025-06-01'), dia('2025-12-23')]);
    expect(buscar.mock.calls).toEqual([['2025-12-23', HOJE], ['2025-06-01', '2025-12-22']]);
  });

  it('a mesma lista em toda consulta não duplica nenhum dia', async () => {
    await expect(buscarNoPeriodo({ de: null, ate: HOJE }, async () => [dia('2025-01-10'), dia('2026-10-01')])).resolves.toEqual([dia('2025-01-10'), dia('2026-10-01')]);
  });

  it('"Tudo" anda para trás e para depois de dois anos vazios (um ano parado no meio não corta)', async () => {
    const comRegistro = ['2026', '2024'];
    const buscar = jest.fn(async (_de: string, ate: string) => (comRegistro.includes(ate.slice(0, 4)) ? [dia(ate)] : []));
    const r = await buscarNoPeriodo({ de: null, ate: HOJE }, buscar);
    expect(r.map((d) => d.data.slice(0, 4))).toEqual(['2024', '2026']);
    expect(buscar).toHaveBeenCalledTimes(5);
  });

  it('"Tudo" tem teto de consultas', async () => {
    const buscar = jest.fn(async (de: string) => [dia(de)]);
    await buscarNoPeriodo({ de: null, ate: HOJE }, buscar);
    expect(buscar).toHaveBeenCalledTimes(10);
  });
});
