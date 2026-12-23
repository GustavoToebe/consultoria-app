// agenda: criar unificado (23/11)
import type { Compromisso, EventoDetalhe } from '../api/agendaTipos';
import { copiaDoCompromisso, copiaDoEvento, dicaDaGradeVazia, errosDaApiNoFormulario, faltaParaSalvar, proximoHorarioLivre, textoDaDuracaoDoHorario, textoDasPerdas, trocarTipoDaCriacao } from './agendaCriacao';
import { formularioDeEventoNovo } from './agendaEvento';
import { erroDoFim, fimDaHora, formularioNovo, inicioMudou, instanteDeBrasilia, LIMITES_COMPROMISSO, minutosDaHora, opcaoDigitadaDoFim } from './agendaPresencial';

const HOJE = '2026-11-23';

describe('proximoHorarioLivre', () => {
  const trabalho = { inicio: 8, fim: 18 };
  const ocupado = (data: string, de: string, ate: string) => ({ inicio: instanteDeBrasilia(data, de), fim: instanteDeBrasilia(data, ate) });
  const livre = (data: string, agora: string, ocupados: ReturnType<typeof ocupado>[] = [], duracao?: number) =>
    proximoHorarioLivre({ data, hoje: HOJE, minutoDeAgora: minutosDaHora(agora)!, trabalho, ocupados, duracao });

  it('hoje: a próxima meia hora; meia hora em ponto fica; antes do expediente, o começo dele', () => {
    expect(livre(HOJE, '14:10')).toEqual({ data: HOJE, hora: '14:30' });
    expect(livre(HOJE, '14:30')).toEqual({ data: HOJE, hora: '14:30' });
    expect(livre(HOJE, '05:00')).toEqual({ data: HOJE, hora: '08:00' });
  });
  it('às 22:57, ou sem caber até o fim do expediente, vai para o dia seguinte', () => {
    expect(livre(HOJE, '22:57')).toEqual({ data: '2026-11-24', hora: '08:00' });
    expect(livre(HOJE, '17:00')).toEqual({ data: HOJE, hora: '17:00' });
    expect(livre(HOJE, '17:01')).toEqual({ data: '2026-11-24', hora: '08:00' });
    expect(livre(HOJE, '17:01', [], 30)).toEqual({ data: HOJE, hora: '17:30' });
  });
  it('pula o que já está marcado, com a duração inteira livre; encostar não é sobrepor', () => {
    expect(livre(HOJE, '09:10', [ocupado(HOJE, '09:30', '10:15'), ocupado(HOJE, '11:00', '12:00')])).toEqual({ data: HOJE, hora: '12:00' });
    expect(livre(HOJE, '09:00', [ocupado(HOJE, '10:00', '11:00')])).toEqual({ data: HOJE, hora: '09:00' });
    // O que vem da véspera ocupa a manhã.
    expect(livre(HOJE, '06:00', [{ inicio: instanteDeBrasilia('2026-11-22', '23:00'), fim: instanteDeBrasilia(HOJE, '09:20') }])).toEqual({ data: HOJE, hora: '09:30' });
  });
  it('outro dia escolhido não muda, nem cheio', () => {
    expect(livre('2026-11-30', '22:57', [ocupado('2026-11-30', '08:00', '09:00')])).toEqual({ data: '2026-11-30', hora: '09:00' });
    expect(livre('2026-11-30', '10:00', [ocupado('2026-11-30', '07:00', '19:00')])).toEqual({ data: '2026-11-30', hora: '08:00' });
  });
  it('quinze dias cheios: amanhã no começo do expediente (o aviso de conflito fala)', () => {
    const cheio = [{ inicio: instanteDeBrasilia('2026-11-01', '00:00'), fim: instanteDeBrasilia('2027-01-31', '00:00') }];
    expect(livre(HOJE, '10:00', cheio)).toEqual({ data: '2026-11-24', hora: '08:00' });
  });
});

describe('faltaParaSalvar', () => {
  const c = () => ({ ...formularioNovo('r1', HOJE, '09:00'), alunoIds: ['a1'] });
  const e = () => ({ ...formularioDeEventoNovo('ag1', HOJE, '09:00'), titulo: 'Reunião' });
  it('compromisso: aluno, data, início, fim e responsável, nessa ordem', () => {
    expect(faltaParaSalvar('compromisso', c(), e())).toBeNull();
    expect(faltaParaSalvar('compromisso', { ...c(), alunoIds: [], hora: '' }, e())).toBe('Falta escolher o aluno');
    expect(faltaParaSalvar('compromisso', { ...c(), data: '' }, e())).toBe('Falta a data');
    expect(faltaParaSalvar('compromisso', { ...c(), hora: '' }, e())).toBe('Falta o início');
    expect(faltaParaSalvar('compromisso', { ...c(), duracao: '' }, e())).toBe('Falta um fim válido');
    expect(faltaParaSalvar('compromisso', { ...c(), responsavelId: '' }, e())).toBe('Falta escolher o responsável');
  });
  it('evento: título; no dia inteiro a hora não faz falta; digitado errado não é falta (o campo diz)', () => {
    expect(faltaParaSalvar('evento', c(), { ...e(), titulo: '  ' })).toBe('Falta o título');
    expect(faltaParaSalvar('evento', c(), { ...e(), diaInteiro: true, hora: '', duracao: '' })).toBeNull();
    expect(faltaParaSalvar('evento', c(), { ...e(), hora: '9' })).toBeNull();
  });
});

describe('fim acompanha o início (duração mantida)', () => {
  it('mudar o início mantém a duração e o fim anda junto, inclusive pela meia-noite', () => {
    const f = { ...formularioNovo('r1', HOJE, '09:00') };
    expect(fimDaHora(f.hora, f.duracao)).toBe('10:00');
    const depois = inicioMudou(f, '23:30');
    expect(depois.duracao).toBe('60');
    expect(fimDaHora(depois.hora, depois.duracao)).toBe('00:30');
    expect(textoDaDuracaoDoHorario(depois.hora, depois.duracao)).toBe('1 h, termina no dia seguinte');
    expect(textoDaDuracaoDoHorario('23:00', '60')).toBe('1 h, termina à meia-noite');
  });
  it('fim digitado antes do início é o dia seguinte; fim igual ao início é recusado no compromisso', () => {
    const opcao = opcaoDigitadaDoFim('22:00', '01:00', LIMITES_COMPROMISSO);
    expect(opcao && 'opcao' in opcao ? opcao.opcao.diaSeguinte : null).toBe(true);
    expect(erroDoFim('09:00', '09:00', LIMITES_COMPROMISSO)).toBe('O fim precisa ser depois do início.');
  });
  it('a duração escrita', () => {
    expect(textoDaDuracaoDoHorario('09:00', '60')).toBe('1 h');
    expect(textoDaDuracaoDoHorario('09:00', '45')).toBe('45 min');
    expect(textoDaDuracaoDoHorario('09:00', '90')).toBe('1 h 30 min');
    expect(textoDaDuracaoDoHorario('', '60')).toBeNull();
    expect(textoDaDuracaoDoHorario('09:00', '')).toBeNull();
  });
});

describe('trocarTipoDaCriacao', () => {
  const compromisso = () => ({ ...formularioNovo('r1', HOJE, '09:00'), local: 'Sala 2', observacao: 'Trazer a ficha' });
  const evento = () => formularioDeEventoNovo('ag1', HOJE, '');

  it('do compromisso para o evento leva data, horário, local e observação (vira descrição)', () => {
    const c = { ...compromisso(), data: '24/11/2026', hora: '10:15', duracao: '45' };
    const r = trocarTipoDaCriacao('evento', c, evento(), true);
    expect(r.evento).toMatchObject({ data: '24/11/2026', hora: '10:15', duracao: '45', local: 'Sala 2', descricao: 'Trazer a ficha', titulo: '', agendaId: 'ag1' });
    expect(r.compromisso).toBe(c);
    expect(r.perdas).toEqual([]);
  });
  it('alunos e repetição do compromisso ficam nele (perdas)', () => {
    const c = { ...compromisso(), alunoIds: ['a1', 'a2'], repeticao: { tipo: 'SEMANAL' as const, dias: ['MONDAY' as const], fim: 'VEZES' as const, ate: '', vezes: '4' } };
    const r = trocarTipoDaCriacao('evento', c, evento(), true);
    expect(r.perdas).toEqual(['alunos']);
    // 21/12: trocar de tipo mantém a repetição já preenchida.
    expect(r.evento.repeticao).toEqual(c.repeticao);
    expect(textoDasPerdas('evento', r.perdas)).toBe('Fica só no compromisso: alunos.');
    expect(trocarTipoDaCriacao('evento', { ...c, alunoIds: ['a1'], repeticao: compromisso().repeticao }, evento(), true).perdas).toEqual(['aluno']);
  });
  it('sem a permissão da observação, o evento mantém a descrição que já tinha', () => {
    const e = { ...evento(), descricao: 'minha nota' };
    expect(trocarTipoDaCriacao('evento', { ...compromisso(), observacao: '' }, e, false).evento.descricao).toBe('minha nota');
  });

  it('do evento para o compromisso: título, repetição sem fim e dia inteiro entram em perdas; aluno e responsável ficam', () => {
    const c = { ...compromisso(), alunoIds: ['a9'] };
    const e = { ...evento(), titulo: 'Dentista', diaInteiro: true, hora: '08:00', duracao: '60', descricao: 'curta',
      repeticao: { tipo: 'DIARIA' as const, dias: [], fim: 'NUNCA' as const, ate: '', vezes: '' } };
    const r = trocarTipoDaCriacao('compromisso', c, e, true);
    expect(r.perdas).toEqual(['título', 'repetição sem fim', 'dia inteiro']);
    // A repetição vai junto; só o "Nunca" vira "Depois de algumas vezes" (o compromisso exige um fim).
    expect(r.compromisso.repeticao).toEqual({ ...e.repeticao, fim: 'VEZES' });
    // Voltar ao evento devolve o "Nunca".
    expect(trocarTipoDaCriacao('evento', r.compromisso, e, true).evento.repeticao).toEqual(e.repeticao);
    expect(r.compromisso).toMatchObject({ alunoIds: ['a9'], responsavelId: 'r1', hora: '08:00', duracao: '60', observacao: 'curta' });
    expect(textoDasPerdas('compromisso', r.perdas)).toBe('Fica só no evento pessoal: título, repetição sem fim e dia inteiro.');
  });
  it('duração acima do máximo do compromisso volta a 1 h e avisa', () => {
    const r = trocarTipoDaCriacao('compromisso', compromisso(), { ...evento(), hora: '09:00', duracao: '600' }, true);
    expect(r.compromisso.duracao).toBe('60');
    expect(r.perdas).toEqual(['duração']);
  });
  it('descrição longa ou sem campo de observação conta como perda', () => {
    const longa = 'x'.repeat(LIMITES_COMPROMISSO.observacao + 1);
    const r = trocarTipoDaCriacao('compromisso', compromisso(), { ...evento(), descricao: longa }, true);
    expect(r.compromisso.observacao).toHaveLength(LIMITES_COMPROMISSO.observacao);
    expect(r.perdas).toEqual(['descrição']);
    const sem = trocarTipoDaCriacao('compromisso', { ...compromisso(), observacao: '' }, { ...evento(), descricao: 'nota' }, false);
    expect(sem.compromisso.observacao).toBe('');
    expect(sem.perdas).toEqual(['descrição']);
  });
  it('sem nada digitado não há perdas nem aviso', () => {
    expect(trocarTipoDaCriacao('compromisso', compromisso(), evento(), true).perdas).toEqual([]);
    expect(textoDasPerdas('evento', [])).toBeNull();
  });
});

describe('dicaDaGradeVazia', () => {
  it('só fala em clicar quando o clique cria', () => {
    expect(dicaDaGradeVazia('semana', true)).toBe('Nenhum compromisso nesta semana. Clique num horário para criar.');
    expect(dicaDaGradeVazia('semana', false)).toBe('Nenhum compromisso nesta semana.');
    expect(dicaDaGradeVazia('dia', true)).toBe('Nenhum compromisso neste dia. Clique num horário para criar.');
    expect(dicaDaGradeVazia('dia', false)).toBe('Nenhum compromisso neste dia.');
  });
});

describe('errosDaApiNoFormulario (editor unificado, 30/11)', () => {
  const mapa = { titulo: 'titulo', duracaoMinutos: 'duracao' } as const;
  it('leva o 422 ao campo do formulário e separa o que a tela não mostra', () => {
    expect(errosDaApiNoFormulario({ duracaoMinutos: 'De 5 a 1440.', 'lembretesMinutos[0]': 'x' }, mapa)).toEqual({ porCampo: { duracao: 'De 5 a 1440.' }, sobra: false });
    expect(errosDaApiNoFormulario({ titulo: 'Obrigatório.', versao: 'y' }, mapa)).toEqual({ porCampo: { titulo: 'Obrigatório.' }, sobra: true });
    expect(errosDaApiNoFormulario({ toString: 'z' }, mapa)).toEqual({ porCampo: {}, sobra: true });
  });
});

describe('a troca de tipo leva as notificações', () => {
  it('compromisso → evento e de volta', () => {
    const c = { ...formularioNovo('r1', HOJE, '09:00'), lembretes: [{ id: 'n1', valor: '2', unidade: 'HORAS' as const }] };
    const r = trocarTipoDaCriacao('evento', c, formularioDeEventoNovo('', HOJE), true);
    expect(r.evento.lembretes).toEqual(c.lembretes);
    expect(trocarTipoDaCriacao('compromisso', c, { ...r.evento, lembretes: [] }, true).compromisso.lembretes).toEqual([]);
  });
});

describe('duplicar (22/12)', () => {
  it('compromisso: avulso, sem quem cancelou, com os nomes; cancelado inteiro leva todos', () => {
    const c = { tipo: 'RETORNO', data: HOJE, hora: '09:00', duracaoMinutos: 45, responsavelId: 'r1', local: null, observacao: null, lembretesMinutos: [30], serieId: 's1',
      participantes: [{ id: 'a1', nome: 'Ana', situacao: 'AGENDADO' }, { id: 'a2', nome: 'Bia', situacao: 'CANCELADO' }] } as unknown as Compromisso;
    const copia = copiaDoCompromisso(c);
    expect(copia).toMatchObject({ tipo: 'compromisso', alterado: false, nomes: { a1: 'Ana' }, compromisso: { tipo: 'RETORNO', alunoIds: ['a1'], hora: '09:00', duracao: '45', repeticao: { tipo: 'NENHUMA' } } });
    expect(copiaDoCompromisso({ ...c, participantes: [c.participantes[1]] }).compromisso?.alunoIds).toEqual(['a2']);
  });
  it('evento de série: só a ocorrência, sem a repetição', () => {
    const e = { id: 'e1', agendaId: 'g1', titulo: 'Corrida', local: null, descricao: null, data: HOJE, diaInteiro: false, hora: '07:00', duracaoMinutos: 30,
      repeticao: { tipo: 'SEMANAL', diasDaSemana: ['MONDAY'], vezes: 10 }, versao: 1, ocorrencia: null, lembretesMinutos: [] } as unknown as EventoDetalhe;
    expect(copiaDoEvento(e).evento).toMatchObject({ titulo: 'Corrida', agendaId: 'g1', hora: '07:00', repeticao: { tipo: 'NENHUMA' } });
  });
});
