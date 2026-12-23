import type { Compromisso, OcorrenciaDeEvento } from '../api/agendaTipos';
import type { AtualizacaoDaLista } from '../api/tipos';
import { colunaDoDia, itemDeAtualizacao, itemDeCompromisso, itemDeEvento, itemDeRetorno, type ItemDoCalendario } from './agendaCalendario';
import { estadoDoItem, horasDaGrade, intensidadeDoDia, linhasDaCelula, linhasQueCabem } from './agendaPorDia';
import { instanteDeBrasilia } from './agendaPresencial';

const HOJE = '2026-10-19';
const atualizacao = (n: number, extra: Partial<AtualizacaoDaLista> = {}): ItemDoCalendario => itemDeAtualizacao({
  id: `at${n}`, pastaId: `p${n}`, alunoId: `al${n}`, nomeAluno: `Aluno ${n}`, dataAtualizacao: HOJE, fase: 'ABERTA', diasParaData: 0, diasDeAtraso: 0, atrasoAte: null, ...extra,
})!;
const compromisso = (situacao: 'AGENDADO' | 'REALIZADO' | 'CANCELADO' | 'FALTOU', cancelado = false): ItemDoCalendario => itemDeCompromisso({
  id: 'k1', responsavelId: 'u1', responsavelNome: 'T', participantes: [{ id: 'a1', nome: 'Ana', situacao }], cancelado, serieId: null, tipo: 'OUTRO', ocorrenciaDaSerie: null, totalDaSerie: null,
  inicio: instanteDeBrasilia(HOJE, '09:00'), fim: instanteDeBrasilia(HOJE, '10:00'), data: HOJE, hora: '09:00', horaFim: '10:00', duracaoMinutos: 60, local: null, observacao: null,
  versao: 0, lembretesMinutos: [],
} as Compromisso);
const evento = (id: string, de: string, ate: string, dia = HOJE, diaFim = dia): ItemDoCalendario => itemDeEvento({
  eventoId: id, agendaId: 'g1', dataOriginal: dia, data: dia, hora: de, horaFim: ate, inicio: instanteDeBrasilia(dia, de), fim: instanteDeBrasilia(diaFim, ate), diaInteiro: false,
  titulo: id, local: null, descricao: null, recorrente: false, lembretesMinutos: [],
} as OcorrenciaDeEvento);

describe('estadoDoItem', () => {
  it('concluída, cancelada, atrasada e adiada; o resto não tem estado', () => {
    expect(estadoDoItem(compromisso('REALIZADO'))).toBe('concluida');
    expect(estadoDoItem(compromisso('CANCELADO', true))).toBe('cancelada');
    expect(estadoDoItem(compromisso('AGENDADO'))).toBeNull();
    expect(estadoDoItem(compromisso('FALTOU'))).toBeNull();
    expect(estadoDoItem(atualizacao(1, { fase: 'REVISADA' }))).toBe('concluida');
    expect(estadoDoItem(atualizacao(1, { fase: 'ATRASADA', diasDeAtraso: 3 }))).toBe('atrasada');
    // Adiou e mesmo assim passou da nova data: atrasada vence.
    expect(estadoDoItem(atualizacao(1, { fase: 'ATRASADA', atrasoAte: '2026-10-18' }))).toBe('atrasada');
    expect(estadoDoItem(atualizacao(1, { atrasoAte: '2026-10-20' }))).toBe('adiada');
    expect(estadoDoItem(atualizacao(1))).toBeNull();
    expect(estadoDoItem(evento('e', '09:00', '10:00'))).toBeNull();
    const retorno = { id: 't1', descricao: 'Ligar para fechar', data: HOJE, responsavelId: null, responsavelNome: null, concluidoEm: null, concluidoPorNome: null, criadoEm: '2026-10-10T13:00:00Z', versao: 2, inscricaoId: 'i1', inscricaoNome: 'Célia Fictícia', situacao: 'EM_CONTATO', atrasado: false } as const;
    expect(estadoDoItem(itemDeRetorno(retorno))).toBeNull();
    expect(estadoDoItem(itemDeRetorno({ ...retorno, atrasado: true }))).toBe('atrasada');
  });
});

describe('célula do Mês', () => {
  it('quantas linhas cabem na altura, nunca menos de duas', () => {
    expect(linhasQueCabem(0, 24, 2)).toBe(2);
    expect(linhasQueCabem(76, 24, 2)).toBe(3);
    expect(linhasQueCabem(75, 24, 2)).toBe(2);
    expect(linhasQueCabem(206, 24, 2)).toBe(8);
  });

  it('onze atualizações viram uma linha e os outros itens seguem à vista', () => {
    const onze = Array.from({ length: 11 }, (_, i) => atualizacao(i));
    const dia = [...onze, compromisso('AGENDADO')];
    const agrupada = linhasDaCelula(dia, 3, true);
    expect(agrupada.grupo).toHaveLength(11);
    expect(agrupada.visiveis.map((i) => i.origem)).toEqual(['COMPROMISSO']);
    expect(agrupada.mais).toBe(0);
    const solta = linhasDaCelula(dia, 3, false);
    expect(solta.grupo).toBeNull();
    expect(solta.visiveis).toHaveLength(2);
    expect(solta.mais).toBe(10);
  });

  it('duas atualizações não agrupam; com o grupo e uma linha só, o resto inteiro vai no "+N"', () => {
    expect(linhasDaCelula([atualizacao(1), atualizacao(2)], 2, true)).toMatchObject({ grupo: null, mais: 0 });
    const dia = [1, 2, 3].map((n) => atualizacao(n)).concat(evento('a', '08:00', '09:00'), evento('b', '10:00', '11:00'));
    expect(linhasDaCelula(dia, 2, true)).toMatchObject({ visiveis: [], mais: 2 });
  });
});

describe('horasDaGrade', () => {
  const h = { inicio: 6, fim: 22 };
  const semEscolha = { antes: null, depois: null };
  const fechada = { aberta: false, itens: [] };
  it('mostra o horário de trabalho e recolhe o resto; a pessoa abre e recolhe', () => {
    expect(horasDaGrade([evento('a', '09:00', '10:00')], [HOJE], h, semEscolha)).toEqual({ de: 6, ate: 22, antes: fechada, depois: fechada });
    expect(horasDaGrade([], [HOJE], h, { antes: true, depois: false })).toEqual({ de: 0, ate: 22, antes: { aberta: true, itens: [] }, depois: fechada });
  });

  it('abre sozinha com algo marcado fora; recolhida pela pessoa, continua dizendo o que há ali', () => {
    const cedo = evento('a', '04:30', '05:00');
    const tarde = evento('b', '21:30', '22:30');
    expect(horasDaGrade([cedo], [HOJE], h, semEscolha)).toEqual({ de: 0, ate: 22, antes: { aberta: true, itens: [cedo] }, depois: fechada });
    expect(horasDaGrade([tarde], [HOJE], h, semEscolha)).toEqual({ de: 6, ate: 24, antes: fechada, depois: { aberta: true, itens: [tarde] } });
    expect(horasDaGrade([cedo, tarde], [HOJE], h, { antes: false, depois: false }))
      .toEqual({ de: 6, ate: 22, antes: { aberta: false, itens: [cedo] }, depois: { aberta: false, itens: [tarde] } });
    // De outro dia não conta.
    expect(horasDaGrade([cedo], ['2026-10-20'], h, semEscolha).antes).toEqual(fechada);
    // Encostar na borda não abre.
    expect(horasDaGrade([evento('a', '06:00', '22:00')], [HOJE], h, semEscolha)).toMatchObject({ de: 6, ate: 22 });
    // O que atravessa a meia-noite abre o fim de um dia e o começo do outro.
    expect(horasDaGrade([evento('a', '23:30', '00:30', HOJE, '2026-10-20')], [HOJE, '2026-10-20'], h, semEscolha)).toMatchObject({ de: 0, ate: 24 });
  });

  it('dia inteiro no horário de trabalho: sem faixas', () => {
    expect(horasDaGrade([], [HOJE], { inicio: 0, fim: 24 }, semEscolha)).toEqual({ de: 0, ate: 24, antes: null, depois: null });
  });

  it('o bloco conta a partir da primeira hora desenhada e não passa do fim dela', () => {
    const opcoes = { alturaPorHora: 48, alturaMinima: 44, horas: { de: 6, ate: 22 } };
    expect(colunaDoDia([evento('a', '09:00', '10:00')], HOJE, opcoes).segmentos[0].topo).toBe(3 * 48);
    const noFim = colunaDoDia([evento('a', '21:50', '22:00')], HOJE, opcoes).segmentos[0];
    expect(noFim.topo + noFim.altura).toBe(16 * 48);
    // Horas recolhidas com algo marcado: o que está todo nelas não aparece e o que passa da borda mostra só o pedaço à vista.
    expect(colunaDoDia([evento('a', '04:30', '05:30'), evento('b', '22:00', '23:00')], HOJE, opcoes).segmentos).toHaveLength(0);
    const cortado = colunaDoDia([evento('a', '05:00', '08:00')], HOJE, opcoes).segmentos[0];
    expect([cortado.topo, cortado.altura]).toEqual([0, 2 * 48]);
  });
});

it('intensidade do Ano por quantidade', () => {
  expect([0, 1, 2, 3, 4, 6, 7, 30].map(intensidadeDoDia)).toEqual([0, 1, 2, 2, 3, 3, 4, 4]);
});
