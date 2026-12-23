/** @jest-environment ./src/dominio/ambienteComFuso.apoioTeste.js */
import type { AvisoDeCompromisso, Compromisso, CompromissoDoAluno, OcorrenciaDeEvento } from '../api/agendaTipos';
import { colunaDoDia, horaDoPontoDaGrade, itemDeCompromisso, itemDeEvento, minutoDoDiaEmBrasilia, minutoInicialDaGrade } from './agendaCalendario';
import { textoDoQuando } from './agendaItem';
import { dataEmBrasilia, horaEmBrasilia, instanteDeBrasilia, metadadosDoCompromisso, textosDoCompromissoDoAluno } from './agendaPresencial';
import { textoDoAviso } from './paraFazer';

/**
 * A hora da Agenda é sempre a de Brasília, com o aparelho em qualquer fuso (lote-03-12, D6). O `jest.global.js` fixa
 * `TZ=America/Sao_Paulo` para a suíte toda; aqui o fuso do processo é trocado de propósito (`trocarFusoDoAparelho`, do
 * ambiente `ambienteComFuso.apoioTeste.js`), e a guarda confere que o aparelho está mesmo noutro fuso (senão não prova nada). Caso: compromisso marcado às 05:00 de Brasília em 10/12/2026, como a
 * API o devolve (`inicio` 08:00Z, `hora` "05:00").
 */

const DIA = '2026-12-10';
const HOJE = '2026-12-09';
const INICIO = '2026-12-10T08:00:00Z';
const FIM = '2026-12-10T09:00:00Z';

const COMPROMISSO: Compromisso = {
  id: 'c1', responsavelId: 'r1', responsavelNome: 'Ana Fictícia', inicio: INICIO, fim: FIM, data: DIA, hora: '05:00', horaFim: '06:00',
  duracaoMinutos: 60, local: 'Sala 2', observacao: null, cancelado: false, participantes: [{ id: 'a1', nome: 'Bruno Exemplo', situacao: 'AGENDADO' }],
  versao: 0, serieId: null, tipo: 'OUTRO', ocorrenciaDaSerie: null, totalDaSerie: null, lembretesMinutos: [30],
};
const DO_ALUNO: CompromissoDoAluno = {
  id: 'c1', inicio: INICIO, fim: FIM, data: DIA, hora: '05:00', horaFim: '06:00', duracaoMinutos: 60, local: 'Sala 2', situacao: 'AGENDADO',
  responsavelNome: 'Ana Fictícia', lembretesMinutos: [30],
};
const AVISO: AvisoDeCompromisso = { id: 'v1', tipo: 'NOVO', inicio: INICIO, responsavelNome: 'Ana Fictícia' };
const EVENTO: OcorrenciaDeEvento = {
  eventoId: 'e1', agendaId: 'g1', dataOriginal: DIA, data: DIA, hora: '05:00', horaFim: '06:00', inicio: INICIO, fim: FIM, diaInteiro: false,
  titulo: 'Leitura fictícia', local: null, descricao: null, recorrente: false, lembretesMinutos: [],
};
// Dia inteiro: a API manda o começo do dia e o do seguinte em Brasília (03:00Z), nunca a meia-noite UTC.
const DIA_INTEIRO: OcorrenciaDeEvento = {
  ...EVENTO, eventoId: 'e2', hora: null, horaFim: null, inicio: '2026-12-10T03:00:00Z', fim: '2026-12-11T03:00:00Z', diaInteiro: true,
};

declare const trocarFusoDoAparelho: (fuso: string) => void;

describe.each(['UTC', 'Asia/Tokyo', 'America/New_York'])('agenda com o aparelho em %s', (fuso) => {
  beforeAll(() => trocarFusoDoAparelho(fuso));

  it('o aparelho está mesmo fora de Brasília (guarda)', () => {
    expect(new Date(INICIO).getTimezoneOffset()).not.toBe(180);
    expect(new Date(INICIO).getHours()).not.toBe(5);
  });

  it('instante e hora de Brasília, nos dois sentidos', () => {
    expect(instanteDeBrasilia(DIA, '05:00')).toBe('2026-12-10T08:00:00.000Z');
    expect(horaEmBrasilia(INICIO)).toBe('05:00');
    expect(dataEmBrasilia(INICIO)).toBe(DIA);
    expect(minutoDoDiaEmBrasilia(INICIO)).toBe(300);
  });

  it('agenda completa: o bloco fica às 05:00 na grade e o texto diz 05:00 – 06:00', () => {
    const item = itemDeCompromisso(COMPROMISSO);
    expect(item.data).toBe(DIA);
    const [segmento] = colunaDoDia([item], DIA, { alturaPorHora: 48 }).segmentos;
    expect([segmento.minutoInicio, segmento.minutoFim, segmento.topo]).toEqual([300, 360, 5 * 48]);
    expect(minutoInicialDaGrade([item], [DIA])).toBe(240);
    expect(horaDoPontoDaGrade(5 * 48, 48)).toBe('05:00');
    expect(textoDoQuando({ data: DIA, diaInteiro: false, hora: COMPROMISSO.hora, horaFim: COMPROMISSO.horaFim }, HOJE)).toContain('05:00 – 06:00');
    expect(metadadosDoCompromisso(COMPROMISSO)).toContain('05:00 – 06:00');
  });

  it('evento com horário às 05:00 e dia inteiro no dia certo', () => {
    expect(colunaDoDia([itemDeEvento(EVENTO)], DIA, { alturaPorHora: 48 }).segmentos[0].minutoInicio).toBe(300);
    const inteiro = itemDeEvento(DIA_INTEIRO);
    expect([inteiro.data, inteiro.dataFim]).toEqual([DIA, DIA]);
    expect(colunaDoDia([inteiro], DIA, { alturaPorHora: 48 }).diaInteiro).toHaveLength(1);
    expect(colunaDoDia([inteiro], HOJE, { alturaPorHora: 48 }).diaInteiro).toHaveLength(0);
  });

  it('aluno: a aba de compromissos e o aviso dizem 05:00', () => {
    expect(textosDoCompromissoDoAluno(DO_ALUNO, HOJE).titulo).toContain('05:00 – 06:00');
    expect(textoDoAviso(AVISO, HOJE)).toBe('Novo compromisso: 10/12 às 05:00 com Ana Fictícia');
  });
});
