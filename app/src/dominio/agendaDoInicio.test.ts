import type { AgendaPessoal, Compromisso, OcorrenciaDeEvento } from '../api/agendaTipos';
import {
  AGENDA_ANIVERSARIOS, agendasDoFiltroDoInicio, agendasEscondidasNoFiltro, avisoDeFalhaParcial, COR_DOS_ANIVERSARIOS, diaDaAgenda, diasDosAniversariosDaAgenda, type DiaDoMesDaAgenda,
  type FontesDaAgendaDoInicio, itensDaAgendaDoInicio, mesDaAgenda, ocultasDoInicio, periodoDaAgendaDoInicio, periodoDoMesNaGrade, proximosDaAgenda, tituloDoCompromisso, tituloDoDiaDaAgenda,
  type AniversarianteDaAgenda,
} from './agendaDoInicio';
import { instanteDeBrasilia } from './agendaPresencial';
import { somarDias } from './formatos';

// 30/11/2026 é segunda-feira; 06/12/2026, domingo.
const HOJE = '2026-11-30';

function compromisso(id: string, data: string, hora: string, horaFim: string, extra: Partial<Compromisso> = {}): Compromisso {
  const inicio = instanteDeBrasilia(data, hora);
  const fim = instanteDeBrasilia(horaFim > hora ? data : addDia(data), horaFim);
  return {
    id, responsavelId: null, responsavelNome: null, inicio, fim, data, hora, horaFim, duracaoMinutos: 60, local: null, observacao: null,
    cancelado: false, versao: 0, serieId: null, tipo: 'OUTRO', ocorrenciaDaSerie: null, totalDaSerie: null, lembretesMinutos: [],
    participantes: [{ id: 'al1', nome: 'Maria', situacao: 'AGENDADO' }], ...extra,
  };
}

function addDia(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function evento(eventoId: string, data: string, hora: string | null, horaFim: string | null, extra: Partial<OcorrenciaDeEvento> = {}): OcorrenciaDeEvento {
  const diaInteiro = hora === null;
  return {
    eventoId, agendaId: 'ag1', dataOriginal: data, data, hora, horaFim, diaInteiro, titulo: `Evento ${eventoId}`, local: null, descricao: null,
    recorrente: false, lembretesMinutos: [],
    inicio: instanteDeBrasilia(data, hora ?? '00:00'), fim: diaInteiro ? instanteDeBrasilia(addDia(data), '00:00') : instanteDeBrasilia(data, horaFim ?? '00:00'),
    ...extra,
  };
}

const aniv = (alunoId: string, nome: string, dia: number, mes: number): AniversarianteDaAgenda => ({ alunoId, nome, dia, mes });
const PESSOAL: AgendaPessoal = { id: 'ag1', nome: 'Pessoal', cor: 'TURQUESA', versao: 0 };

const proximos = (f: FontesDaAgendaDoInicio, limite?: number) => proximosDaAgenda(itensDaAgendaDoInicio(f), f.hoje, limite);
const titulos = (r: ReturnType<typeof proximos>) => r.dias.flatMap((d) => d.itens.map((i) => i.titulo));

describe('janela', () => {
  it('o mês na grade: do dia 1 ao domingo da última semana', () => {
    expect(periodoDoMesNaGrade('2026-12')).toEqual({ de: '2026-12-01', ate: '2027-01-03' });
    expect(periodoDoMesNaGrade('2026-02')).toEqual({ de: '2026-02-01', ate: '2026-03-01' });
    expect(periodoDoMesNaGrade('2027-02')).toEqual({ de: '2027-02-01', ate: '2027-02-28' });
  });

  it('o pedido cobre a grade do mês de hoje e os próximos 30 dias, passando da virada do mês e do ano', () => {
    expect(periodoDaAgendaDoInicio('2026-12-21')).toEqual({ de: '2026-12-01', ate: '2027-01-20' });
    expect(periodoDaAgendaDoInicio('2026-12-01')).toEqual({ de: '2026-12-01', ate: '2027-01-03' });
  });

  it('nunca passa dos 62 dias da API nem dos 38 dos aniversários', () => {
    for (let i = 0; i < 366 * 4; i++) {
      const hoje = somarDias('2026-01-01', i);
      const { de, ate } = periodoDaAgendaDoInicio(hoje);
      expect(somarDias(de, 61) >= ate).toBe(true);
      expect(ate >= somarDias(hoje, 30)).toBe(true);
      expect(diasDosAniversariosDaAgenda(hoje)).toBeLessThanOrEqual(38);
      expect(diasDosAniversariosDaAgenda(hoje)).toBeGreaterThanOrEqual(30);
    }
  });
});

describe('título do compromisso', () => {
  it('um aluno: o nome; vários: "N alunos"', () => {
    const c = compromisso('c', HOJE, '10:00', '11:00');
    expect(tituloDoCompromisso(c)).toBe('Maria');
    expect(tituloDoCompromisso({ participantes: [...c.participantes, { id: 'b', nome: 'Bia', situacao: 'AGENDADO' }, { id: 'c', nome: 'Cris', situacao: 'AGENDADO' }] })).toBe('3 alunos');
  });
});

describe('Próximos (30 dias)', () => {
  it('sem nada: nenhum dia', () => {
    expect(proximos({ hoje: HOJE })).toEqual({ dias: [], total: 0, soAniversarios: false });
  });

  it('um compromisso de janeiro aparece em 21/12; o do 31º dia não', () => {
    const r = proximos({ hoje: '2026-12-21', compromissos: [compromisso('a', '2027-01-20', '10:00', '11:00'), compromisso('b', '2027-01-21', '10:00', '11:00')] });
    expect(r.total).toBe(1);
    expect(r.dias).toEqual([expect.objectContaining({ data: '2027-01-20', titulo: 'qua. 20/01', rotulo: 'quarta-feira, 20 de janeiro' })]);
  });

  it('agrupa por dia: "Hoje", "Amanhã" e "sex. 25/12"', () => {
    expect(['2026-12-21', '2026-12-22', '2026-12-25'].map((d) => tituloDoDiaDaAgenda(d, '2026-12-21'))).toEqual(['Hoje', 'Amanhã', 'sex. 25/12']);
    const r = proximos({ hoje: HOJE, compromissos: [compromisso('b', '2026-12-01', '10:00', '11:00'), compromisso('a', HOJE, '17:00', '18:00'), compromisso('c', HOJE, '08:00', '09:00')] });
    expect(r.dias.map((d) => [d.titulo, d.rotulo, d.itens.map((i) => i.horario)])).toEqual([
      ['Hoje', 'segunda-feira, 30 de novembro, hoje', ['08:00 – 09:00', '17:00 – 18:00']], ['Amanhã', 'terça-feira, 1 de dezembro', ['10:00 – 11:00']],
    ]);
  });

  it('só aniversários: diz; um compromisso além dos 5 mostrados já conta', () => {
    const seis = Array.from({ length: 6 }, (_, i) => aniv(`a${i}`, `Nome ${i}`, i + 1, 12));
    expect(proximos({ hoje: HOJE, aniversariantes: seis }).soAniversarios).toBe(true);
    expect(proximos({ hoje: HOJE, aniversariantes: seis, compromissos: [compromisso('c', '2026-12-20', '10:00', '11:00')] }).soAniversarios).toBe(false);
  });

  it('mostra até 5 e conta todos', () => {
    const r = proximos({ hoje: HOJE, compromissos: Array.from({ length: 12 }, (_, i) => compromisso(`c${i}`, somarDias(HOJE, i), '10:00', '11:00')) });
    expect(r.total).toBe(12);
    expect(r.dias).toHaveLength(5);
  });

  it('no dia: aniversário, dia inteiro e depois por horário; o evento leva a cor da agenda pessoal', () => {
    const r = proximos({
      hoje: HOJE, agendas: [PESSOAL], aniversariantes: [aniv('a1', 'Zeca', 2, 12)],
      compromissos: [compromisso('tarde', '2026-12-02', '15:00', '16:00'), compromisso('manha', '2026-12-02', '08:00', '09:00')],
      eventos: [evento('livre', '2026-12-02', null, null)],
    });
    expect(r.dias[0].itens.map((i) => [i.titulo, i.horario, i.cor])).toEqual([
      ['Zeca', null, COR_DOS_ANIVERSARIOS], ['Evento livre', 'Dia inteiro', 'TURQUESA'], ['Maria', '08:00 – 09:00', 'INDIGO'], ['Maria', '15:00 – 16:00', 'INDIGO'],
    ]);
  });

  it('o item que começou antes de hoje aparece em hoje', () => {
    const r = proximos({
      hoje: HOJE, agendas: [PESSOAL], compromissos: [compromisso('noite', '2026-11-29', '23:30', '00:30')],
      eventos: [evento('viagem', '2026-11-28', null, null, { fim: instanteDeBrasilia('2026-12-02', '00:00') })],
    });
    expect(r.dias.map((d) => d.titulo)).toEqual(['Hoje']);
    expect(r.dias[0].itens.map((i) => i.chave)).toEqual(['evento:viagem:2026-11-28', 'compromisso:noite']);
  });

  it('tira cancelados, o que já terminou e as agendas escondidas', () => {
    const fontes: FontesDaAgendaDoInicio = {
      hoje: HOJE, eventos: [evento('e', HOJE, '12:00', '13:00')], aniversariantes: [aniv('a', 'Ana', 1, 12)], agendas: [PESSOAL],
      compromissos: [compromisso('x', HOJE, '10:00', '11:00', { cancelado: true }), compromisso('ontem', '2026-11-29', '10:00', '11:00'), compromisso('c', HOJE, '10:00', '11:00')],
    };
    expect(titulos(proximos(fontes))).toEqual(['Maria', 'Evento e', 'Ana']);
    expect(titulos(proximos({ ...fontes, ocultas: ['compromissos'] }))).toEqual(['Evento e', 'Ana']);
    expect(titulos(proximos({ ...fontes, ocultas: ['ag1', AGENDA_ANIVERSARIOS] }))).toEqual(['Maria']);
  });
});

describe('calendário do mês', () => {
  const itens = itensDaAgendaDoInicio({
    hoje: '2026-12-21', agendas: [PESSOAL], aniversariantes: [aniv('a', 'Ana', 25, 12)],
    compromissos: [compromisso('c1', '2026-12-25', '10:00', '11:00'), compromisso('c2', '2026-12-25', '14:00', '15:00'), compromisso('jan', '2027-01-02', '10:00', '11:00')],
    eventos: [evento('viagem', '2026-12-25', null, null, { fim: instanteDeBrasilia('2026-12-28', '00:00') })],
  });
  const semanas = mesDaAgenda('2026-12', itens, '2026-12-21');
  const dia = (data: string) => semanas.flat().find((d): d is DiaDoMesDaAgenda => d?.data === data)!;

  it('começa na segunda, com casa vazia antes do dia 1 e o mês seguinte apagado no fim', () => {
    expect(semanas.every((s) => s.length === 7)).toBe(true);
    expect(semanas[0].map((d) => d?.dia ?? null)).toEqual([null, 1, 2, 3, 4, 5, 6]);
    expect(semanas.at(-1)!.map((d) => [d?.dia, d?.doMes])).toEqual([[28, true], [29, true], [30, true], [31, true], [1, false], [2, false], [3, false]]);
  });

  it('um ponto por agenda no dia (não por item), nos dias do evento longo, e hoje marcado', () => {
    expect(dia('2026-12-25').cores).toEqual([COR_DOS_ANIVERSARIOS, 'TURQUESA', 'INDIGO']);
    expect(dia('2026-12-25').rotulo).toBe('sexta-feira, 25 de dezembro, 4 itens');
    expect(dia('2026-12-27').cores).toEqual(['TURQUESA']);
    expect(dia('2026-12-28').cores).toEqual([]);
    expect(dia('2027-01-02')).toMatchObject({ doMes: false, cores: ['INDIGO'] });
    expect(dia('2026-12-21')).toMatchObject({ hoje: true, rotulo: 'segunda-feira, 21 de dezembro, hoje' });
  });

  it('o dia tocado traz os itens dele, até 5, e conta todos', () => {
    expect(diaDaAgenda(itens, '2026-12-26', '2026-12-21').dia).toMatchObject({ titulo: 'sáb. 26/12', itens: [expect.objectContaining({ titulo: 'Evento viagem' })] });
    const r = diaDaAgenda(itens, '2026-12-25', '2026-12-21', 2);
    expect([r.dia.itens.length, r.total]).toEqual([2, 4]);
  });
});

describe('filtro de agendas', () => {
  it('compromissos, aniversários e as pessoais, sem atualizações', () => {
    const lista = agendasDoFiltroDoInicio([PESSOAL], [AGENDA_ANIVERSARIOS], true);
    expect(lista.map((a) => [a.chave, a.nome, a.visivel])).toEqual([['compromissos', 'Compromissos com alunos', true], [AGENDA_ANIVERSARIOS, 'Aniversários', false], ['ag1', 'Pessoal', true]]);
    expect(agendasEscondidasNoFiltro(lista)).toBe(1);
    expect(agendasDoFiltroDoInicio([PESSOAL], [], false).map((a) => a.chave)).toEqual(['compromissos', 'ag1']);
  });

  it('ocultasDoInicio mantém a dos aniversários e tira a pessoal apagada; sem a lista, vale a gravada', () => {
    expect(ocultasDoInicio(['apagada', AGENDA_ANIVERSARIOS, 'ag1', 'compromissos'], [PESSOAL])).toEqual([AGENDA_ANIVERSARIOS, 'ag1', 'compromissos']);
    expect(ocultasDoInicio(['apagada'], null)).toEqual(['apagada']);
  });
});

describe('aviso de falha parcial', () => {
  it('diz o que faltou', () => {
    expect(avisoDeFalhaParcial([])).toBeNull();
    expect(avisoDeFalhaParcial(['eventos'])).toBe('Não carregaram os eventos pessoais.');
    expect(avisoDeFalhaParcial(['compromissos', 'aniversarios'])).toBe('Não carregaram os compromissos com alunos e os aniversários.');
  });
});
