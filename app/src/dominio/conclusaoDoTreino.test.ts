import type { Sessao } from '../api/tipos';
import {
  COMENTARIO_MAXIMO,
  conclusaoForaDaJanela,
  contagemDeSeries,
  duracaoDoTreino,
  duracaoValida,
  esforcoValido,
  inicioDaJanelaDeConclusao,
  inicioDoTreinoValido,
  NOME_MAXIMO,
  normalizarNome,
  minutosParaSegundos,
  normalizarComentario,
  podeConcluirEm,
  precisaAjustarDuracao,
  resultadoDaConclusao,
  segundosParaMinutos,
  sugestaoDoResultado,
  validarConclusao,
} from './conclusaoDoTreino';

const HOJE = '2026-10-28';

function entrada(extra: Partial<Parameters<typeof validarConclusao>[0]> = {}) {
  return { data: HOJE, hoje: HOJE, resultado: 'COMPLETA', duracaoSegundos: 3600, comentario: null, ...extra };
}

describe('podeConcluirEm', () => {
  it('aceita hoje e até 60 dias atrás; recusa amanhã e 61 dias atrás', () => {
    expect(podeConcluirEm(HOJE, HOJE)).toBe(true);
    expect(podeConcluirEm('2026-08-29', HOJE)).toBe(true); // hoje - 60
    expect(podeConcluirEm('2026-08-28', HOJE)).toBe(false); // hoje - 61
    expect(podeConcluirEm('2026-10-29', HOJE)).toBe(false); // amanhã
    expect(podeConcluirEm('2026-12-27', HOJE)).toBe(false); // +60 que o registro de série aceitaria
  });

  it('recusa data fora do formato', () => {
    expect(podeConcluirEm('28/10/2026', HOJE)).toBe(false);
    expect(podeConcluirEm('', HOJE)).toBe(false);
  });
});

describe('conclusaoForaDaJanela (retomada da chave)', () => {
  it('a janela começa em hoje - 60, o mesmo limite de podeConcluirEm', () => {
    expect(inicioDaJanelaDeConclusao(HOJE)).toBe('2026-08-29');
    expect(podeConcluirEm(inicioDaJanelaDeConclusao(HOJE), HOJE)).toBe(true);
  });

  it('só o que ficou antes da janela sai: hoje - 61 sim; hoje - 60, hoje e o futuro (relógio adiantado) não', () => {
    expect(conclusaoForaDaJanela('2026-08-28', HOJE)).toBe(true);
    expect(conclusaoForaDaJanela('2026-01-01', HOJE)).toBe(true);
    expect(conclusaoForaDaJanela('2026-08-29', HOJE)).toBe(false);
    expect(conclusaoForaDaJanela(HOJE, HOJE)).toBe(false);
    expect(conclusaoForaDaJanela('2026-10-29', HOJE)).toBe(false);
  });

  it('data ilegível não é descartada por esta regra', () => {
    expect(conclusaoForaDaJanela('28/08/2026', HOJE)).toBe(false);
    expect(conclusaoForaDaJanela('', HOJE)).toBe(false);
  });
});

describe('sugestaoDoResultado e contagemDeSeries', () => {
  it('COMPLETA só com todas as séries previstas feitas', () => {
    expect(sugestaoDoResultado(10, 10)).toBe('COMPLETA');
    expect(sugestaoDoResultado(10, 9)).toBe('PARCIAL');
    expect(sugestaoDoResultado(10, 0)).toBe('PARCIAL');
  });

  it('sessão sem série prevista nunca é sugerida como completa', () => {
    expect(sugestaoDoResultado(0, 0)).toBe('PARCIAL');
  });

  it('conta as séries da sessão e as feitas por uid', () => {
    const sessao = {
      exercicios: [{ series: [{ uid: 'a' }, { uid: 'b' }] }, { series: [{ uid: 'c' }] }],
    } as unknown as Sessao;
    expect(contagemDeSeries(sessao, (uid) => uid !== 'b')).toEqual({ total: 3, feitas: 2 });
    expect(contagemDeSeries(sessao, () => false)).toEqual({ total: 3, feitas: 0 });
  });

  it('o resultado conta as séries marcadas na mesma ação; a escolha do aluno vale mais', () => {
    const sessao = { exercicios: [{ series: [{ uid: 'a' }, { uid: 'b' }] }] } as unknown as Sessao;
    const soA = (uid: string) => uid === 'a';
    expect(resultadoDaConclusao(null, sessao, soA, new Set(['b']))).toBe('COMPLETA');
    expect(resultadoDaConclusao(null, sessao, soA, new Set())).toBe('PARCIAL');
    expect(resultadoDaConclusao('PARCIAL', sessao, soA, new Set(['b']))).toBe('PARCIAL');
    expect(resultadoDaConclusao('COMPLETA', sessao, soA, new Set())).toBe('COMPLETA');
  });
});

describe('duracaoDoTreino', () => {
  const inicio = '2026-10-28T10:00:00.000Z';
  const depois = (segundos: number) => new Date(Date.parse(inicio) + segundos * 1000);

  it('segundos entre o início e agora, arredondado', () => {
    expect(duracaoDoTreino(inicio, depois(3600))).toBe(3600);
    expect(duracaoDoTreino(inicio, new Date(Date.parse(inicio) + 90_400))).toBe(90);
    expect(duracaoDoTreino(inicio, new Date(Date.parse(inicio) + 90_600))).toBe(91);
  });

  it('sem início, ou início ilegível, não há duração', () => {
    expect(duracaoDoTreino(null, depois(100))).toBeNull();
    expect(duracaoDoTreino('ontem', depois(100))).toBeNull();
  });

  it('relógio que andou para trás não vira duração', () => {
    expect(duracaoDoTreino(inicio, depois(-1))).toBeNull();
    expect(duracaoDoTreino(inicio, depois(0))).toBe(0);
  });

  it('o teto é 6 h: acima disso devolve nulo para o aluno digitar', () => {
    expect(duracaoDoTreino(inicio, depois(21_600))).toBe(21_600);
    expect(duracaoDoTreino(inicio, depois(21_601))).toBeNull();
  });

  it('abaixo de 60 s devolve o valor cru (quem barra é a validação)', () => {
    expect(duracaoDoTreino(inicio, depois(59))).toBe(59);
  });
});

describe('precisaAjustarDuracao', () => {
  it('pergunta abaixo de 10 minutos', () => {
    expect(precisaAjustarDuracao(599)).toBe(true);
    expect(precisaAjustarDuracao(600)).toBe(false);
    expect(precisaAjustarDuracao(0)).toBe(true);
    expect(precisaAjustarDuracao(3600)).toBe(false);
  });

  it('sem duração não há o que perguntar', () => {
    expect(precisaAjustarDuracao(null)).toBe(false);
  });
});

describe('minutos e segundos', () => {
  it('converte nos dois sentidos, arredondando', () => {
    expect(minutosParaSegundos(45)).toBe(2700);
    expect(minutosParaSegundos(1.5)).toBe(90);
    expect(segundosParaMinutos(2700)).toBe(45);
    expect(segundosParaMinutos(89)).toBe(1);
    expect(segundosParaMinutos(90)).toBe(2);
  });
});

describe('duracaoValida', () => {
  it('nula ou de 60 a 21600 s, inteira', () => {
    expect(duracaoValida(null)).toBe(true);
    expect(duracaoValida(59)).toBe(false);
    expect(duracaoValida(60)).toBe(true);
    expect(duracaoValida(21_600)).toBe(true);
    expect(duracaoValida(21_601)).toBe(false);
    expect(duracaoValida(60.5)).toBe(false);
    expect(duracaoValida(Number.NaN)).toBe(false);
  });
});

describe('normalizarComentario', () => {
  it('tira os espaços das pontas e transforma branco em nulo', () => {
    expect(normalizarComentario('  bom treino \n')).toBe('bom treino');
    expect(normalizarComentario('   ')).toBeNull();
    expect(normalizarComentario('')).toBeNull();
    expect(normalizarComentario(null)).toBeNull();
    expect(normalizarComentario(undefined)).toBeNull();
    expect(normalizarComentario('bom\u0000 treino')).toBe('bom treino');
    expect(normalizarComentario('\u0000 \u0000')).toBeNull();
  });
});

describe('validarConclusao', () => {
  it('conclusão boa devolve o registro normalizado', () => {
    expect(validarConclusao(entrada({ comentario: '  ótimo  ' }))).toEqual({
      valida: true,
      registro: { data: HOJE, resultado: 'COMPLETA', duracaoSegundos: 3600, comentario: 'ótimo', nome: null, esforco: null, inicioEm: null },
    });
  });

  it('duração: 59/60 s e 21600/21601 s', () => {
    expect(validarConclusao(entrada({ duracaoSegundos: 59 }))).toEqual({
      valida: false,
      problemas: { duracao: expect.stringContaining('mínimo') },
    });
    expect(validarConclusao(entrada({ duracaoSegundos: 60 })).valida).toBe(true);
    expect(validarConclusao(entrada({ duracaoSegundos: 21_600 })).valida).toBe(true);
    expect(validarConclusao(entrada({ duracaoSegundos: 21_601 }))).toMatchObject({ valida: false, problemas: { duracao: expect.any(String) } });
  });

  it('"Manter" uma duração abaixo de 10 min mas de 1 min ou mais salva; abaixo de 1 min não', () => {
    expect(validarConclusao(entrada({ duracaoSegundos: 599 })).valida).toBe(true);
    expect(validarConclusao(entrada({ duracaoSegundos: 30 })).valida).toBe(false);
  });

  it('duração nula ou ausente vale (o servidor aceita sem duração)', () => {
    expect(validarConclusao(entrada({ duracaoSegundos: null }))).toMatchObject({ valida: true, registro: { duracaoSegundos: null } });
    expect(validarConclusao(entrada({ duracaoSegundos: undefined }))).toMatchObject({ valida: true, registro: { duracaoSegundos: null } });
  });

  it('comentário: 1000 passa, 1001 não, em branco vira nulo; o tamanho conta depois do strip (D3)', () => {
    const texto = (n: number) => 'a'.repeat(n);
    expect(COMENTARIO_MAXIMO).toBe(1000);
    expect(validarConclusao(entrada({ comentario: texto(COMENTARIO_MAXIMO) })).valida).toBe(true);
    expect(validarConclusao(entrada({ comentario: texto(COMENTARIO_MAXIMO + 1) }))).toMatchObject({
      valida: false,
      problemas: { comentario: expect.stringContaining('1000') },
    });
    expect(validarConclusao(entrada({ comentario: `  ${texto(1000)}  ` })).valida).toBe(true);
    expect(validarConclusao(entrada({ comentario: '   ' }))).toMatchObject({ valida: true, registro: { comentario: null } });
  });

  it('data: hoje e hoje - 60 passam; amanhã e hoje - 61 não', () => {
    expect(validarConclusao(entrada({ data: HOJE })).valida).toBe(true);
    expect(validarConclusao(entrada({ data: '2026-08-29' })).valida).toBe(true);
    expect(validarConclusao(entrada({ data: '2026-10-29' }))).toMatchObject({ valida: false, problemas: { data: expect.any(String) } });
    expect(validarConclusao(entrada({ data: '2026-08-28' }))).toMatchObject({ valida: false, problemas: { data: expect.any(String) } });
  });

  it('resultado incoerente (ausente ou fora de COMPLETA/PARCIAL) é problema do campo', () => {
    for (const resultado of [null, undefined, '', 'completa', 'TUDO']) {
      expect(validarConclusao(entrada({ resultado }))).toMatchObject({ valida: false, problemas: { resultado: expect.any(String) } });
    }
    expect(validarConclusao(entrada({ resultado: 'PARCIAL' })).valida).toBe(true);
  });

  it('junta os problemas de vários campos', () => {
    const r = validarConclusao(entrada({ data: '2026-11-01', resultado: null, duracaoSegundos: 5, comentario: 'a'.repeat(1001) }));
    expect(r.valida).toBe(false);
    if (!r.valida) expect(Object.keys(r.problemas).sort()).toEqual(['comentario', 'data', 'duracao', 'resultado']);
  });
});


describe('duração = agora − início, com relógio simulado (D1: nunca contador)', () => {
  const inicio = '2026-11-30T13:00:00.000Z'; // 10:00 em Brasília
  const em = (segundos: number) => new Date(Date.parse(inicio) + segundos * 1000);

  it('logo depois de começar', () => {
    expect(duracaoDoTreino(inicio, em(5))).toBe(5);
  });

  it('app em segundo plano por 30 min e reaberto: o valor sai do relógio, não do que a tela contou', () => {
    expect(duracaoDoTreino(inicio, em(30 * 60))).toBe(1800);
    // Reaberto horas depois, a mesma conta (nenhum estado de contador entra nela).
    expect(duracaoDoTreino(inicio, em(2 * 3600))).toBe(7200);
  });

  it('virada de dia: começou 23:50 (Brasília) e agora é 00:10, são 20 min', () => {
    expect(duracaoDoTreino('2026-12-01T02:50:00.000Z', new Date('2026-12-01T03:10:00.000Z'))).toBe(1200);
  });

  it('início a mais de 6 h e relógio para trás não viram duração', () => {
    expect(duracaoDoTreino(inicio, em(6 * 3600 + 1))).toBeNull();
    expect(duracaoDoTreino(inicio, em(-30))).toBeNull();
  });
});

describe('inicioDoTreinoValido (D2: espelha o servidor)', () => {
  const agora = new Date('2026-11-30T17:00:00.000Z'); // 14:00 em Brasília

  it('aceita um início de hoje, da data do treino, no passado', () => {
    expect(inicioDoTreinoValido('2026-11-30T13:00:00.000Z', '2026-11-30', agora)).toBe(true);
  });

  it('aceita a véspera da data (o treino que atravessa a meia-noite) e recusa dois dias antes', () => {
    expect(inicioDoTreinoValido('2026-11-30T02:30:00.000Z', '2026-11-30', agora)).toBe(true); // 29/11 23:30 em Brasília
    expect(inicioDoTreinoValido('2026-11-29T02:30:00.000Z', '2026-11-30', agora)).toBe(false); // 28/11 23:30
  });

  it('o dia é o de Brasília, não o UTC nem o do aparelho: 30/11 01:00Z ainda é 29/11 em Brasília', () => {
    expect(inicioDoTreinoValido('2026-11-30T01:00:00.000Z', '2026-11-29', agora)).toBe(true);
    expect(inicioDoTreinoValido('2026-11-30T03:00:00.000Z', '2026-11-29', agora)).toBe(false); // já é 30/11 às 00:00 em Brasília
  });

  it('futuro: até 5 min à frente passa (relógios diferentes), 6 min não', () => {
    expect(inicioDoTreinoValido('2026-11-30T17:04:00.000Z', '2026-11-30', agora)).toBe(true);
    expect(inicioDoTreinoValido('2026-11-30T17:06:00.000Z', '2026-11-30', agora)).toBe(false);
  });

  it('texto que não é instante não passa', () => {
    expect(inicioDoTreinoValido('ontem', '2026-11-30', agora)).toBe(false);
    expect(inicioDoTreinoValido('', '2026-11-30', agora)).toBe(false);
  });
});

describe('nome, esforço e início na conclusão (D2, D4)', () => {
  const agora = new Date('2026-10-28T15:00:00.000Z');
  const completa = (extra: Partial<Parameters<typeof validarConclusao>[0]> = {}) => validarConclusao(entrada({ agora, ...extra }));

  it('nome em branco vira nulo, é cortado nas pontas e perde o caractere nulo', () => {
    expect(normalizarNome('  Peito e tríceps ')).toBe('Peito e tríceps');
    expect(normalizarNome('   ')).toBeNull();
    expect(normalizarNome(null)).toBeNull();
    expect(normalizarNome('A\u0000B')).toBe('AB');
    expect(completa({ nome: '  ' })).toMatchObject({ valida: true, registro: { nome: null } });
  });

  it('nome: 120 passa, 121 não', () => {
    expect(completa({ nome: 'n'.repeat(NOME_MAXIMO) }).valida).toBe(true);
    expect(completa({ nome: 'n'.repeat(NOME_MAXIMO + 1) })).toMatchObject({ valida: false, problemas: { nome: expect.stringContaining('120') } });
  });

  it('esforço: inteiro de 0 a 10 ou nulo', () => {
    for (const ok of [0, 1, 7, 10, null]) expect(esforcoValido(ok)).toBe(true);
    for (const ruim of [-1, 11, 5.5, Number.NaN]) expect(esforcoValido(ruim)).toBe(false);
    expect(completa({ esforco: 0 })).toMatchObject({ valida: true, registro: { esforco: 0 } });
    expect(completa({ esforco: 11 })).toMatchObject({ valida: false, problemas: { esforco: expect.any(String) } });
    expect(completa({})).toMatchObject({ valida: true, registro: { esforco: null, nome: null, inicioEm: null } });
  });

  it('início: vai no registro quando é aceito e trava quando não é', () => {
    const inicioEm = '2026-10-28T12:00:00.000Z';
    expect(completa({ inicioEm })).toMatchObject({ valida: true, registro: { inicioEm } });
    expect(completa({ inicioEm: '2026-10-28T15:30:00.000Z' })).toMatchObject({ valida: false, problemas: { inicio: expect.any(String) } });
    expect(completa({ inicioEm: '2026-10-26T12:00:00.000Z' })).toMatchObject({ valida: false, problemas: { inicio: expect.any(String) } });
  });
});
