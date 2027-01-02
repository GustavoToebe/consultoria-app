import type { Tarefa } from '../api/tipos';
import { gruposDeTarefas, legendaDaTarefa, tarefasParaAvisar, TOLERANCIA_DO_AVISO_MS } from './tarefas';

// 01/01/2027 é sexta.
const HOJE = '2027-01-01';

const tarefa = (id: string, extra: Partial<Tarefa> = {}): Tarefa => ({
  id, titulo: `Tarefa ${id}`, observacao: null, data: null, hora: null, repeticao: 'NUNCA', diasDaSemana: [],
  pessoa: null, concluidaEm: null, versao: 0, ...extra,
});

const ids = (lista: Tarefa[]) => lista.map((t) => t.id);

describe('gruposDeTarefas', () => {
  it('separa por dia; a de hoje com a hora já passada segue em Hoje', () => {
    const g = gruposDeTarefas([
      tarefa('sem'),
      tarefa('depois', { data: '2027-01-08' }),
      tarefa('hojeTarde', { data: HOJE, hora: '18:00' }),
      tarefa('hojeSemHora', { data: HOJE }),
      tarefa('hojeCedo', { data: HOJE, hora: '07:00' }),
      tarefa('ontem', { data: '2026-12-31' }),
      tarefa('feita', { data: '2026-12-01', concluidaEm: '2026-12-30T10:00:00Z' }),
      tarefa('feitaAgora', { concluidaEm: '2027-01-01T10:00:00Z' }),
    ], HOJE);

    expect(ids(g.atrasadas)).toEqual(['ontem']);
    expect(ids(g.hoje)).toEqual(['hojeCedo', 'hojeTarde', 'hojeSemHora']);
    expect(ids(g.depois)).toEqual(['depois']);
    expect(ids(g.semData)).toEqual(['sem']);
    expect(ids(g.concluidas)).toEqual(['feitaAgora', 'feita']);
  });

  it('lista vazia dá grupos vazios', () => {
    expect(gruposDeTarefas([], HOJE)).toEqual({ atrasadas: [], hoje: [], depois: [], semData: [], concluidas: [] });
  });
});

describe('legendaDaTarefa', () => {
  const lucas = { tipo: 'ALUNO' as const, id: 'a1', nome: 'Lucas' };

  it('junta a pessoa e o quando', () => {
    expect(legendaDaTarefa(tarefa('1', { pessoa: lucas, data: HOJE, hora: '18:00' }), HOJE)).toBe('Lucas · 18:00');
    expect(legendaDaTarefa(tarefa('2', { pessoa: lucas, data: HOJE }), HOJE)).toBe('Lucas · hoje');
    expect(legendaDaTarefa(tarefa('3', { data: '2026-12-31' }), HOJE)).toBe('ontem');
    expect(legendaDaTarefa(tarefa('4', { data: '2027-01-02' }), HOJE)).toBe('amanhã');
    expect(legendaDaTarefa(tarefa('5', { data: '2027-01-07', hora: '09:30' }), HOJE)).toBe('quinta · 09:30');
    expect(legendaDaTarefa(tarefa('6', { data: '2027-01-08' }), HOJE)).toBe('08/01');
    expect(legendaDaTarefa(tarefa('7', { data: '2026-12-20' }), HOJE)).toBe('20/12');
    expect(legendaDaTarefa(tarefa('8'), HOJE)).toBe('');
  });

  it('sem acesso à pessoa diz só o tipo', () => {
    expect(legendaDaTarefa(tarefa('1', { pessoa: { tipo: 'INTERESSADO', id: null, nome: null }, data: '2026-12-31' }), HOJE))
      .toBe('Interessado · ontem');
    expect(legendaDaTarefa(tarefa('2', { pessoa: { tipo: 'ALUNO', id: null, nome: null } }), HOJE)).toBe('Aluno');
  });
});

describe('tarefasParaAvisar', () => {
  // 18:00 de Brasília = 21:00 UTC.
  const hora = Date.parse('2027-01-01T21:00:00Z');
  const alvo = tarefa('1', { data: HOJE, hora: '18:00' });
  const avisar = (agora: number, abertoEm = hora - 3_600_000, avisadas = new Set<string>(), t = alvo) =>
    tarefasParaAvisar([t], { agora, abertoEm, avisadas }).map((a) => a.chave);

  it('avisa quando o horário de Brasília chega, e uma vez só', () => {
    expect(avisar(hora - 1_000)).toEqual([]);
    expect(avisar(hora)).toEqual(['tarefa:1:2027-01-01T18:00']);
    expect(avisar(hora + 30_000, undefined, new Set(['tarefa:1:2027-01-01T18:00']))).toEqual([]);
  });

  it('não avisa atrasado: programa aberto depois da hora ou PC suspenso', () => {
    expect(avisar(hora + 60_000, hora + 30_000)).toEqual([]);
    expect(avisar(hora + TOLERANCIA_DO_AVISO_MS + 1)).toEqual([]);
    expect(avisar(hora + TOLERANCIA_DO_AVISO_MS)).toHaveLength(1);
  });

  it('sem hora ou concluída não avisa', () => {
    expect(avisar(hora, undefined, undefined, tarefa('2', { data: HOJE }))).toEqual([]);
    expect(avisar(hora, undefined, undefined, { ...alvo, concluidaEm: '2027-01-01T20:00:00Z' })).toEqual([]);
  });
});
