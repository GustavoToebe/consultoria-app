import {
  alunosAVista, linhasDoItem, textoDaRepeticaoNoBalao, textoDoHistorico, textoDoLembrete, textoDoQuando, textoDosLembretes, quandoPorExtenso,
} from './agendaItem';

const HOJE = '2026-11-30';

describe('textoDoQuando', () => {
  it('amanhã com início e fim', () => {
    expect(textoDoQuando({ data: '2026-12-01', diaInteiro: false, hora: '02:00', horaFim: '03:00' }, HOJE)).toBe('Amanhã, 01/12 · 02:00 – 03:00');
  });
  it('hoje, dia inteiro', () => {
    expect(textoDoQuando({ data: HOJE, diaInteiro: true }, HOJE)).toBe('Hoje, 30/11 · Dia inteiro');
  });
  it('sem fim mostra só o início; sem hora, só o dia', () => {
    expect(textoDoQuando({ data: HOJE, diaInteiro: false, hora: '09:00' }, HOJE)).toBe('Hoje, 30/11 · 09:00');
    expect(textoDoQuando({ data: HOJE, diaInteiro: false }, HOJE)).toBe('Hoje, 30/11');
  });
  it('passando da meia-noite, só o texto', () => {
    expect(textoDoQuando({ data: HOJE, diaInteiro: false, hora: '23:00', horaFim: '00:30' }, HOJE)).toBe('Hoje, 30/11 · 23:00 – 00:30');
  });
  it('outro ano leva o ano', () => {
    expect(textoDoQuando({ data: '2027-01-04', diaInteiro: true }, HOJE)).toContain('04/01/2027');
  });
});

describe('textoDaRepeticaoNoBalao', () => {
  it('sem repetição é nulo', () => {
    expect(textoDaRepeticaoNoBalao(null, HOJE)).toBeNull();
    expect(textoDaRepeticaoNoBalao({ tipo: 'NENHUMA' }, HOJE)).toBeNull();
  });
  it('semanal num dia, em vários e no fim de semana', () => {
    expect(textoDaRepeticaoNoBalao({ tipo: 'SEMANAL', diasDaSemana: ['MONDAY'] }, HOJE)).toBe('Repete toda segunda');
    expect(textoDaRepeticaoNoBalao({ tipo: 'SEMANAL', diasDaSemana: ['WEDNESDAY', 'MONDAY'] }, HOJE)).toBe('Repete toda segunda e quarta');
    expect(textoDaRepeticaoNoBalao({ tipo: 'SEMANAL', diasDaSemana: ['SATURDAY'] }, HOJE)).toBe('Repete todo sábado');
  });
  it('com fim por data ou por vezes', () => {
    expect(textoDaRepeticaoNoBalao({ tipo: 'DIARIA', ate: '2026-12-20' }, HOJE)).toBe('Repete todo dia, até 20/12');
    expect(textoDaRepeticaoNoBalao({ tipo: 'MENSAL', vezes: 6 }, HOJE)).toBe('Repete todo mês, 6 vezes');
    expect(textoDaRepeticaoNoBalao({ tipo: 'DIAS_UTEIS' }, HOJE)).toBe('Repete de segunda a sexta');
  });
});

describe('lembretes', () => {
  it('minutos, horas, dias e na hora', () => {
    expect(textoDoLembrete(30)).toBe('30 min antes');
    expect(textoDoLembrete(60)).toBe('1 h antes');
    expect(textoDoLembrete(90)).toBe('90 min antes');
    expect(textoDoLembrete(1440)).toBe('1 dia antes');
    expect(textoDoLembrete(2880)).toBe('2 dias antes');
    expect(textoDoLembrete(0)).toBe('Na hora');
  });
  it('lista em ordem; vazia ou ausente é nula', () => {
    expect(textoDosLembretes([1440, 30])).toBe('30 min antes, 1 dia antes');
    expect(textoDosLembretes([])).toBeNull();
    expect(textoDosLembretes(undefined)).toBeNull();
  });
});

describe('alunosAVista', () => {
  it('até 3 sem "+N"', () => {
    expect(alunosAVista(['a', 'b', 'c'])).toEqual({ visiveis: ['a', 'b', 'c'], mais: 0 });
  });
  it('acima de 3, os 3 primeiros e o resto em "+N"', () => {
    expect(alunosAVista(['a', 'b', 'c', 'd', 'e'])).toEqual({ visiveis: ['a', 'b', 'c'], mais: 2 });
  });
});

describe('linhasDoItem', () => {
  it('campo vazio, nulo ou só espaço não vira linha', () => {
    const linhas = linhasDoItem({ quando: 'Hoje, 30/11 · 09:00 – 10:00', local: '', descricao: '   ', observacao: null, agenda: 'Pessoal' });
    expect(linhas.map((l) => l.tipo)).toEqual(['quando', 'agenda']);
  });
  it('a ordem é fixa, qualquer que seja a dos campos', () => {
    const linhas = linhasDoItem({ notificacoes: '30 min antes', local: 'Sala 2', quando: 'Hoje', responsavel: 'Ana' });
    expect(linhas.map((l) => l.tipo)).toEqual(['quando', 'responsavel', 'local', 'notificacoes']);
  });
});

describe('textoDoHistorico', () => {
  const em = '2026-11-30T15:00:00Z';
  it('cada tipo, com e sem autor', () => {
    expect(textoDoHistorico({ tipo: 'CRIADO', porNome: 'Ana', em, de: null, alunoNome: null }, HOJE)).toBe('Criado por Ana');
    expect(textoDoHistorico({ tipo: 'CRIADO', porNome: null, em, de: null, alunoNome: null }, HOJE)).toBe('Criado');
    expect(textoDoHistorico({ tipo: 'REMARCADO', porNome: 'Ana', em, de: '2026-11-28T12:00:00Z', alunoNome: null }, HOJE)).toBe('Remarcado de 28/11 · 09:00 por Ana');
    expect(textoDoHistorico({ tipo: 'REALIZADO', porNome: 'Ana', em, de: null, alunoNome: 'Bruno' }, HOJE)).toBe('Bruno: realizado, marcado por Ana');
    expect(textoDoHistorico({ tipo: 'FALTOU', porNome: null, em, de: null, alunoNome: 'Bruno' }, HOJE)).toBe('Bruno: falta');
    expect(textoDoHistorico({ tipo: 'CANCELADO', porNome: 'Ana', em, de: null, alunoNome: null }, HOJE)).toBe('Cancelado por Ana');
    expect(textoDoHistorico({ tipo: 'REATIVADO', porNome: 'Ana', em, de: null, alunoNome: null }, HOJE)).toBe('Reaberto por Ana');
  });
});

describe('quandoPorExtenso', () => {
  it('o intervalo falado no lugar do escrito', () => {
    expect(quandoPorExtenso({ data: '2026-12-01', diaInteiro: false, hora: '02:00', horaFim: '03:00' }, HOJE)).toBe('Amanhã, 01/12, das 2h às 3h');
    expect(quandoPorExtenso({ data: HOJE, diaInteiro: false, hora: '14:30', horaFim: '15:00' }, HOJE)).toBe('Hoje, 30/11, das 14h30 às 15h');
  });
  it('dia inteiro, sem fim e sem hora', () => {
    expect(quandoPorExtenso({ data: HOJE, diaInteiro: true }, HOJE)).toBe('Hoje, 30/11, dia inteiro');
    expect(quandoPorExtenso({ data: HOJE, diaInteiro: false, hora: '09:00' }, HOJE)).toBe('Hoje, 30/11, às 9h');
    expect(quandoPorExtenso({ data: HOJE, diaInteiro: false }, HOJE)).toBe('Hoje, 30/11');
  });
});
