import type { AgendaPessoal, Compromisso, OcorrenciaDeEvento } from '../api/agendaTipos';
import {
  AGENDA_ANIVERSARIOS, agendasDoFiltroDoInicio, agendasEscondidasNoFiltro, avisoDeFalhaParcial, COR_DOS_ANIVERSARIOS, diasDosAniversariosDaAgenda, fraseDaAgendaVazia, montarAgendaDoInicio,
  ocultasDoInicio, periodoDaAgendaDoInicio, textoDoFimDaAgenda, tituloDoCompromisso, type AniversarianteDaAgenda,
} from './agendaDoInicio';
import { instanteDeBrasilia } from './agendaPresencial';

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

const ateDe = (hoje: string) => periodoDaAgendaDoInicio(hoje).ate;
const datas = (r: ReturnType<typeof montarAgendaDoInicio>) => r.meses.flatMap((m) => m.dias.map((d) => d.data));

describe('janela (D1 e D3)', () => {
  it('início e meio do mês: de hoje ao último dia do mês', () => {
    expect(periodoDaAgendaDoInicio('2026-12-01')).toEqual({ de: '2026-12-01', ate: '2026-12-31' });
    expect(ateDe('2026-12-15')).toBe('2026-12-31');
    expect(ateDe('2026-11-10')).toBe('2026-11-30');
  });

  it('nos 7 últimos dias (do último − 6 ao último), vai ao fim do mês seguinte', () => {
    expect(ateDe('2026-12-24')).toBe('2026-12-31');
    expect(ateDe('2026-11-23')).toBe('2026-11-30');
    expect(ateDe('2026-11-24')).toBe('2026-12-31');
    expect(ateDe(HOJE)).toBe('2026-12-31');
  });

  it('virada de ano: 25/12 a 31/12 vão a 31/01 do ano seguinte', () => {
    expect(ateDe('2026-12-25')).toBe('2027-01-31');
    expect(ateDe('2026-12-31')).toBe('2027-01-31');
    expect(ateDe('2027-01-25')).toBe('2027-02-28');
  });

  it('fevereiro bissexto (29 dias) e comum (28)', () => {
    expect(ateDe('2028-02-22')).toBe('2028-02-29');
    expect(ateDe('2028-02-23')).toBe('2028-03-31');
    expect(ateDe('2028-02-29')).toBe('2028-03-31');
    expect(ateDe('2027-02-21')).toBe('2027-02-28');
    expect(ateDe('2027-02-22')).toBe('2027-03-31');
    expect(ateDe('2028-01-26')).toBe('2028-02-29');
  });

  it('o fim da janela por extenso e a frase do vazio', () => {
    expect(textoDoFimDaAgenda('2027-01-31')).toBe('31 de janeiro');
    expect(fraseDaAgendaVazia('2026-12-31')).toBe('Nada mais até 31 de dezembro');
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
  it('sem nada: vazia, com o mês e hoje sem itens (D2)', () => {
    const r = montarAgendaDoInicio({ hoje: HOJE });
    expect(r).toMatchObject({ ate: '2026-12-31', total: 0, vazia: true });
    expect(r.meses).toHaveLength(1);
    expect(r.meses[0]).toMatchObject({ chave: '2026-11', titulo: 'Novembro' });
    expect(r.meses[0].dias).toEqual([expect.objectContaining({ data: HOJE, hoje: true, rotulo: 'segunda-feira, 30 de novembro, hoje', itens: [] })]);
  });

  it('hoje vazio com itens depois: hoje continua primeiro, "Nada agendado" é da tela', () => {
    const r = montarAgendaDoInicio({ hoje: '2026-12-10', compromissos: [compromisso('c', '2026-12-12', '10:00', '11:00')] });
    expect(datas(r)).toEqual(['2026-12-10', '2026-12-12']);
    expect(r.meses[0].dias[0].itens).toEqual([]);
    expect(r).toMatchObject({ total: 1, vazia: false });
  });

  it('meio do mês: tudo até o dia 31, nada do mês seguinte', () => {
    const r = montarAgendaDoInicio({
      hoje: '2026-12-10',
      compromissos: [compromisso('fim', '2026-12-31', '10:00', '11:00'), compromisso('janeiro', '2027-01-01', '10:00', '11:00')],
    });
    expect(r.meses.map((m) => m.titulo)).toEqual(['Dezembro']);
    expect(datas(r)).toEqual(['2026-12-10', '2026-12-31']);
  });

  it('últimos 7 dias, hoje vazio e itens só no mês seguinte: os dois cabeçalhos', () => {
    const r = montarAgendaDoInicio({ hoje: '2026-11-26', compromissos: [compromisso('c', '2026-12-20', '10:00', '11:00')] });
    expect(r.meses.map((m) => m.titulo)).toEqual(['Novembro', 'Dezembro']);
    expect(r.meses[0].dias.map((d) => [d.data, d.itens.length])).toEqual([['2026-11-26', 0]]);
    expect(r.meses[1].dias.map((d) => d.data)).toEqual(['2026-12-20']);
  });

  it('últimos 7 dias sem nada no mês seguinte: só o mês de hoje', () => {
    expect(montarAgendaDoInicio({ hoje: '2026-11-26' }).meses.map((m) => m.titulo)).toEqual(['Novembro']);
  });

  it('fevereiro bissexto: o dia 29 entra e março segue nos últimos 7 dias', () => {
    const r = montarAgendaDoInicio({
      hoje: '2028-02-23',
      compromissos: [compromisso('a', '2028-02-29', '10:00', '11:00'), compromisso('b', '2028-03-31', '10:00', '11:00'), compromisso('c', '2028-04-01', '10:00', '11:00')],
    });
    expect(r.meses.map((m) => m.titulo)).toEqual(['Fevereiro', 'Março']);
    expect(datas(r)).toEqual(['2028-02-23', '2028-02-29', '2028-03-31']);
    expect(r.meses[0].dias[1]).toMatchObject({ curto: 'ter.', numero: 29 });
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
    expect(r.meses[1].dias[0].itens.map((i) => i.horario ?? i.titulo)).toEqual(['Zeca', '08:00 – 09:00', '12:00 – 13:00', '15:00 – 16:00']);
  });

  it('aniversário: sem horário, cor própria; entra até o fim da janela (o mês), não só os 15 primeiros dias', () => {
    const r = montarAgendaDoInicio({
      hoje: '2026-12-10',
      compromissos: [compromisso('c', '2026-12-30', '10:00', '11:00')],
      aniversariantes: [aniv('a1', 'Ana', 10, 12), aniv('a2', 'Última', 24, 12), aniv('a3', 'Fora', 25, 12), aniv('a4', 'Longe', 30, 12)],
    });
    const itens = r.meses.flatMap((m) => m.dias.flatMap((d) => d.itens));
    expect(itens.map((i) => [i.titulo, i.data, i.horario, i.cor, i.tipo])).toEqual([
      ['Ana', '2026-12-10', null, COR_DOS_ANIVERSARIOS, 'aniversario'],
      ['Última', '2026-12-24', null, COR_DOS_ANIVERSARIOS, 'aniversario'],
      ['Fora', '2026-12-25', null, COR_DOS_ANIVERSARIOS, 'aniversario'],
      ['Longe', '2026-12-30', null, COR_DOS_ANIVERSARIOS, 'aniversario'],
      ['Maria', '2026-12-30', '10:00 – 11:00', 'INDIGO', 'calendario'],
    ]);
  });

  it('os dias pedidos à API: de hoje ao fim da janela (até 37, dentro dos 38 da API)', () => {
    expect(diasDosAniversariosDaAgenda('2026-12-10')).toBe(21);
    expect(diasDosAniversariosDaAgenda('2026-12-01')).toBe(30);
    expect(diasDosAniversariosDaAgenda('2026-12-31')).toBe(31); // a janela vai a 31/01: 31 dias
    expect(diasDosAniversariosDaAgenda('2026-12-25')).toBe(37); // a maior janela (25/12 a 31/01), ainda dentro dos 38 da API
    expect(diasDosAniversariosDaAgenda('2026-11-24')).toBe(37); // mês de 30 dias: 24/11 a 31/12
    expect(diasDosAniversariosDaAgenda('2026-02-01')).toBe(27); // fevereiro de 2026 tem 28 dias
    expect(diasDosAniversariosDaAgenda('2026-12-24')).toBe(7); // ainda fora da virada: só até 31/12
  });

  it('aniversário depois do fim da janela não entra (dia 3 com a janela até o dia 31)', () => {
    const r = montarAgendaDoInicio({ hoje: '2026-12-20', aniversariantes: [aniv('a', 'Ano Novo', 1, 1), aniv('b', 'Natal', 25, 12)] });
    expect(r.meses.flatMap((m) => m.dias.flatMap((d) => d.itens.map((i) => i.titulo)))).toEqual(['Natal']);
  });

  it('"3 alunos" no compromisso com vários alunos', () => {
    const c = compromisso('c', HOJE, '10:00', '11:00', {
      participantes: [{ id: 'a', nome: 'Ana', situacao: 'AGENDADO' }, { id: 'b', nome: 'Bia', situacao: 'AGENDADO' }, { id: 'c', nome: 'Cris', situacao: 'AGENDADO' }],
    });
    const item = montarAgendaDoInicio({ hoje: HOJE, compromissos: [c] }).meses[0].dias[0].itens[0];
    expect(item.titulo).toBe('3 alunos');
  });

  it('sem corte: 150 itens entram todos, por dia e horário', () => {
    const compromissos = Array.from({ length: 150 }, (_, i) => compromisso(`c${i}`, `2026-12-${String(1 + (i % 31)).padStart(2, '0')}`,
      `${String(6 + (i % 12)).padStart(2, '0')}:00`, `${String(7 + (i % 12)).padStart(2, '0')}:00`));
    const r = montarAgendaDoInicio({ hoje: HOJE, compromissos });
    expect(r).toMatchObject({ total: 150, vazia: false });
    expect(r.meses.flatMap((m) => m.dias.flatMap((d) => d.itens))).toHaveLength(150);
    expect(r.meses[1].dias).toHaveLength(31);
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
        compromisso('longe', '2027-01-01', '10:00', '11:00'),
        compromisso('ok', '2026-12-31', '10:00', '11:00'),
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
