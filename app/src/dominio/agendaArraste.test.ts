import type { Compromisso, OcorrenciaDeEvento } from '../api/agendaTipos';
import {
  faixaDoClique, faixaDoItem, faixaEsticada, faixaMarcada, faixaMovida, itemNaFaixa, itensNoHorario, mesmaFaixa, podeArrastar, textoDaFaixa,
} from './agendaArraste';
import { itemDeAtualizacao, itemDeCompromisso, itemDeEvento, itensDoPeriodo } from './agendaCalendario';
import { horarioDoItemDoCalendario } from './agendaDoInicio';
import { instanteDeBrasilia } from './agendaPresencial';
import { somarDias } from './formatos';

const DIA = '2026-10-20';
const compromisso = (id: string, hora: string, horaFim: string, extra: Partial<Compromisso> = {}) => itemDeCompromisso({
  id, responsavelId: 'r1', data: DIA, hora, horaFim, inicio: instanteDeBrasilia(DIA, hora),
  fim: instanteDeBrasilia(horaFim <= hora ? somarDias(DIA, 1) : DIA, horaFim), cancelado: false, serieId: null, local: null,
  participantes: [{ id: 'a1', nome: 'Ana Fictícia', situacao: 'AGENDADO' }], ...extra,
} as unknown as Compromisso);
const evento = (hora: string, horaFim: string, extra: Partial<OcorrenciaDeEvento> = {}) => itemDeEvento({
  eventoId: 'e1', dataOriginal: DIA, agendaId: 'p', titulo: 'Reunião', local: null, data: DIA, hora, horaFim, diaInteiro: false, recorrente: false,
  inicio: instanteDeBrasilia(DIA, hora), fim: instanteDeBrasilia(DIA, horaFim), ...extra,
} as unknown as OcorrenciaDeEvento);

describe('podeArrastar', () => {
  it('compromisso agendado e evento com hora, sim', () => {
    expect(podeArrastar(compromisso('1', '09:00', '10:00'))).toBe(true);
    expect(podeArrastar(evento('09:00', '10:00'))).toBe(true);
  });
  it('o que só se edita no Google não; o que está nas duas agendas, sim', () => {
    expect(podeArrastar({ ...evento('09:00', '10:00'), google: 'SO_LA' })).toBe(false);
    expect(podeArrastar({ ...evento('09:00', '10:00'), google: 'SINCRONIZADO' })).toBe(true);
  });
  it('a atualização nunca (a data é o prazo do aluno), nem o dia inteiro, o já realizado, a falta, o cancelado e o que vira o dia', () => {
    const atualizacao = itemDeAtualizacao({ id: 'x', alunoId: 'a1', nomeAluno: 'Ana', dataAtualizacao: DIA } as never)!;
    expect(podeArrastar(atualizacao)).toBe(false);
    expect(podeArrastar({ ...atualizacao, diaInteiro: false })).toBe(false);
    expect(podeArrastar(evento('00:00', '10:00', { diaInteiro: true }))).toBe(false);
    for (const situacao of ['REALIZADO', 'FALTOU', 'CANCELADO'] as const) {
      expect(podeArrastar(compromisso('1', '09:00', '10:00', { participantes: [{ id: 'a1', nome: 'Ana', situacao }] }))).toBe(false);
    }
    expect(podeArrastar(compromisso('1', '23:30', '00:30'))).toBe(false);
  });
});

describe('faixas', () => {
  const f = { data: DIA, inicio: 9 * 60, fim: 10 * 60 };
  it('o clique marca 1 h a partir da hora, sem passar da meia-noite', () => {
    expect(faixaDoClique(DIA, '09:30')).toEqual({ data: DIA, inicio: 570, fim: 630 });
    expect(faixaDoClique(DIA, '23:30')).toEqual({ data: DIA, inicio: 1410, fim: 1440 });
  });
  it('marcar abre até o passo de 15 min dos dois lados, em qualquer sentido', () => {
    expect(faixaMarcada(DIA, 9 * 60 + 4, 10 * 60 + 20)).toEqual({ data: DIA, inicio: 540, fim: 630 });
    expect(faixaMarcada(DIA, 10 * 60 + 20, 9 * 60 + 4)).toEqual({ data: DIA, inicio: 540, fim: 630 });
    expect(faixaMarcada(DIA, 600, 600)).toEqual({ data: DIA, inicio: 600, fim: 615 });
    expect(faixaMarcada(DIA, 1430, 1500)).toEqual({ data: DIA, inicio: 1425, fim: 1440 });
  });
  it('mover mantém a duração, anda de 15 em 15 e não sai do dia; só trocar de dia não mexe na hora', () => {
    expect(faixaMovida(f, '2026-10-21', 32)).toEqual({ data: '2026-10-21', inicio: 570, fim: 630 });
    expect(faixaMovida({ data: DIA, inicio: 550, fim: 600 }, '2026-10-21', 3)).toEqual({ data: '2026-10-21', inicio: 550, fim: 600 });
    expect(faixaMovida(f, DIA, -2000)).toEqual({ data: DIA, inicio: 0, fim: 60 });
    expect(textoDaFaixa(faixaMovida(f, DIA, 2000))).toBe('23:00 – 00:00');
  });
  it('esticar: um passo no mínimo, o máximo do tipo e a meia-noite', () => {
    expect(faixaEsticada(f, 11 * 60 + 8, 'COMPROMISSO').fim).toBe(675);
    expect(faixaEsticada(f, 100, 'COMPROMISSO').fim).toBe(555);
    expect(faixaEsticada(f, 1440, 'COMPROMISSO').fim).toBe(540 + 480);
    expect(faixaEsticada(f, 1440, 'EVENTO').fim).toBe(1440);
  });
  it('mesmaFaixa compara o conteúdo', () => {
    expect(mesmaFaixa(f, { ...f })).toBe(true);
    expect(mesmaFaixa(f, { ...f, fim: 615 })).toBe(false);
  });
});

describe('itemNaFaixa', () => {
  it('o item aparece no dia e na hora novos, inclusive na hora escrita', () => {
    for (const item of [compromisso('1', '09:00', '10:00'), evento('09:00', '10:00')]) {
      const movido = itemNaFaixa(item, { data: '2026-10-22', inicio: 14 * 60, fim: 15 * 60 + 30 });
      expect(horarioDoItemDoCalendario(movido)).toBe('14:00 – 15:30');
      expect(movido.chave).toBe(item.chave);
      expect(faixaDoItem(movido)).toEqual({ data: '2026-10-22', inicio: 840, fim: 930 });
      expect(itensDoPeriodo([movido], '2026-10-22', '2026-10-22')).toHaveLength(1);
    }
  });
  it('até a meia-noite continua no mesmo dia', () => {
    const movido = itemNaFaixa(evento('09:00', '10:00'), { data: DIA, inicio: 1380, fim: 1440 });
    expect(movido.fim).toBe(instanteDeBrasilia('2026-10-21', '00:00'));
    expect(movido.dataFim).toBe(DIA);
  });
});

describe('itensNoHorario', () => {
  it('acha o que a faixa cobre, sem o próprio item, o cancelado e o que só encosta', () => {
    const itens = [compromisso('1', '09:00', '10:00'), compromisso('2', '10:00', '11:00'), compromisso('3', '09:30', '10:30', { cancelado: true }), evento('09:45', '10:15')];
    expect(itensNoHorario(itens, 'compromisso:1', { data: DIA, inicio: 540, fim: 600 }).map((i) => i.chave)).toEqual([itens[3].chave]);
    expect(itensNoHorario(itens, null, { data: DIA, inicio: 600, fim: 660 })).toHaveLength(2);
  });
});
