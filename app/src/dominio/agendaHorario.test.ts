// agenda: editor unificado (30/11)
import { formularioDeEventoNovo, pedidoDoEvento } from './agendaEvento';
import {
  ATALHOS_DE_DURACAO, duracaoDoFim, erroDoHorarioGuardado, FIM_ANTES_DO_INICIO, MESMO_DIA, horarioAoSairDoDiaInteiro, LIMITES_DO_HORARIO, mascaraDaHora, opcoesDoFimDoTipo,
} from './agendaHorario';
import { fimDaHora } from './agendaPresencial';

describe('duracaoDoFim: o fim digitado vira a duração da API', () => {
  it('converte o fim em minutos, aceitando "1030", "10:30" e "10h30"', () => {
    expect(duracaoDoFim('compromisso', '09:00', '1030')).toEqual({ duracao: 90 });
    expect(duracaoDoFim('compromisso', '09:00', '10:30')).toEqual({ duracao: 90 });
    expect(duracaoDoFim('evento', '09:00', '10h30')).toEqual({ duracao: 90 });
    // E a volta: início + duração dá o mesmo fim.
    expect(fimDaHora('09:00', 90)).toBe('10:30');
  });
  it('no compromisso, fim igual ou antes do início é erro curto no próprio campo', () => {
    expect(duracaoDoFim('compromisso', '10:00', '09:00')).toEqual({ erro: FIM_ANTES_DO_INICIO });
    expect(duracaoDoFim('compromisso', '10:00', '10:00')).toEqual({ erro: FIM_ANTES_DO_INICIO });
  });
  it('no compromisso, passar da meia-noite é erro com o porquê; o fim 00:00 é a meia-noite do fim do dia (Gustavo, 30/11)', () => {
    expect(MESMO_DIA).toBe('O compromisso precisa terminar no mesmo dia');
    expect(duracaoDoFim('compromisso', '23:30', '00:30')).toEqual({ erro: MESMO_DIA });
    expect(duracaoDoFim('compromisso', '20:00', '01:00')).toEqual({ erro: MESMO_DIA });
    expect(duracaoDoFim('compromisso', '23:00', '00:00')).toEqual({ duracao: 60 });
    expect(duracaoDoFim('compromisso', '16:00', '0000')).toEqual({ duracao: 480 });
    expect(duracaoDoFim('compromisso', '10:00', '00:00')).toEqual({ erro: 'A duração máxima é 8 h.' });
    // Fim muito antes do início não é "o dia seguinte": é engano no fim.
    expect(duracaoDoFim('compromisso', '10:00', '09:00')).toEqual({ erro: FIM_ANTES_DO_INICIO });
  });
  it('no evento, fim antes do início vira o dia seguinte, até 24 h', () => {
    expect(duracaoDoFim('evento', '23:30', '00:30')).toEqual({ duracao: 60 });
    expect(duracaoDoFim('evento', '10:00', '09:00')).toEqual({ duracao: 23 * 60 });
    expect(duracaoDoFim('evento', '10:00', '10:00')).toEqual({ duracao: 1440 });
  });
  it('respeita mínimo de 5 min e máximo de 480 (compromisso) ou 1440 (evento)', () => {
    expect(LIMITES_DO_HORARIO.compromisso).toEqual({ duracaoMinima: 5, duracaoMaxima: 480 });
    expect(LIMITES_DO_HORARIO.evento).toEqual({ duracaoMinima: 5, duracaoMaxima: 1440 });
    expect(duracaoDoFim('compromisso', '09:00', '09:04')).toEqual({ erro: 'A duração mínima é 5 min.' });
    expect(duracaoDoFim('compromisso', '09:00', '17:00')).toEqual({ duracao: 480 });
    expect(duracaoDoFim('compromisso', '09:00', '17:01')).toEqual({ erro: 'A duração máxima é 8 h.' });
  });
  it('hora inválida ou vazia diz como digitar; sem início válido o erro não é do fim', () => {
    expect(duracaoDoFim('evento', '09:00', '25:00')).toEqual({ erro: 'Use HH:MM, de 00:00 a 23:59.' });
    expect(duracaoDoFim('evento', '09:00', '1')).toEqual({ erro: 'Use HH:MM, de 00:00 a 23:59.' });
    expect(duracaoDoFim('evento', '09:00', ' ')).toEqual({ erro: 'Informe o fim.' });
    expect(duracaoDoFim('evento', '9', '10:00')).toBeNull();
  });
});

describe('lista de apoio e horário guardado', () => {
  it('o compromisso não oferece fim no dia seguinte; o evento oferece', () => {
    expect(opcoesDoFimDoTipo('compromisso', '23:00').every((o) => !o.diaSeguinte)).toBe(true);
    expect(opcoesDoFimDoTipo('compromisso', '23:00').map((o) => o.fim)).toEqual(['23:15', '23:30', '23:45', '00:00']);
    expect(opcoesDoFimDoTipo('evento', '23:00').some((o) => o.diaSeguinte)).toBe(true);
  });
  it('compromisso guardado que passaria da meia-noite é erro; o evento não', () => {
    expect(erroDoHorarioGuardado('compromisso', '23:30', '60')).toBe(MESMO_DIA);
    expect(erroDoHorarioGuardado('compromisso', '23:00', '60')).toBeNull(); // termina às 00:00, o fim do dia
    expect(erroDoHorarioGuardado('evento', '23:30', '60')).toBeNull();
  });
  it('atalhos de duração: 30 min, 45 min, 1 h e 1h30, todos dentro dos dois limites', () => {
    expect(ATALHOS_DE_DURACAO.map((a) => [a.minutos, a.rotulo])).toEqual([[30, '30 min'], [45, '45 min'], [60, '1 h'], [90, '1h30']]);
    expect(ATALHOS_DE_DURACAO.every((a) => a.minutos <= LIMITES_DO_HORARIO.compromisso.duracaoMaxima)).toBe(true);
  });
});

describe('dia inteiro (só evento)', () => {
  it('o pedido do dia inteiro não leva hora nem duração', () => {
    const f = { ...formularioDeEventoNovo('a1', '2026-12-01', '09:00'), titulo: 'Folga', diaInteiro: true };
    expect(pedidoDoEvento(f).pedido).toMatchObject({ diaInteiro: true, hora: null, duracaoMinutos: null });
  });
  it('sair do dia inteiro sem hora gravada sugere 09:00 e mantém a duração que cabe', () => {
    expect(horarioAoSairDoDiaInteiro('', '45')).toEqual({ hora: '09:00', duracao: '45' });
    expect(horarioAoSairDoDiaInteiro('', '')).toEqual({ hora: '09:00', duracao: '60' });
    expect(horarioAoSairDoDiaInteiro('14:00', '90')).toEqual({ hora: '14:00', duracao: '90' });
  });
});

describe('máscara do campo de hora (HH:MM, 24 h)', () => {
  it('só dígitos vira HH:MM; com separador ganha o zero', () => {
    expect(mascaraDaHora('0930')).toBe('09:30');
    expect(mascaraDaHora('09')).toBe('09');
    expect(mascaraDaHora('9:30')).toBe('09:30');
    expect(mascaraDaHora('9h3')).toBe('09:3');
    expect(mascaraDaHora('12:345')).toBe('12:34');
    expect(mascaraDaHora('ab')).toBe('');
  });
});
