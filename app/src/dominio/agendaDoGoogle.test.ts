import type { EventoDoGoogle } from '../api/tipos';
import { faixaDoItem, podeArrastar } from './agendaArraste';
import { diasDoItem, horariosOcupados, itensDoGoogle, mesclarItens } from './agendaCalendario';
import { horarioDoItemDoCalendario } from './agendaDoInicio';
import { textoDoPeriodo } from './agendaItem';
import { estadoDoItem } from './agendaPorDia';
import { resumoDoDia } from './agendaPresencial';

/** Os compromissos das outras agendas do Google na Agenda (`docs/planos/google-outras-agendas.md`). Só dados fictícios. */
const HOJE = '2026-10-19';
const evento = (x: Partial<EventoDoGoogle> = {}): EventoDoGoogle => ({
  titulo: 'Dentista fictício', inicio: '2026-10-19T17:00:00Z', fim: '2026-10-19T18:00:00Z', diaInteiro: false, agenda: 'Família', cor: '#7986CB', link: 'https://www.google.com/calendar/event?eid=ficticio', ...x,
});
const diaInteiro = (inicio: string, fim: string) => evento({ inicio, fim, diaInteiro: true });
const um = (e: EventoDoGoogle) => itensDoGoogle([e])[0];

describe('itensDoGoogle', () => {
  it('com hora: dia e horário de Brasília', () => {
    const i = um(evento());
    expect([i.data, i.dataFim, horarioDoItemDoCalendario(i)]).toEqual(['2026-10-19', '2026-10-19', '14:00 – 15:00']);
    expect(faixaDoItem(i)).toMatchObject({ data: '2026-10-19', inicio: 14 * 60, fim: 15 * 60 });
  });

  it('dia inteiro: o fim que o Google manda não entra', () => {
    const doDia = um(diaInteiro('2026-10-19', '2026-10-20'));
    expect([doDia.diaInteiro, diasDoItem(doDia), horarioDoItemDoCalendario(doDia)]).toEqual([true, ['2026-10-19'], 'Dia inteiro']);
    expect(diasDoItem(um(diaInteiro('2026-10-19', '2026-10-22')))).toEqual(['2026-10-19', '2026-10-20', '2026-10-21']);
  });

  it('terminar à 0h não ocupa o dia seguinte; atravessar a meia-noite, sim; sem duração à 0h fica no dia dele', () => {
    expect(diasDoItem(um(evento({ inicio: '2026-10-20T01:00:00Z', fim: '2026-10-20T03:00:00Z' })))).toEqual(['2026-10-19']);
    expect(diasDoItem(um(evento({ inicio: '2026-10-20T01:00:00Z', fim: '2026-10-20T05:00:00Z' })))).toEqual(['2026-10-19', '2026-10-20']);
    const semDuracao = um(evento({ inicio: '2026-10-20T03:00:00Z', fim: '2026-10-20T03:00:00Z' }));
    expect([diasDoItem(semDuracao), horarioDoItemDoCalendario(semDuracao)]).toEqual([['2026-10-20'], '00:00']);
  });

  it('sem título, sem cor ou com cor estranha: um texto e a cor neutra', () => {
    expect(um(evento({ titulo: null })).titulo).toBe('Sem título');
    expect(um(evento({ titulo: '  ' })).titulo).toBe('Sem título');
    expect(um(evento({ cor: null })).cor).toBe('ARDOSIA');
    expect(um(evento({ cor: 'red;' })).cor).toBe('ARDOSIA');
    expect(um(evento()).cor).toBe('#7986CB');
  });

  it('a chave é única e não leva título nem nome da agenda; em outra janela o mesmo evento repete a chave', () => {
    const itens = itensDoGoogle([evento(), evento({ titulo: 'Reunião fictícia' }), evento({ inicio: '2026-10-19T17:30:00Z' })]);
    expect(new Set(itens.map((i) => i.chave)).size).toBe(3);
    expect(itens.map((i) => i.chave).join()).not.toMatch(/dentista|reuni|fam/i);
    expect(itensDoGoogle([evento({ inicio: '2026-10-19T17:30:00Z' })])[0].chave).toBe(itens[2].chave);
  });

  it('entra na Agenda em ordem, sem arrastar, sem contar como horário ocupado e com o desenho de fora', () => {
    const itens = mesclarItens({ doGoogle: [evento(), diaInteiro('2026-10-19', '2026-10-20'), evento({ inicio: '2026-10-19T11:00:00Z', fim: '2026-10-19T12:00:00Z' })] });
    expect(itens.map((i) => horarioDoItemDoCalendario(i))).toEqual(['Dia inteiro', '08:00 – 09:00', '14:00 – 15:00']);
    expect(itens.some(podeArrastar)).toBe(false);
    expect(horariosOcupados(itens, 'u1')).toEqual([]);
    expect(estadoDoItem(itens[0])).toBe('deFora');
    // "Está nas duas agendas" é outra coisa.
    expect(itens[0].google).toBeUndefined();
  });
});

it('textoDoPeriodo só aparece quando passa de um dia', () => {
  expect(textoDoPeriodo(um(evento()), HOJE)).toBeNull();
  expect(textoDoPeriodo(um(diaInteiro('2026-10-19', '2026-10-20')), HOJE)).toBeNull();
  expect(textoDoPeriodo(um(diaInteiro('2026-10-19', '2026-10-23')), HOJE)).toBe('De 19/10 a 22/10 · Dia inteiro');
  expect(textoDoPeriodo(um(evento({ inicio: '2026-10-20T01:00:00Z', fim: '2026-10-21T11:00:00Z' })), HOJE)).toBe('De 19/10, 22:00, a 21/10, 08:00');
});

it('resumoDoDia conta os do Google à parte', () => {
  expect(resumoDoDia(1, 0, 2, 0, 3)).toBe('1 compromisso · 2 eventos · 3 do Google');
  expect(resumoDoDia(0, 0, 0, 0, 1)).toBe('1 do Google');
});
