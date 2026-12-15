import type { MesDeNumeros } from '../api/tipos';
import { alunosELimite, DEFINICOES_DOS_NUMEROS, mesesSemDadoNoInicio, REGRA_ALUNOS_ATIVOS, REGRA_ATUALIZACOES, REGRA_DA_EQUIPE, REGRA_DA_EQUIPE_ATUALIZACOES, TERMOS_DA_EQUIPE, TERMOS_DOS_MESES, baseDoPercentualNoPrazo, contagemParaTela, linhasDaEquipe, MARCA_PARCIAL, mesAtual, motivoSemAtualizacoes, paraRevisarDaEquipe, percentualNoPrazo, resumoDasAtualizacoes, rotuloDoMes, rotuloDoMesCompleto, SEM_RESPONSAVEL, textoDoResumo, totalDoMes } from './numeros';

const mes = (m: string, extra: Partial<MesDeNumeros> = {}): MesDeNumeros => ({
  mes: m, parcial: false, alunosAtivos: 10, atualizacoesNoPrazo: 4, atualizacoesAtrasadas: 1, ...extra,
});

describe('contagemParaTela', () => {
  it('nulo é "—", zero é 0: sem dado nunca vira zero', () => {
    expect(contagemParaTela(null)).toBe('—');
    expect(contagemParaTela(undefined)).toBe('—');
    expect(contagemParaTela(0)).toBe('0');
    expect(contagemParaTela(12)).toBe('12');
    expect(contagemParaTela(2145)).toBe('2.145');
  });
  it('o que não é número finito é sem dado', () => {
    expect(contagemParaTela(Number.NaN)).toBe('—');
    expect(contagemParaTela(Number.POSITIVE_INFINITY)).toBe('—');
    expect(contagemParaTela('7' as unknown as number)).toBe('—');
  });
});

describe('rótulos do mês', () => {
  it('2026-05 vira mai/2026, todos os doze meses', () => {
    expect(rotuloDoMes('2026-05')).toBe('mai/2026');
    expect(rotuloDoMes('2026-01')).toBe('jan/2026');
    expect(rotuloDoMes('2025-12')).toBe('dez/2025');
  });
  it('mês malformado é "—"', () => {
    for (const ruim of ['', '2026', '2026-13', '2026-00', 'maio', null, undefined]) expect(rotuloDoMes(ruim)).toBe('—');
  });
  it('o parcial leva "até hoje"; o fechado não', () => {
    expect(rotuloDoMesCompleto(mes('2026-10', { parcial: true }))).toBe(`out/2026 (${MARCA_PARCIAL})`);
    expect(rotuloDoMesCompleto(mes('2026-09'))).toBe('set/2026');
  });
});

describe('totalDoMes', () => {
  it('soma no prazo e atrasadas', () => {
    expect(totalDoMes(mes('2026-05'))).toBe(5);
    expect(totalDoMes(mes('2026-05', { atualizacoesNoPrazo: 0, atualizacoesAtrasadas: 0 }))).toBe(0);
  });
  it('um lado sem dado não vira total (nulo ≠ zero)', () => {
    expect(totalDoMes(mes('2026-05', { atualizacoesAtrasadas: null }))).toBeNull();
    expect(totalDoMes(mes('2026-05', { atualizacoesNoPrazo: null }))).toBeNull();
    expect(totalDoMes(mes('2026-05', { atualizacoesNoPrazo: null, atualizacoesAtrasadas: null }))).toBeNull();
  });
});

describe('resumoDasAtualizacoes', () => {
  const fechados = [mes('2026-05'), mes('2026-06', { atualizacoesNoPrazo: 6, atualizacoesAtrasadas: 0 }), mes('2026-07', { atualizacoesNoPrazo: 3, atualizacoesAtrasadas: 2 })];

  it('soma só os meses fechados; o parcial fica de fora', () => {
    const r = resumoDasAtualizacoes([...fechados, mes('2026-08', { parcial: true, atualizacoesNoPrazo: 99, atualizacoesAtrasadas: 99 })]);
    expect(r).toEqual({ meses: 3, noPrazo: 13, atrasadas: 3, total: 16 });
  });
  it('mês fechado com buraco: sem resumo, nunca soma parcial', () => {
    expect(resumoDasAtualizacoes([...fechados, mes('2026-08', { atualizacoesAtrasadas: null })])).toBeNull();
    expect(resumoDasAtualizacoes([mes('2026-04', { atualizacoesNoPrazo: null }), ...fechados])).toBeNull();
  });
  it('buraco só no mês corrente não impede o resumo dos fechados', () => {
    const r = resumoDasAtualizacoes([...fechados, mes('2026-08', { parcial: true, atualizacoesNoPrazo: null, atualizacoesAtrasadas: null })]);
    expect(r?.total).toBe(16);
  });
  it('zeros que a API mandou contam; sem mês fechado ou lista vazia, nada', () => {
    expect(resumoDasAtualizacoes([mes('2026-05', { atualizacoesNoPrazo: 0, atualizacoesAtrasadas: 0 })])).toEqual({ meses: 1, noPrazo: 0, atrasadas: 0, total: 0 });
    expect(resumoDasAtualizacoes([])).toBeNull();
    expect(resumoDasAtualizacoes([mes('2026-08', { parcial: true })])).toBeNull();
  });
});

describe('textoDoResumo', () => {
  it('plural e singular', () => {
    expect(textoDoResumo({ meses: 5, noPrazo: 17, atrasadas: 3, total: 20 })).toBe('Nos 5 meses fechados: 20 atualizações (17 no prazo, 3 atrasadas).');
    expect(textoDoResumo({ meses: 1, noPrazo: 0, atrasadas: 1, total: 1 })).toBe('No mês fechado: 1 atualização (0 no prazo, 1 atrasada).');
  });
});

describe('tabela da equipe', () => {
  const equipe = [
    { usuarioId: 'u1', nome: 'Ana Fictícia', alunosAtivos: 12, limiteDeAlunos: 30, atualizacoesAtrasadas: 2, atualizacoesParaRevisar: 0 },
    { usuarioId: 'u2', nome: 'Bia Exemplo', alunosAtivos: 5, limiteDeAlunos: null, atualizacoesAtrasadas: null, atualizacoesParaRevisar: null },
  ];
  it('sem a equipe (sem EQUIPE_LER) não há tabela: nulo, não lista vazia', () => {
    expect(linhasDaEquipe({ equipe: null, semResponsavel: null })).toBeNull();
    expect(linhasDaEquipe({ equipe: undefined as unknown as null, semResponsavel: null })).toBeNull();
    expect(linhasDaEquipe(null)).toBeNull();
  });
  it('membros na ordem da API e "Sem responsável" por último, sem limite', () => {
    const linhas = linhasDaEquipe({ equipe, semResponsavel: { alunosAtivos: 3, atualizacoesAtrasadas: 1, atualizacoesParaRevisar: 4 } });
    expect(linhas?.map((l) => l.nome)).toEqual(['Ana Fictícia', 'Bia Exemplo', SEM_RESPONSAVEL]);
    expect(linhas?.[2]).toEqual({ chave: 'sem-responsavel', nome: SEM_RESPONSAVEL, alunosAtivos: 3, limite: undefined, atrasadas: 1, paraRevisar: 4 });
    expect(linhas?.[1].limite).toBeNull();
  });
  it('alunos / limite: sem limite é "sem limite", nunca "—"; "Sem responsável" só o número', () => {
    expect(alunosELimite({ alunosAtivos: 12, limite: 30 })).toBe('12 / 30');
    expect(alunosELimite({ alunosAtivos: 31, limite: 30 })).toBe('31 / 30');
    expect(alunosELimite({ alunosAtivos: 0, limite: 0 })).toBe('0 / 0');
    expect(alunosELimite({ alunosAtivos: 5, limite: null })).toBe('5 / sem limite');
    // números (19/11): "Sem responsável" não tem limite e mostra "—" depois da barra, alinhado com as outras linhas.
    expect(alunosELimite({ alunosAtivos: 3, limite: undefined })).toBe('3 / —');
    expect(alunosELimite({ alunosAtivos: 0, limite: undefined })).toBe('0 / —');
  });
});

// números (19/11): indicadores do topo, só com o que a tela já mostra.
describe('indicadores do topo', () => {
  const mes = (parcial: boolean, noPrazo: number | null, atrasadas: number | null): MesDeNumeros =>
    ({ mes: '2026-11', parcial, alunosAtivos: 10, atualizacoesNoPrazo: noPrazo, atualizacoesAtrasadas: atrasadas });

  it('mesAtual é o parcial, não o último da lista', () => {
    const atual = mes(true, 1, 1);
    expect(mesAtual([atual, mes(false, 2, 2)])).toBe(atual);
    expect(mesAtual([mes(false, 2, 2)])).toBeNull();
    expect(mesAtual([])).toBeNull();
  });

  it('percentualNoPrazo: no prazo sobre o total; sem base ou com buraco, null', () => {
    expect(percentualNoPrazo(mes(true, 3, 1))).toBe(75);
    expect(percentualNoPrazo(mes(true, 2, 1))).toBeCloseTo(66.667, 2);
    expect(percentualNoPrazo(mes(true, 0, 4))).toBe(0);
    expect(percentualNoPrazo(mes(true, 0, 0))).toBeNull();
    expect(percentualNoPrazo(mes(true, null, 1))).toBeNull();
    expect(percentualNoPrazo(mes(true, 1, null))).toBeNull();
  });

  it('baseDoPercentualNoPrazo diz a base ao lado do percentual', () => {
    expect(baseDoPercentualNoPrazo(mes(true, 3, 1))).toBe('3 de 4 atualizações');
    expect(baseDoPercentualNoPrazo(mes(true, 1, 0))).toBe('1 de 1 atualização');
    expect(baseDoPercentualNoPrazo(mes(true, 1000, 200))).toBe('1.000 de 1.200 atualizações');
    expect(baseDoPercentualNoPrazo(mes(true, 0, 0))).toBeNull();
    expect(baseDoPercentualNoPrazo(mes(true, null, 2))).toBeNull();
  });

  it('paraRevisarDaEquipe soma a coluna; sem equipe ou com nulo, null', () => {
    expect(paraRevisarDaEquipe([{ paraRevisar: 5 }, { paraRevisar: 0 }, { paraRevisar: 1 }])).toBe(6);
    expect(paraRevisarDaEquipe([{ paraRevisar: 0 }])).toBe(0);
    expect(paraRevisarDaEquipe([{ paraRevisar: 5 }, { paraRevisar: null }])).toBeNull();
    expect(paraRevisarDaEquipe(null)).toBeNull();
    expect(paraRevisarDaEquipe([])).toBeNull();
  });
});

// 01/12: a API manda as duas contagens nulas no mês sem atualização contável (e sem permissão), nunca 0 e 0; o cartão
// precisa dizer por quê, não só "Sem dados".
describe('motivoSemAtualizacoes', () => {
  const vazio = { atualizacoesNoPrazo: null, atualizacoesAtrasadas: null };
  it('mês corrente sem atualização contável: nenhuma enviada nem vencida até hoje', () => {
    expect(motivoSemAtualizacoes(mes('2026-12', { parcial: true, ...vazio }), true)).toBe('Nenhuma atualização enviada ou vencida até hoje');
  });
  it('sem ATUALIZACAO_LER e ALUNO_SENSIVEL_LER a API também manda nulo: o motivo é a permissão', () => {
    expect(motivoSemAtualizacoes(mes('2026-12', { parcial: true, ...vazio }), false)).toBe('Sem permissão para ver atualizações');
  });
  it('zero e zero (se vier) continua "Nenhuma atualização no mês"; com número, sem motivo', () => {
    expect(motivoSemAtualizacoes(mes('2026-12', { parcial: true, atualizacoesNoPrazo: 0, atualizacoesAtrasadas: 0 }), true)).toBe('Nenhuma atualização no mês');
    expect(motivoSemAtualizacoes(mes('2026-11', { atualizacoesNoPrazo: 0, atualizacoesAtrasadas: 5 }), true)).toBeUndefined();
  });
});

describe('definições do "Como contamos" (14/12)', () => {
  it('as frases de sempre, palavra por palavra, montadas dos itens do glossário', () => {
    expect(REGRA_ALUNOS_ATIVOS).toBe('Alunos ativos no fim do mês: quem já estava cadastrado e não tinha sido inativado até o último dia do mês.');
    expect(REGRA_ATUALIZACOES).toBe('Atualização no prazo: enviada até a data limite. Atrasada: enviada depois dela ou ainda não enviada com a data já vencida.');
    expect(REGRA_DA_EQUIPE).toBe('Equipe: situação de hoje. Alunos ativos de cada membro como responsável, com o limite ao lado; '
      + '"Sem responsável" junta quem não tem responsável ou tem um que não é mais membro ativo.');
    expect(REGRA_DA_EQUIPE_ATUALIZACOES).toBe('Na equipe, atrasadas: ainda não enviadas, com a data limite vencida, nos últimos 6 meses. '
      + 'Para revisar: enviadas e ainda não revisadas, de qualquer data.');
  });
  it('todo termo está nos meses ou na equipe, uma vez só', () => {
    expect([...TERMOS_DOS_MESES, ...TERMOS_DA_EQUIPE].sort()).toEqual(DEFINICOES_DOS_NUMEROS.map((d) => d.termo).sort());
  });
});

describe('mesesSemDadoNoInicio', () => {
  const so = (m: string, a: number | null, p: number | null = null, t: number | null = null) => mes(m, { alunosAtivos: a, atualizacoesNoPrazo: p, atualizacoesAtrasadas: t });
  it('conta só os meses antes do primeiro com algum número', () => {
    expect(mesesSemDadoNoInicio([so('2026-07', null), so('2026-08', null), so('2026-09', null), so('2026-10', 3), so('2026-11', null), so('2026-12', 4)])).toBe(3);
  });
  it('um número qualquer (zero também) já é dado; sem nenhum dado, nada se recolhe', () => {
    expect(mesesSemDadoNoInicio([so('2026-11', null, 0), so('2026-12', 1)])).toBe(0);
    expect(mesesSemDadoNoInicio([so('2026-11', null, null, null), so('2026-12', null, null, 2)])).toBe(1);
    expect(mesesSemDadoNoInicio([so('2026-11', null), so('2026-12', null)])).toBe(0);
    expect(mesesSemDadoNoInicio([])).toBe(0);
  });
});
