import type { AgendaPessoal, Compromisso, OcorrenciaDeEvento } from '../api/agendaTipos';
import {
  AGENDA_ANIVERSARIOS, agendasDoFiltroDoInicio, agendasEscondidasNoFiltro, avisoDeFalhaParcial, COR_DOS_ANIVERSARIOS, montarAgendaDoInicio,
  ocultasDoInicio, periodoDaAgendaDoInicio, tituloDoCompromisso, type AniversarianteDaAgenda,
} from './agendaDoInicio';
import { instanteDeBrasilia } from './agendaPresencial';

// 30/11/2026 é segunda-feira; 06/12/2026, domingo.
const HOJE = '2026-11-30';

function compromisso(id: string, data: string, hora: string, horaFim: string, extra: Partial<Compromisso> = {}): Compromisso {
  const inicio = instanteDeBrasilia(data, hora);
  const fim = instanteDeBrasilia(horaFim > hora ? data : addDia(data), horaFim);
  return {
    id, responsavelId: null, responsavelNome: null, inicio, fim, data, hora, horaFim, duracaoMinutos: 60, local: null, observacao: null,
    cancelado: false, versao: 0, serieId: null, ocorrenciaDaSerie: null, totalDaSerie: null, lembretesMinutos: [],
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

describe('janela', () => {
  it('vai de hoje a hoje + 13', () => {
    expect(periodoDaAgendaDoInicio(HOJE)).toEqual({ de: '2026-11-30', ate: '2026-12-13' });
  });
});

describe('título do compromisso', () => {
  it('um aluno: o nome; vários: "N alunos"', () => {
    const c = compromisso('c', HOJE, '10:00', '11:00');
    expect(tituloDoCompromisso(c)).toBe('Maria');
    expect(tituloDoCompromisso({ participantes: [...c.participantes, { id: 'b', nome: 'Bia', situacao: 'AGENDADO' }, { id: 'c', nome: 'Cris', situacao: 'AGENDADO' }] })).toBe('3 alunos');
  });
});

describe('montarAgendaDoInicio', () => {
  it('sem nada: vazia, sem meses', () => {
    expect(montarAgendaDoInicio({ hoje: HOJE })).toEqual({ meses: [], total: 0, vazia: true });
  });

  it('agrupa por mês e dia, marca hoje e esconde os dias vazios', () => {
    const r = montarAgendaDoInicio({
      hoje: HOJE,
      compromissos: [compromisso('c1', HOJE, '17:50', '18:50'), compromisso('c2', '2026-12-06', '09:00', '10:00')],
      eventos: [evento('e1', '2026-12-06', null, null)],
      agendas: [PESSOAL],
    });
    expect(r.meses.map((m) => m.titulo)).toEqual(['Novembro', 'Dezembro']);
    const [nov, dez] = r.meses;
    expect(nov.dias).toHaveLength(1);
    expect(nov.dias[0]).toMatchObject({ data: HOJE, curto: 'seg.', numero: 30, hoje: true, rotulo: 'segunda-feira, 30 de novembro, hoje' });
    expect(nov.dias[0].itens[0]).toMatchObject({ titulo: 'Maria', horario: '17:50 – 18:50', cor: 'INDIGO' });
    expect(dez.dias).toHaveLength(1);
    expect(dez.dias[0]).toMatchObject({ curto: 'dom.', numero: 6, hoje: false, rotulo: 'domingo, 6 de dezembro' });
    // Dia inteiro antes do horário; o evento leva a cor da agenda pessoal.
    expect(dez.dias[0].itens.map((i) => [i.titulo, i.horario, i.cor])).toEqual([['Evento e1', 'Dia inteiro', 'TURQUESA'], ['Maria', '09:00 – 10:00', 'INDIGO']]);
    expect(r).toMatchObject({ total: 3, vazia: false });
  });

  it('ordena por início dentro do dia, com o aniversário primeiro', () => {
    const r = montarAgendaDoInicio({
      hoje: HOJE,
      compromissos: [compromisso('tarde', '2026-12-02', '15:00', '16:00'), compromisso('manha', '2026-12-02', '08:00', '09:00')],
      eventos: [evento('meio', '2026-12-02', '12:00', '13:00')],
      aniversariantes: [aniv('a1', 'Zeca', 2, 12)],
      agendas: [PESSOAL],
    });
    expect(r.meses[0].dias[0].itens.map((i) => i.horario ?? i.titulo)).toEqual(['Zeca', '08:00 – 09:00', '12:00 – 13:00', '15:00 – 16:00']);
  });

  it('aniversário: sem horário, cor própria, filtra a janela de 14 dias (a API manda 15)', () => {
    const r = montarAgendaDoInicio({
      hoje: HOJE,
      aniversariantes: [aniv('a1', 'Ana', 30, 11), aniv('a2', 'Fora', 14, 12), aniv('a3', 'Última', 13, 12)],
    });
    const itens = r.meses.flatMap((m) => m.dias.flatMap((d) => d.itens));
    expect(itens.map((i) => [i.titulo, i.data, i.horario, i.cor, i.tipo])).toEqual([
      ['Ana', HOJE, null, COR_DOS_ANIVERSARIOS, 'aniversario'],
      ['Última', '2026-12-13', null, COR_DOS_ANIVERSARIOS, 'aniversario'],
    ]);
  });

  it('"3 alunos" no compromisso com vários alunos', () => {
    const c = compromisso('c', HOJE, '10:00', '11:00', {
      participantes: [{ id: 'a', nome: 'Ana', situacao: 'AGENDADO' }, { id: 'b', nome: 'Bia', situacao: 'AGENDADO' }, { id: 'c', nome: 'Cris', situacao: 'AGENDADO' }],
    });
    const item = montarAgendaDoInicio({ hoje: HOJE, compromissos: [c] }).meses[0].dias[0].itens[0];
    expect(item.titulo).toBe('3 alunos');
  });

  it('limita a 8 itens e guarda o total da janela', () => {
    const compromissos = Array.from({ length: 10 }, (_, i) => compromisso(`c${i}`, '2026-12-01', `${String(8 + i).padStart(2, '0')}:00`, `${String(9 + i).padStart(2, '0')}:00`));
    const r = montarAgendaDoInicio({ hoje: HOJE, compromissos });
    expect(r.meses[0].dias[0].itens).toHaveLength(8);
    expect(r).toMatchObject({ total: 10, vazia: false });
  });

  it('o item que começou antes de hoje aparece em hoje, sem dia anterior', () => {
    const r = montarAgendaDoInicio({
      hoje: HOJE,
      compromissos: [compromisso('noite', '2026-11-29', '23:30', '00:30')],
      eventos: [evento('viagem', '2026-11-28', null, null, { fim: instanteDeBrasilia('2026-12-02', '00:00') })],
      agendas: [PESSOAL],
    });
    expect(r.meses).toHaveLength(1);
    expect(r.meses[0].dias.map((d) => d.data)).toEqual([HOJE]);
    expect(r.meses[0].dias[0].itens.map((i) => i.chave)).toEqual(['evento:viagem:2026-11-28', 'compromisso:noite']);
  });

  it('tira cancelados, o que já terminou e o que passa da janela', () => {
    const r = montarAgendaDoInicio({
      hoje: HOJE,
      compromissos: [
        compromisso('cancelado', HOJE, '10:00', '11:00', { cancelado: true }),
        compromisso('ontem', '2026-11-29', '10:00', '11:00'),
        compromisso('longe', '2026-12-14', '10:00', '11:00'),
        compromisso('ok', '2026-12-13', '10:00', '11:00'),
      ],
    });
    expect(r.meses.flatMap((m) => m.dias.flatMap((d) => d.itens.map((i) => i.chave)))).toEqual(['compromisso:ok']);
  });

  it('respeita as agendas escondidas (compromissos, pessoais e aniversários)', () => {
    const fontes = {
      hoje: HOJE, compromissos: [compromisso('c', HOJE, '10:00', '11:00')], eventos: [evento('e', HOJE, '12:00', '13:00')],
      aniversariantes: [aniv('a', 'Ana', 1, 12)], agendas: [PESSOAL],
    };
    const titulos = (ocultas: string[]) => montarAgendaDoInicio({ ...fontes, ocultas }).meses.flatMap((m) => m.dias.flatMap((d) => d.itens.map((i) => i.titulo)));
    expect(titulos([])).toEqual(['Maria', 'Evento e', 'Ana']);
    expect(titulos(['compromissos'])).toEqual(['Evento e', 'Ana']);
    expect(titulos(['ag1', AGENDA_ANIVERSARIOS])).toEqual(['Maria']);
  });

  it('virada de ano: o mês de janeiro leva o ano', () => {
    const r = montarAgendaDoInicio({
      hoje: '2026-12-28',
      compromissos: [compromisso('a', '2026-12-31', '10:00', '11:00'), compromisso('b', '2027-01-02', '10:00', '11:00')],
      aniversariantes: [aniv('x', 'Ano Novo', 1, 1)],
    });
    expect(r.meses.map((m) => m.titulo)).toEqual(['Dezembro', 'Janeiro de 2027']);
    expect(r.meses[1].dias.map((d) => [d.data, d.curto, d.numero])).toEqual([['2027-01-01', 'sex.', 1], ['2027-01-02', 'sáb.', 2]]);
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
