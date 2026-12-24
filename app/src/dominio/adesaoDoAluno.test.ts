import { adesaoDoAluno } from './adesaoDoAluno';
import { dia, feitosDe, relatorio, sessao, setePorNove, trecho } from './relatorioDoAluno.apoioTeste';

const HOJE = '2026-12-22';

describe('adesão do aluno', () => {
  it('7 de 9 previstos, com o feito em outro dia da mesma semana valendo', () => {
    const a = adesaoDoAluno(setePorNove(), HOJE);
    expect(a).toMatchObject({ previstas: 9, cumpridas: 7, extras: 0, realizadas: 7, porDia: 9, porVezes: 0 });
    expect(a.taxa).toBeCloseTo(7 / 9);
    expect(a.semanas.map((s) => [s.previstas, s.cumpridas])).toEqual([[3, 3], [3, 2], [3, 2]]);
    expect(a.faltas.map((f) => [f.data, f.nome])).toEqual([['2026-11-13', 'Treino C'], ['2026-11-20', 'Treino C']]);
  });

  it('plano trocado no meio da semana: cada data segue a versão que valia nela', () => {
    const a = adesaoDoAluno(relatorio({
      ate: '2026-11-15',
      programacao: [
        trecho('2026-11-02', '2026-11-10', [sessao('a', 'Treino A', 1), sessao('b', 'Treino B', 4)]),
        trecho('2026-11-11', '2026-11-15', [sessao('n', 'Novo', 5)]),
      ],
      dias: [dia('2026-11-02', 'a'), dia('2026-11-09', 'a'), dia('2026-11-13', 'n')],
    }), HOJE);
    // 02 (A), 05 (B), 09 (A) e 13 (Novo): a quinta 12 já é do plano novo, que não tem treino nela.
    expect(a).toMatchObject({ previstas: 4, cumpridas: 3, extras: 0 });
  });

  it('dia sem plano não tem previsto, e o feito nele fica fora da conta', () => {
    const a = adesaoDoAluno(relatorio({
      programacao: [trecho('2026-11-09', '2026-11-15', [sessao('a', 'Treino A', 1)])],
      dias: [dia('2026-11-03', 'velho'), dia('2026-11-09', 'a')],
    }), HOJE);
    expect(a).toMatchObject({ previstas: 1, cumpridas: 1, extras: 0, foraDaConta: 1, realizadas: 2 });
    expect(a.semanas[0]).toMatchObject({ previstas: null, motivo: 'SEM_PLANO' });
    expect(a.semPlano).toEqual([{ de: '2026-11-02', ate: '2026-11-08' }, { de: '2026-11-16', ate: '2026-11-22' }]);
  });

  it('sem previsto não divide por zero e diz o motivo', () => {
    expect(adesaoDoAluno(relatorio(), HOJE)).toMatchObject({ taxa: null, motivo: 'SEM_PLANO', previstas: 0 });
    expect(adesaoDoAluno(relatorio({ programacao: null, pausas: null }), HOJE)).toMatchObject({ taxa: null, motivo: 'SEM_PERMISSAO', semPlano: [] });
    const semDia = relatorio({ programacao: [trecho('2026-11-02', '2026-11-22', [sessao('a', 'A', 1), sessao('b', 'B', null)])], dias: [dia('2026-11-02', 'a')] });
    expect(adesaoDoAluno(semDia, HOJE)).toMatchObject({ taxa: null, motivo: 'SEM_DIA_NEM_VEZES', foraDaConta: 1 });
  });

  it('treino a mais é extra e não aumenta a adesão', () => {
    const r = setePorNove();
    const a = adesaoDoAluno({ ...r, feitos: [...r.feitos, ...feitosDe([dia('2026-11-03', 'a'), dia('2026-11-04', 'avulso')])] }, HOJE);
    expect(a).toMatchObject({ previstas: 9, cumpridas: 7, extras: 2, realizadas: 9 });
  });

  it('vezes na semana conta só em semana inteira e terminada', () => {
    const programacao = [trecho('2026-11-02', '2026-11-29', [sessao('a', 'Livre', null, 3)])];
    const r = relatorio({ de: '2026-11-04', ate: '2026-11-22', programacao, dias: [dia('2026-11-05', 'a'), dia('2026-11-09', 'a'), dia('2026-11-10', 'a'), dia('2026-11-17', 'a')] });
    const a = adesaoDoAluno(r, HOJE);
    expect(a).toMatchObject({ previstas: 6, cumpridas: 3, foraDaConta: 1, porVezes: 6 });
    expect(a.semanasIncompletas).toEqual([{ de: '2026-11-04', ate: '2026-11-08' }]);
    expect(a.faltas).toEqual([
      { semana: '2026-11-09', data: null, nome: 'Livre', faltaram: 1, de: 3 }, { semana: '2026-11-16', data: null, nome: 'Livre', faltaram: 2, de: 3 },
    ]);
    // A semana de hoje ainda não terminou: não vira falta.
    expect(adesaoDoAluno({ ...r, ate: '2026-11-20' }, '2026-11-20').previstas).toBe(3);
  });

  it('acesso pausado tira os dias da conta', () => {
    const a = adesaoDoAluno({ ...setePorNove(), pausas: [{ de: '2026-11-13', ate: '2026-11-20' }] }, HOJE);
    expect(a.pausados).toEqual([{ de: '2026-11-13', ate: '2026-11-20' }]);
    expect(a).toMatchObject({ previstas: 5, cumpridas: 5 });
  });

  it('o treino de hoje só entra depois de feito', () => {
    const r = relatorio({ ate: '2026-11-04', programacao: [trecho('2026-11-02', '2026-11-08', [sessao('a', 'A', 1), sessao('b', 'B', 3)])], dias: [dia('2026-11-02', 'a')] });
    expect(adesaoDoAluno(r, '2026-11-04')).toMatchObject({ previstas: 1, cumpridas: 1 });
    expect(adesaoDoAluno({ ...r, feitos: [...r.feitos, ...feitosDe([dia('2026-11-04', 'b')])] }, '2026-11-04')).toMatchObject({ previstas: 2, cumpridas: 2, extras: 0 });
  });

  it('treino separado por semanas alterna pelo início do plano', () => {
    const semanas = [[sessao('a1', 'A', 1)], [sessao('b1', 'B', 1), sessao('b2', 'C', 3)]];
    const a = adesaoDoAluno(relatorio({ ate: '2026-11-15', programacao: [trecho('2026-11-02', '2026-11-15', [], { semanas })] }), HOJE);
    expect(a.semanas.map((s) => s.previstas)).toEqual([1, 2]);
  });

  it('mais de uma semana sem data de início não tem base', () => {
    const semanas = [[sessao('a1', 'A', 1)], [sessao('b1', 'B', 1), sessao('b2', 'C', 3)]];
    const semInicio = (s: typeof semanas) => adesaoDoAluno(relatorio({ ate: '2026-11-15', programacao: [trecho('2026-11-02', '2026-11-15', [], { semanas: s, inicioDoPlano: null })], dias: [dia('2026-11-02', 'a1')] }), HOJE);
    expect(semInicio(semanas)).toMatchObject({ taxa: null, motivo: 'SEM_INICIO', foraDaConta: 1, semInicio: [{ de: '2026-11-02', ate: '2026-11-15' }], semDiaNemVezes: [] });
    // Uma semana só não depende do início.
    expect(semInicio([semanas[0]])).toMatchObject({ previstas: 2, cumpridas: 1 });
  });

  it('casa pela sessão executada: o mesmo treino com outro nome conta, e o nome trocado entre sessões não confunde', () => {
    const programacao = [
      trecho('2026-11-02', '2026-11-03', [sessao('a', 'Treino A', 1), sessao('b', 'Treino B', 2)]),
      // Republicado na quarta: o A virou Peito e o B passou a se chamar Treino A.
      trecho('2026-11-04', '2026-11-08', [sessao('a', 'Peito', 5), sessao('b', 'Treino A', 6)]),
    ];
    const feito = (data: string, sessaoUid: string, nome: string) => ({ data, planoVersaoId: 'v', sessaoUid, nome });
    const conta = (feitos: ReturnType<typeof feito>[]) => adesaoDoAluno(relatorio({ ate: '2026-11-08', programacao, feitos }), HOJE);
    // O aluno sem internet seguiu na versão antiga: o uid manda, o nome gravado não.
    expect(conta([feito('2026-11-02', 'a', 'Treino A'), feito('2026-11-06', 'a', 'Treino A')])).toMatchObject({ previstas: 4, cumpridas: 2, extras: 0, foraDaConta: 0 });
    expect(conta([feito('2026-11-02', 'a', 'Treino A'), feito('2026-11-06', 'a', 'Treino A')]).faltas.map((f) => [f.data, f.nome]))
      .toEqual([['2026-11-03', 'Treino B'], ['2026-11-07', 'Treino A']]);
    // Três vezes o "a" (dois previstos): sobra um extra, nunca vai para o "b" que hoje tem o nome dele.
    expect(conta([feito('2026-11-02', 'a', 'Treino A'), feito('2026-11-05', 'a', 'Treino A'), feito('2026-11-06', 'a', 'Peito')])).toMatchObject({ cumpridas: 2, extras: 1 });
  });

  it('plano replicado (uid novo) casa pelo nome', () => {
    const programacao = [trecho('2026-11-02', '2026-11-04', [sessao('a', 'Livre', null, 3)]), trecho('2026-11-05', '2026-11-08', [sessao('a2', 'Livre', null, 3)])];
    const a = adesaoDoAluno(relatorio({ ate: '2026-11-08', programacao, dias: [dia('2026-11-02', 'a'), dia('2026-11-06', 'a2')] }), HOJE);
    expect(a).toMatchObject({ previstas: 3, cumpridas: 2, extras: 0 });
  });

  it('só o que o servidor diz que é treino conta: série registrada fora de `feitos`, não', () => {
    const r = relatorio({
      ate: '2026-11-08', programacao: [trecho('2026-11-02', '2026-11-08', [sessao('a', 'A', 1), sessao('b', 'B', 2)])],
      dias: [dia('2026-11-03', 'b')], feitos: [{ data: '2026-11-02', planoVersaoId: 'v', sessaoUid: 'a', nome: 'A' }],
    });
    expect(adesaoDoAluno(r, HOJE)).toMatchObject({ previstas: 2, cumpridas: 1, realizadas: 1, extras: 0 });
  });
});
