import type { Tarefa } from '../api/tipos';
import {
  analisarTarefa, diasDaTarefa, type FormularioDaTarefa, formularioDaTarefa, gruposDeTarefas, legendaDaTarefa, mudarHora, mudarRepeticao, resumoDaRepeticaoDaTarefa,
  resumoDoQuando, tarefasParaAvisar, tirarData, TOLERANCIA_DO_AVISO_MS,
} from './tarefas';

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

describe('a folha da tarefa', () => {
  const form = (extra: Partial<FormularioDaTarefa> = {}): FormularioDaTarefa => ({ ...formularioDaTarefa(null), titulo: 'Ligar', ...extra });
  const erros = (extra: Partial<FormularioDaTarefa>) => analisarTarefa(form(extra), HOJE).erros;

  it('só o título basta', () => {
    expect(analisarTarefa(form({ titulo: '  Ligar ' }), HOJE).dados).toEqual({
      titulo: 'Ligar', observacao: null, data: null, hora: null, repeticao: 'NUNCA', diasDaSemana: [], alunoId: null, inscricaoId: null,
    });
  });

  it('abrir e salvar sem mexer devolve a mesma tarefa, com a pessoa', () => {
    const t = tarefa('a', {
      data: '2027-01-08', hora: '09:30', observacao: 'Levar o contrato', repeticao: 'SEMANAL', diasDaSemana: ['MONDAY', 'FRIDAY'],
      pessoa: { tipo: 'INTERESSADO', id: 'i1', nome: 'Marina' },
    });
    expect(analisarTarefa(formularioDaTarefa(t), HOJE).dados).toEqual({
      titulo: t.titulo, observacao: t.observacao, data: t.data, hora: t.hora, repeticao: 'SEMANAL', diasDaSemana: ['MONDAY', 'FRIDAY'],
      alunoId: null, inscricaoId: 'i1',
    });
  });

  it('pessoa sem acesso vai nula, para a API manter o vínculo', () => {
    const { dados } = analisarTarefa(form({ pessoa: { tipo: 'ALUNO', id: null, nome: null } }), HOJE);
    expect(dados).toMatchObject({ alunoId: null, inscricaoId: null });
  });

  it('diz o que falta em cada campo', () => {
    expect(erros({ titulo: ' ' })).toEqual({ titulo: 'Escreva o que precisa ser feito.' });
    expect(erros({ titulo: 'a'.repeat(201) })).toHaveProperty('titulo');
    expect(erros({ observacao: 'a'.repeat(2001) })).toHaveProperty('observacao');
    expect(erros({ data: '08/01' })).toEqual({ data: 'Complete a data: DD/MM/AAAA.' });
    expect(erros({ data: '31/02/2027' })).toEqual({ data: 'Data inválida.' });
    expect(erros({ data: '08/01/2027', hora: '18:' })).toHaveProperty('hora');
    expect(erros({ hora: '18:00' })).toEqual({ hora: 'Escolha o dia para marcar a hora.' });
    expect(erros({ repeticao: 'DIARIA' })).toEqual({ repeticao: 'Escolha o dia para repetir.' });
    expect(erros({ data: '08/01/2027', repeticao: 'SEMANAL', dias: [] })).toHaveProperty('diasDaSemana');
  });

  it('data atrasada pode ser salva', () => expect(erros({ data: '01/12/2026' })).toBeNull());

  it('hora completa sem dia é hoje; pela metade ainda não', () => {
    expect(mudarHora(form(), '18:00', HOJE)).toMatchObject({ data: '01/01/2027', hora: '18:00' });
    expect(mudarHora(form(), '18:', HOJE).data).toBe('');
    expect(mudarHora(form({ data: '08/01/2027' }), '18:00', HOJE).data).toBe('08/01/2027');
  });

  it('repetir sem dia começa hoje; o dia da semana acompanha a data até alguém escolher', () => {
    const semanal = mudarRepeticao(form(), 'SEMANAL', HOJE);
    expect(semanal.data).toBe('01/01/2027');
    expect(diasDaTarefa(semanal)).toEqual(['FRIDAY']);
    expect(diasDaTarefa({ ...semanal, data: '03/01/2027' })).toEqual(['SUNDAY']);
    expect(diasDaTarefa({ ...semanal, data: '04/01/2027', dias: ['TUESDAY'] })).toEqual(['TUESDAY']);
    expect(tirarData({ ...semanal, hora: '10:00' })).toMatchObject({ data: '', hora: '', repeticao: 'NUNCA', dias: null });
  });

  it('resume o quando e a repetição', () => {
    const quando = (data: string, hora = '') => resumoDoQuando(form({ data, hora }), HOJE);
    expect([quando('01/01/2027', '18:00'), quando('02/01/2027'), quando('31/12/2026'), quando('08/01/2027', '09:30'), quando('08/')])
      .toEqual(['Hoje, às 18:00', 'Amanhã', 'Ontem', 'Sexta-feira, 08/01/2027, às 09:30', null]);
    const repete = (extra: Partial<FormularioDaTarefa>) => resumoDaRepeticaoDaTarefa(form({ data: '08/01/2027', ...extra }));
    expect([repete({}), repete({ repeticao: 'DIARIA' }), repete({ repeticao: 'MENSAL' }), repete({ repeticao: 'SEMANAL', dias: ['WEDNESDAY', 'MONDAY'] })])
      .toEqual([null, 'Todo dia', 'Todo mês, no dia 8', 'Toda semana: Seg e Qua']);
  });
});
