import { faixaDoItem, podeArrastar } from './agendaArraste';
import { formularioDeEventoNovo } from './agendaEvento';
import {
  CHAVE_DO_NOVO, diaDaLinha, faixaDoFormulario, horarioDaFaixa, itemDoRascunho, nomeDoRascunho, quemRecebe, resumoDasNotificacoes, resumoDoHorario, resumoDoLocal, situacaoDoHorario,
} from './agendaLinhas';
import { formularioNovo } from './agendaPresencial';
import { linhasDosMinutos } from './antecedenciaDoLembrete';

const HOJE = '2026-12-29';
const quando = { data: '29/12/2026', hora: '09:00', duracao: '60' };

describe('a linha do horário fechada', () => {
  it('dia por extenso, curto no celular e com o ano fora do corrente', () => {
    expect(diaDaLinha(HOJE, HOJE)).toBe('Terça, 29 de dezembro');
    expect(diaDaLinha(HOJE, HOJE, true)).toBe('Ter., 29 de dez.');
    expect(diaDaLinha('2027-01-02', HOJE)).toBe('Sábado, 2 de janeiro de 2027');
    expect(diaDaLinha('2027-01-02', HOJE, true)).toBe('Sáb., 2 de jan. de 2027');
  });
  it('intervalo, dia inteiro, virada do dia e o que falta', () => {
    expect(resumoDoHorario(quando, HOJE)).toBe('Terça, 29 de dezembro · 09:00 – 10:00');
    expect(resumoDoHorario({ ...quando, diaInteiro: true }, HOJE)).toBe('Terça, 29 de dezembro · Dia inteiro');
    expect(resumoDoHorario({ ...quando, hora: '23:30' }, HOJE)).toBe('Terça, 29 de dezembro · 23:30 – 00:30, dia seguinte');
    expect(resumoDoHorario({ ...quando, duracao: '' }, HOJE)).toBe('Terça, 29 de dezembro · falta o fim');
    expect(resumoDoHorario({ ...quando, hora: '9' }, HOJE)).toBe('Terça, 29 de dezembro · falta o início');
    expect(resumoDoHorario({ ...quando, data: '' }, HOJE)).toBe('Falta a data · 09:00 – 10:00');
  });
});

describe('as outras linhas', () => {
  it('notificações: uma, várias, nenhuma e o número que falta', () => {
    expect(resumoDasNotificacoes(linhasDosMinutos([30]))).toBe('30 minutos antes');
    expect(resumoDasNotificacoes(linhasDosMinutos([30, 60, 1440]))).toBe('30 minutos, 1 hora e 1 dia antes');
    expect(resumoDasNotificacoes([])).toBeNull();
    expect(resumoDasNotificacoes([{ id: 'n1', valor: '', unidade: 'HORAS' }])).toBe('Informe a antecedência');
  });
  it('quem recebe segue os alunos e o responsável', () => {
    expect(quemRecebe(1, true)).toBe('Para o aluno e para você');
    expect(quemRecebe(3, true)).toBe('Para os alunos e para você');
    expect(quemRecebe(0, false)).toBe('Para o aluno e para o responsável');
  });
  it('local e link', () => {
    expect(resumoDoLocal(' ', '')).toBeNull();
    expect(resumoDoLocal('Academia')).toEqual({ valor: 'Academia', detalhe: null });
    expect(resumoDoLocal('Academia', 'https://exemplo.com/a')).toEqual({ valor: 'Academia', detalhe: 'Com link da chamada' });
    expect(resumoDoLocal('', 'https://exemplo.com/a')).toEqual({ valor: 'Link da chamada', detalhe: 'exemplo.com/a' });
  });
});

describe('o novo item na grade', () => {
  it('a faixa vai e volta do formulário; incompleto ou dia inteiro não tem faixa', () => {
    const faixa = faixaDoFormulario(quando);
    expect(faixa).toEqual({ data: HOJE, inicio: 540, fim: 600 });
    expect(horarioDaFaixa(faixa!)).toEqual({ hora: '09:00', duracao: '60' });
    expect(faixaDoFormulario({ ...quando, hora: '23:30' })?.fim).toBe(1440);
    expect(faixaDoFormulario({ ...quando, duracao: '' })).toBeNull();
    expect(faixaDoFormulario({ ...quando, diaInteiro: true })).toBeNull();
  });
  it('nome enquanto falta, um aluno, vários e o título', () => {
    expect(nomeDoRascunho('compromisso', [], {}, '')).toBe('Novo compromisso');
    expect(nomeDoRascunho('compromisso', ['a1'], { a1: 'Ana' }, '')).toBe('Ana');
    expect(nomeDoRascunho('compromisso', ['a1', 'a2'], {}, '')).toBe('2 alunos');
    expect(nomeDoRascunho('evento', [], {}, '  ')).toBe('Novo evento');
  });
  it('vira um bloco que se arrasta, nos dois tipos, até a meia-noite', () => {
    const base = { compromisso: { ...formularioNovo('r1', HOJE, '09:00'), alunoIds: ['a1'] }, evento: { ...formularioDeEventoNovo('g1', HOJE, '09:00'), titulo: 'Reunião' },
      nomes: { a1: 'Ana' }, agendas: [{ id: 'g1', cor: 'OLIVA' as const }] };
    const c = itemDoRascunho({ ...base, tipo: 'compromisso', faixa: { data: HOJE, inicio: 540, fim: 600 } });
    expect([c.chave, c.titulo, podeArrastar(c), faixaDoItem(c)]).toEqual([CHAVE_DO_NOVO, 'Ana', true, { data: HOJE, inicio: 540, fim: 600 }]);
    const e = itemDoRascunho({ ...base, tipo: 'evento', faixa: { data: HOJE, inicio: 1380, fim: 1440 } });
    expect([e.chave, e.titulo, e.cor, podeArrastar(e), faixaDoItem(e).fim]).toEqual([CHAVE_DO_NOVO, 'Reunião', 'OLIVA', true, 1440]);
  });
  it('a frase embaixo do dia: o que falta, livre e o que cruza', () => {
    const faixa = { data: HOJE, inicio: 540, fim: 600 };
    const base = { comData: true, comPessoa: true, lido: true, diaInteiro: false, faixa, cruza: [], ehVoce: true, arrasta: true };
    const outro = (alunoIds: string[]) => itemDoRascunho({ tipo: 'compromisso', faixa, compromisso: { ...formularioNovo('r1', HOJE, '09:00'), alunoIds }, evento: formularioDeEventoNovo('g1', HOJE),
      nomes: { a1: 'Ana' }, agendas: [] });
    expect(situacaoDoHorario(base)).toEqual({ tom: 'livre', texto: 'Horário livre. Arraste para mudar.' });
    expect(situacaoDoHorario({ ...base, ehVoce: false, arrasta: false })?.texto).toBe('Nenhum compromisso neste horário.');
    expect(situacaoDoHorario({ ...base, cruza: [outro(['a1'])] })).toEqual({ tom: 'ocupado', texto: 'Cruza com Ana. Arraste para mudar.' });
    expect(situacaoDoHorario({ ...base, cruza: [outro(['a1', 'a2'])] })?.texto).toBe('Cruza com 2 alunos. Arraste para mudar.');
    expect(situacaoDoHorario({ ...base, cruza: [outro(['a1']), outro(['a1'])] })?.texto).toBe('Cruza com 2 itens deste dia. Arraste para mudar.');
    // Sem o dia lido não se diz nada (nem "livre").
    expect(situacaoDoHorario({ ...base, lido: false })).toBeNull();
    expect(situacaoDoHorario({ ...base, faixa: null })?.texto).toBe('Informe o horário para marcar no dia.');
    expect(situacaoDoHorario({ ...base, faixa: null, diaInteiro: true })?.texto).toBe('Ocupa o dia inteiro.');
    expect(situacaoDoHorario({ ...base, comPessoa: false })?.texto).toBe('Escolha o responsável para ver o dia dele.');
    expect(situacaoDoHorario({ ...base, comData: false })?.texto).toBe('Informe a data para ver o dia.');
  });
});
