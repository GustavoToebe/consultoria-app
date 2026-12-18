import { dataComDia, datasDoCartao, primeiroDiaEscolhivel } from './datasDaDivisao';

const HOJE = '2026-12-17'; // quinta

describe('datasDoCartao', () => {
  it('sem dia fixo: hoje primeiro e depois os registros, do mais recente ao mais antigo', () => {
    expect(datasDoCartao({ diaSemana: null }, '2026-12-06', '2026-12-13', HOJE, ['2026-12-10', '2026-12-16', HOJE]))
      .toEqual([HOJE, '2026-12-16', '2026-12-10']);
  });

  it('sem dia fixo e sem registro: só hoje (o cartão não some)', () => {
    expect(datasDoCartao({ diaSemana: null }, null, null, HOJE, [])).toEqual([HOJE]);
  });

  it('dia fixo: as previstas do período, os registros fora dele e hoje, em ordem de calendário e sem repetir', () => {
    const datas = datasDoCartao({ diaSemana: 4 }, '2026-12-03', '2026-12-10', HOJE, ['2026-12-10', '2026-12-15']);
    expect(datas).toEqual(['2026-12-03', '2026-12-10', '2026-12-15', HOJE]);
  });
});

it('dataComDia: "qua. 16/12"', () => {
  expect(dataComDia('2026-12-16')).toBe('qua. 16/12');
});

it('o calendário de "Escolher data" vai de 60 dias atrás até hoje (a regra da API)', () => {
  expect(primeiroDiaEscolhivel(HOJE)).toBe('2026-10-18');
});

it('datasDoCartao nunca oferece data futura (hotfix de 17/12), nem a prevista nem a que tem registro', () => {
  expect(datasDoCartao({ diaSemana: 2 }, '2026-12-10', '2026-12-31', HOJE, ['2026-12-22'])).toEqual(['2026-12-15', HOJE]);
  expect(datasDoCartao({ diaSemana: null }, null, null, HOJE, ['2026-12-22'])).toEqual([HOJE]);
});
