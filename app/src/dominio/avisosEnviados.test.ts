import type { AvisoEnviado } from '../servicos/whatsapp';
import {
  chipsDeAvisos, opcoesDeTipo, pedidoDeAvisos, quandoDoAviso, resumoDoAviso, SEM_FILTROS_DE_AVISOS, semOFiltroDeAvisos, type FiltrosDeAvisos,
} from './avisosEnviados';

const FILTROS: FiltrosDeAvisos = {
  situacao: 'CANCELADO', tipo: 'COMPROMISSO_NOVO', aluno: { id: 'a-1', nome: 'Aluna Teste' }, periodo: { de: '2026-12-01', ate: '2026-12-29' },
};
const AVISO: AvisoEnviado = {
  id: 'x', alunoId: 'a-1', alunoNome: 'Aluna Teste', tipo: 'COMPROMISSO_NOVO', situacao: 'CANCELADO', motivo: 'Aluno sem telefone',
  criadoEm: '2026-12-29T01:30:00Z', enviadoEm: null,
};

describe('avisos enviados', () => {
  it('sem FINANCEIRO_LER o filtro de tipo só oferece os de compromisso', () => {
    expect(opcoesDeTipo(true).map((o) => o.valor)).toEqual(['', 'ANTES', 'NO_DIA', 'DEPOIS', 'COMPROMISSO_NOVO', 'COMPROMISSO_REMARCADO', 'COMPROMISSO_CANCELADO']);
    expect(opcoesDeTipo(false).map((o) => o.valor)).toEqual(['', 'COMPROMISSO_NOVO', 'COMPROMISSO_REMARCADO', 'COMPROMISSO_CANCELADO']);
  });

  it('o pedido leva só o que foi escolhido', () => {
    expect(pedidoDeAvisos(SEM_FILTROS_DE_AVISOS)).toEqual({});
    expect(pedidoDeAvisos(FILTROS)).toEqual({ situacao: 'CANCELADO', tipo: 'COMPROMISSO_NOVO', alunoId: 'a-1', de: '2026-12-01', ate: '2026-12-29' });
  });

  it('uma etiqueta por filtro, e tirar uma mantém as outras', () => {
    expect(chipsDeAvisos(SEM_FILTROS_DE_AVISOS)).toEqual([]);
    expect(chipsDeAvisos(FILTROS).map((c) => c.texto)).toEqual([
      'Aluno: Aluna Teste', 'Aviso: Compromisso marcado', 'Situação: Não enviado', expect.stringMatching(/^Período: /),
    ]);
    expect(chipsDeAvisos(semOFiltroDeAvisos(FILTROS, 'aluno')).map((c) => c.chave)).toEqual(['tipo', 'situacao', 'periodo']);
  });

  it('data e hora são as de Brasília e o resumo traz o motivo', () => {
    expect(quandoDoAviso(AVISO)).toBe('28/12/2026 22:30');
    expect(resumoDoAviso(AVISO)).toBe('Compromisso marcado, 28/12/2026 22:30 · Não enviado: Aluno sem telefone');
    expect(resumoDoAviso({ ...AVISO, situacao: 'LIDO', motivo: null })).toBe('Compromisso marcado, 28/12/2026 22:30 · Lido');
  });
});
