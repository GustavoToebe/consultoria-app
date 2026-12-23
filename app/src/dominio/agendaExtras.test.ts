import { coresDaEquipe, extrasPermitidas, feriadosDoPeriodo, feriadosNacionais } from './agendaExtras';
import { agendasOcultasValidas, contagemDoAno, mesclarItens } from './agendaCalendario';

test('feriados nacionais: os fixos, a Sexta-feira Santa e a Consciência Negra desde 2024', () => {
  expect(feriadosNacionais(2026).map((f) => f.data)).toEqual(['2026-01-01', '2026-04-03', '2026-04-21', '2026-05-01', '2026-09-07',
    '2026-10-12', '2026-11-02', '2026-11-15', '2026-11-20', '2026-12-25']);
  expect(feriadosNacionais(2025).find((f) => f.nome === 'Sexta-feira Santa')?.data).toBe('2025-04-18');
  expect(feriadosNacionais(2023).some((f) => f.data === '2023-11-20')).toBe(false);
  expect(feriadosDoPeriodo('2026-12-20', '2027-01-05').map((f) => f.data)).toEqual(['2026-12-25', '2027-01-01']);
});

test('extras seguem a permissão', () => {
  expect(extrasPermitidas(() => false).map((a) => a.chave)).toEqual(['extra:feriados']);
  expect(extrasPermitidas((p) => p === 'ALUNO_LER').map((a) => a.chave)).toEqual(['extra:aniversarios', 'extra:feriados']);
});

test('extras viram itens de dia inteiro, contam no Ano e a cor por pessoa esconde quem a legenda desmarca', () => {
  const extra = { tipo: 'COBRANCA' as const, data: '2026-12-10', alunoId: 'a1', nome: 'Ana Fictícia', valorCentavos: 100 };
  const itens = mesclarItens({ extras: [extra, extra] });
  expect(itens.map((i) => [i.titulo, i.diaInteiro, i.agendaId])).toEqual([['Cobrança: Ana Fictícia', true, 'extra:cobrancas'], ['Cobrança: Ana Fictícia', true, 'extra:cobrancas']]);
  expect(new Set(itens.map((i) => i.chave)).size).toBe(2);
  expect(contagemDoAno([], [], { ocultas: [], semEventos: false }, [extra]).get('2026-12-10')).toMatchObject({ extras: 1, total: 1 });

  const compromisso = { id: 'c1', responsavelId: 'm2', responsavelNome: 'Bia Fictícia', inicio: '2026-12-10T12:00:00Z', fim: '2026-12-10T13:00:00Z', participantes: [], cancelado: false } as never;
  const cores = coresDaEquipe(['m1', 'm2']);
  expect(mesclarItens({ compromissos: [compromisso], coresDosResponsaveis: cores })[0]).toMatchObject({ cor: 'TERRA', doResponsavel: 'Bia Fictícia' });
  expect(mesclarItens({ compromissos: [compromisso], coresDosResponsaveis: cores, ocultas: ['membro:m2'] })).toEqual([]);
  // Sem a visão da equipe, o que se desmarcou nela não esconde nada.
  expect(mesclarItens({ compromissos: [compromisso], ocultas: ['membro:m2'] })).toHaveLength(1);
  expect(agendasOcultasValidas(['membro:m2', 'apagada'], [])).toEqual(['membro:m2']);
});
