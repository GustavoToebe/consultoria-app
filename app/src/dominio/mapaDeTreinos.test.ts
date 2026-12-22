import { somarDias } from './formatos';
import {
  detalheDoDia, diasPrevistos, juntarConclusoes, limitesDoCalendario, montarMes, outroMes, periodoDasConclusoes, periodoDoMapa, resumoDoMes,
  rotuloDoDia, tituloDoMes, treinosPorDia, type MesDeTreinos,
} from './mapaDeTreinos';
import type { ConclusaoDoTreino, ConclusaoLocal } from './sessoesConcluidas';

// 11/11/2026 é quarta-feira.
const HOJE = '2026-11-11';

const conclusao = (data: string, resultado: 'COMPLETA' | 'PARCIAL' | null, extra: Partial<ConclusaoDoTreino> = {}): ConclusaoDoTreino => ({
  planoVersaoId: 'v1', sessaoUid: 's1', sessaoNome: 'Treino A', data, concluida: resultado !== null, resultado,
  duracaoSegundos: null, comentario: null, ...extra,
});
const dia = (mes: MesDeTreinos, data: string) => mes.semanas.flat().find((d) => d?.data === data)!;

describe('periodoDoMapa', () => {
  it('vai do início da semana (segunda) de hoje − 364 até hoje, e pede à API só o que ela aceita', () => {
    expect(periodoDoMapa(HOJE)).toEqual({ inicio: '2025-11-10', fim: HOJE, de: '2025-11-10' });
    // Domingo: hoje − 364 cai num domingo, a semana recua 6 dias (370 dias), mas a API só aceita 366.
    expect(periodoDoMapa('2026-11-15')).toEqual({ inicio: '2025-11-10', fim: '2026-11-15', de: '2025-11-14' });
  });
});

describe('periodoDasConclusoes', () => {
  it('é uma leitura só: do início do mapa até o que a API aceita (366 dias), sem passar de hoje + 60', () => {
    // Quarta: o mapa começa 366 dias antes, a folga à frente some (a API não guarda conclusão depois de hoje).
    expect(periodoDasConclusoes(HOJE)).toEqual({ de: '2025-11-10', ate: HOJE });
    // Segunda: o mapa começa em hoje − 364 e sobram 2 dias à frente.
    expect(periodoDasConclusoes('2026-11-09')).toEqual({ de: '2025-11-10', ate: '2026-11-11' });
  });

  it('cobre todo o período do mapa e nunca pede mais de 366 dias', () => {
    for (let i = 0; i < 14; i++) {
      const hoje = somarDias(HOJE, i);
      const { de, ate } = periodoDasConclusoes(hoje);
      expect(de).toBe(periodoDoMapa(hoje).de);
      expect(ate >= hoje).toBe(true);
      expect(somarDias(de, 366) >= ate).toBe(true);
    }
  });
});

describe('treinosPorDia', () => {
  it('estado: TUDO com ao menos um completo, PARTE só parcial, SEM sem treino; reaberta não conta', () => {
    const porDia = treinosPorDia([
      conclusao('2026-11-02', 'COMPLETA'),
      conclusao('2026-11-03', 'PARCIAL'),
      conclusao('2026-11-04', 'PARCIAL', { sessaoUid: 's1' }),
      conclusao('2026-11-04', 'COMPLETA', { sessaoUid: 's2', sessaoNome: 'Treino B' }),
      conclusao('2026-11-05', null),
      conclusao('2026-11-06', 'COMPLETA', { sessaoNome: null }),
    ], HOJE);
    const mes = montarMes('2026-11', porDia, HOJE);
    expect(['02', '03', '04', '05', '07'].map((d) => dia(mes, `2026-11-${d}`).estado)).toEqual(['TUDO', 'PARTE', 'TUDO', 'SEM', 'SEM']);
    expect(dia(mes, '2026-11-04').treinos).toEqual([{ nome: 'Treino A', resultado: 'PARCIAL' }, { nome: 'Treino B', resultado: 'COMPLETA' }]);
    expect(dia(mes, '2026-11-06').treinos).toEqual([{ nome: 'Treino', resultado: 'COMPLETA' }]);
    // O dia com dois treinos conta uma vez.
    expect(mes.diasTreinados).toBe(4);
  });

  it('ignora conclusão antes do mapa ou depois de hoje', () => {
    expect(treinosPorDia([conclusao('2025-11-09', 'COMPLETA'), conclusao('2026-11-12', 'COMPLETA')], HOJE).size).toBe(0);
  });
});

describe('montarMes', () => {
  it('novembro de 2026: começa na segunda 26/10 (vizinhos vazios) e tem 6 linhas; hoje e futuro marcados', () => {
    const mes = montarMes('2026-11', new Map(), HOJE);
    // 01/11/2026 é domingo: a primeira linha tem só o dia 1, no fim; 30/11 é segunda e abre a sexta linha.
    expect(mes.semanas).toHaveLength(6);
    expect(mes.semanas.every((s) => s.length === 7)).toBe(true);
    expect(mes.semanas[0].map((d) => d?.dia ?? null)).toEqual([null, null, null, null, null, null, 1]);
    expect(mes.semanas[5].map((d) => d?.dia ?? null)).toEqual([30, null, null, null, null, null, null]);
    expect(dia(mes, HOJE)).toMatchObject({ hoje: true, futuro: false });
    expect(dia(mes, '2026-11-12')).toMatchObject({ hoje: false, futuro: true });
    expect(dia(mes, '2026-11-10')).toMatchObject({ hoje: false, futuro: false });
  });

  it('fevereiro de 2021 começa na segunda e cabe em 4 linhas; dezembro de 2026, em 5', () => {
    expect(montarMes('2021-02', new Map(), HOJE).semanas).toHaveLength(4);
    expect(montarMes('2026-12', new Map(), HOJE).semanas).toHaveLength(5);
  });

  it('previsto: o dia da semana fixo do plano, só dentro do período do plano', () => {
    // Segunda (1) e quinta (4); o plano vai de 05/11 a 26/11.
    const previstos = diasPrevistos([
      { tipo: 'TREINO', diaSemana: 1 }, { tipo: 'TREINO', diaSemana: 4 }, { tipo: 'DESCANSO', diaSemana: 3 }, { tipo: 'TREINO', diaSemana: null },
    ], { inicio: '2026-11-05', fim: '2026-11-26' });
    const mes = montarMes('2026-11', new Map(), HOJE, previstos);
    const marcados = mes.semanas.flat().filter((d) => d?.previsto).map((d) => d!.dia);
    expect(marcados).toEqual([5, 9, 12, 16, 19, 23, 26]);
    expect(diasPrevistos([{ tipo: 'TREINO', diaSemana: null }], {})).toBeNull();
    // Sem período: todo dia da semana fixo do mês.
    expect(montarMes('2026-11', new Map(), HOJE, diasPrevistos([{ tipo: 'TREINO', diaSemana: 7 }], {})).semanas.flat().filter((d) => d?.previsto)).toHaveLength(5);
  });
});

describe('limites e navegação', () => {
  it('do primeiro mês com treino até o mês de hoje; sem treino, só o mês de hoje', () => {
    const porDia = treinosPorDia([conclusao('2026-08-15', 'PARCIAL'), conclusao('2026-10-01', 'COMPLETA')], HOJE);
    const limites = limitesDoCalendario(porDia, HOJE);
    expect(limites).toEqual({ primeiro: '2026-08', ultimo: '2026-11' });
    expect(outroMes('2026-11', 1, limites)).toBeNull();
    expect(outroMes('2026-11', -1, limites)).toBe('2026-10');
    expect(outroMes('2026-09', -1, limites)).toBe('2026-08');
    expect(outroMes('2026-08', -1, limites)).toBeNull();
    expect(limitesDoCalendario(new Map(), HOJE)).toEqual({ primeiro: '2026-11', ultimo: '2026-11' });
  });

  it('vira o ano nos dois sentidos', () => {
    const limites = { primeiro: '2025-01', ultimo: '2027-12' };
    expect(outroMes('2026-12', 1, limites)).toBe('2027-01');
    expect(outroMes('2026-01', -1, limites)).toBe('2025-12');
  });
});

describe('textos', () => {
  const porDia = treinosPorDia([
    conclusao('2026-11-03', 'PARCIAL', { sessaoNome: 'Treino A | Lower 1' }),
    conclusao('2026-11-04', 'PARCIAL'),
    conclusao('2026-11-04', 'COMPLETA', { sessaoUid: 's2', sessaoNome: 'Treino B' }),
    conclusao('2026-11-11', 'COMPLETA'),
  ], HOJE);
  const previstos = diasPrevistos([{ tipo: 'TREINO', diaSemana: 1 }, { tipo: 'TREINO', diaSemana: 4 }], {});
  const mes = montarMes('2026-11', porDia, HOJE, previstos);

  it('título e resumo: a sequência só no mês de hoje', () => {
    expect(tituloDoMes('2026-12')).toBe('Dezembro 2026');
    expect(tituloDoMes('2026-03')).toBe('Março 2026');
    expect(resumoDoMes(mes, 2)).toBe('3 dias de treino em novembro · 2 semanas seguidas');
    expect(resumoDoMes(mes, 1)).toBe('3 dias de treino em novembro · 1 semana seguida');
    expect(resumoDoMes(mes, 0)).toBe('3 dias de treino em novembro');
    expect(resumoDoMes(montarMes('2026-10', porDia, HOJE), null)).toBe('Nenhum treino em outubro');
    expect(resumoDoMes(montarMes('2026-11', treinosPorDia([conclusao('2026-11-02', 'COMPLETA')], HOJE), HOJE), null)).toBe('1 dia de treino em novembro');
  });

  it('rótulo do dia para o leitor de tela: estado, hoje, previsto e futuro', () => {
    expect(rotuloDoDia(dia(mes, '2026-11-11'))).toBe('11 de novembro, treino concluído, hoje');
    expect(rotuloDoDia(dia(mes, '2026-11-03'))).toBe('3 de novembro, treino feito em parte');
    expect(rotuloDoDia(dia(mes, '2026-11-04'))).toBe('4 de novembro, treino concluído');
    expect(rotuloDoDia(dia(mes, '2026-11-02'))).toBe('2 de novembro, sem treino, treino previsto');
    expect(rotuloDoDia(dia(mes, '2026-11-07'))).toBe('7 de novembro, sem treino');
    expect(rotuloDoDia(dia(mes, '2026-11-12'))).toBe('12 de novembro, ainda não chegou, treino previsto');
  });

  it('detalhe do dia: um treino na mesma linha; dois, um por linha', () => {
    expect(detalheDoDia(dia(mes, '2026-11-03'))).toEqual({ titulo: '3 de novembro · Treino A | Lower 1 · fiz em parte', linhas: [] });
    expect(detalheDoDia(dia(mes, '2026-11-04'))).toEqual({ titulo: '4 de novembro · 2 treinos', linhas: ['Treino A · fiz em parte', 'Treino B · fiz tudo'] });
    expect(detalheDoDia(dia(mes, '2026-11-07'))).toEqual({ titulo: '7 de novembro · sem treino', linhas: [] });
    expect(detalheDoDia(dia(mes, '2026-11-09'))).toEqual({ titulo: '9 de novembro · sem treino · previsto no plano', linhas: [] });
  });
});

describe('juntarConclusoes', () => {
  const local = (data: string, extra: Partial<ConclusaoLocal> = {}): ConclusaoLocal => ({
    ...conclusao(data, 'COMPLETA', { sessaoNome: undefined }), situacao: 'LOCAL', ...extra,
  });

  it('a do aparelho ganha da API, mantém o nome da API e soma o que ainda não foi enviado', () => {
    const api = [conclusao('2026-11-02', 'PARCIAL'), conclusao('2026-11-03', 'COMPLETA')];
    const locais = [local('2026-11-02'), local('2026-11-04', { sessaoUid: 's9' }), local('2026-11-05', { situacao: 'FALHOU' })];
    const porDia = treinosPorDia(juntarConclusoes(api, locais), HOJE);
    expect(porDia.get('2026-11-02')).toEqual([{ nome: 'Treino A', resultado: 'COMPLETA' }]);
    expect(porDia.get('2026-11-03')).toEqual([{ nome: 'Treino A', resultado: 'COMPLETA' }]);
    expect(porDia.get('2026-11-04')).toEqual([{ nome: 'Treino', resultado: 'COMPLETA' }]);
    expect(porDia.has('2026-11-05')).toBe(false);
  });

  it('só-guia não marca o dia, venha da API ou do aparelho', () => {
    const porDia = treinosPorDia(juntarConclusoes([{ ...conclusao('2026-11-02', 'COMPLETA'), soGuia: true }], [local('2026-11-03', { soGuia: true })]), HOJE);
    expect(porDia.size).toBe(0);
  });

  it('reaberta no aparelho tira o dia mesmo que a API ainda o tenha', () => {
    expect(treinosPorDia(juntarConclusoes([conclusao('2026-11-02', 'COMPLETA')], [local('2026-11-02', { concluida: false, resultado: null })]), HOJE).size).toBe(0);
  });
});
