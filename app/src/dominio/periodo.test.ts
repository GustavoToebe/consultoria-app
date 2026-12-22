import { hojeEmBrasilia } from './agendaPresencial';
import { exemploDoPrazo } from './padroesDoAcompanhamento';
import { cicloDoAluno, dadosDaRenovacao, diasDoPeriodo, fimQueAcompanha, periodoInicial, proximoPeriodo, textoDoCiclo, tituloRenovado } from './periodo';

it('começa hoje e termina depois de N dias contando o primeiro', () => {
  expect(periodoInicial('2026-02-15', 30)).toEqual({ inicio: '15/02/2026', fim: '16/03/2026' });
  expect(periodoInicial('2026-10-08', 1)).toEqual({ inicio: '08/10/2026', fim: '08/10/2026' });
});

it('sem prazo no cadastro só o início vem preenchido', () => {
  expect(periodoInicial('2026-10-08', null)).toEqual({ inicio: '08/10/2026', fim: '' });
  expect(periodoInicial('2026-10-08', undefined)).toEqual({ inicio: '08/10/2026', fim: '' });
  expect(periodoInicial('2026-10-08', 0)).toEqual({ inicio: '08/10/2026', fim: '' });
});

it('próximo ciclo começa no dia seguinte ao fim e dura o mesmo tanto', () => {
  expect(proximoPeriodo({ inicio: '2026-10-01', fim: '2026-10-30' })).toEqual({ inicio: '31/10/2026', fim: '29/11/2026' });
  expect(proximoPeriodo({ inicio: null, fim: '2026-10-30' })).toEqual({ inicio: '31/10/2026', fim: '' });
  expect(proximoPeriodo({ inicio: '2026-10-01', fim: null })).toEqual({ inicio: '', fim: '' });
});

describe('renovar pasta', () => {
  it('renovar 3 vezes não muda o nome (o sufixo não acumula, nem com o limite de 120)', () => {
    const pasta = { titulo: 'teste', inicio: '2026-10-01', fim: '2026-10-30' };
    let titulo = pasta.titulo;
    const nomes = [1, 2, 3].map(() => (titulo = dadosDaRenovacao({ ...pasta, titulo }, '2026-10-13', 28).titulo));
    expect(nomes).toEqual(['teste (renovada)', 'teste (renovada)', 'teste (renovada)']);
    expect(tituloRenovado('teste (renovada) (renovada)')).toBe('teste (renovada)');
    const longo = tituloRenovado('x'.repeat(130));
    expect(longo).toHaveLength(120);
    expect(tituloRenovado(longo)).toBe(longo);
  });


  it('usa o próximo ciclo da pasta, com datas ISO para a API', () => {
    expect(dadosDaRenovacao({ titulo: 'Plano 16', inicio: '2026-10-01', fim: '2026-10-30' }, '2026-10-13', 28)).toEqual({
      titulo: 'Plano 16 (renovada)', inicio: '2026-10-31', fim: '2026-11-29', texto: '31/10/2026 a 29/11/2026', erro: null,
    });
  });

  it('pasta de origem com ano absurdo: não envia datas e diz o campo, sem repetir o valor', () => {
    const r = dadosDaRenovacao({ titulo: 'Plano', inicio: '0260-01-01', fim: '0260-01-30' }, '2026-10-13', 28);
    expect(r).toMatchObject({ inicio: null, fim: null, texto: 'sem período definido' });
    expect(r.erro).toBe('Início da pasta nova: use uma data entre 01/01/2000 e 31/12/2031');
    expect(r.erro).not.toContain('0260');
  });

  it('pasta sem fim parte de hoje pelo ciclo do aluno; sem ciclo, só o início', () => {
    expect(dadosDaRenovacao({ titulo: 'Plano', inicio: null, fim: null }, '2026-10-13', 30)).toMatchObject({
      inicio: '2026-10-13', fim: '2026-11-11', texto: '13/10/2026 a 11/11/2026',
    });
    expect(dadosDaRenovacao({ titulo: 'Plano', inicio: null, fim: null }, '2026-10-13', null)).toMatchObject({
      inicio: '2026-10-13', fim: null, texto: 'a partir de 13/10/2026',
    });
  });

  it('o título respeita o limite de 120 caracteres da API', () => {
    expect(dadosDaRenovacao({ titulo: 'x'.repeat(120), inicio: null, fim: null }, '2026-10-13', 7).titulo).toHaveLength(120);
  });
});

describe('ciclo de atualização do aluno (reunião de 17/10)', () => {
  it('o do aluno vale; sem ele, o padrão da consultoria; sem nenhum, nulo', () => {
    expect(cicloDoAluno(15, 30)).toBe(15);
    expect(cicloDoAluno(null, 30)).toBe(30);
    expect(cicloDoAluno(undefined, null)).toBeNull();
  });

  it('texto da ficha diz quando vem do padrão', () => {
    expect(textoDoCiclo(15, 30)).toBe('15 dias');
    expect(textoDoCiclo(null, 30)).toBe('Padrão da consultoria (30 dias)');
    expect(textoDoCiclo(null, null)).toBe('Padrão da consultoria');
  });
});

describe('fim que acompanha o início (pasta nova)', () => {
  it('conta os dias do período incluindo o primeiro e o último', () => {
    expect(diasDoPeriodo('01/11/2026', '15/11/2026')).toBe(15);
    expect(diasDoPeriodo('08/10/2026', '08/10/2026')).toBe(1);
    expect(diasDoPeriodo('30/12/2026', '05/01/2027')).toBe(7);
  });

  it('sem uma das datas ou com o fim antes do início não há duração', () => {
    expect(diasDoPeriodo('', '15/11/2026')).toBeNull();
    expect(diasDoPeriodo('01/11/2026', '')).toBeNull();
    expect(diasDoPeriodo('15/11/2026', '01/11/2026')).toBeNull();
    expect(diasDoPeriodo('31/02/2026', '15/11/2026')).toBeNull();
  });

  it('mudar o início leva o fim junto: início + dias - 1, inclusive na virada do mês e do ano', () => {
    expect(fimQueAcompanha('01/11/2026', 15)).toBe('15/11/2026');
    expect(fimQueAcompanha('25/11/2026', 15)).toBe('09/12/2026');
    expect(fimQueAcompanha('20/12/2026', 15)).toBe('03/01/2027');
    expect(fimQueAcompanha('08/10/2026', 1)).toBe('08/10/2026');
  });

  it('início incompleto ou sem duração não inventa data', () => {
    expect(fimQueAcompanha('01/11/20', 15)).toBeNull();
    expect(fimQueAcompanha('', 15)).toBeNull();
    expect(fimQueAcompanha('01/11/2026', null)).toBeNull();
    expect(fimQueAcompanha('01/11/2026', 0)).toBeNull();
  });
});

// Hoje é o dia 1 (22/12): 7 dias em 22/12 acabam em 28/12. O dia é o de Brasília: às 02:59Z ainda é a véspera.
it.each([
  ['2026-12-22T12:00:00Z', 7, '28/12/2026'], ['2026-12-22T12:00:00Z', 15, '05/01/2027'], ['2026-12-22T12:00:00Z', 30, '20/01/2027'],
  ['2026-12-22T02:59:00Z', 7, '27/12/2026'], ['2026-12-22T02:59:00Z', 15, '04/01/2027'], ['2026-12-22T02:59:00Z', 30, '19/01/2027'],
  ['2027-02-25T12:00:00Z', 7, '03/03/2027'], ['2027-02-25T12:00:00Z', 15, '11/03/2027'], ['2027-02-25T12:00:00Z', 30, '26/03/2027'],
  ['2028-02-25T12:00:00Z', 7, '02/03/2028'],
  ['2027-01-01T02:59:00Z', 7, '06/01/2027'], ['2027-01-01T03:00:00Z', 7, '07/01/2027'],
])('plano que começa em %s com %i dias vai até %s: a mesma data na ficha, na pasta e nos Padrões', (agora, dias, fim) => {
  const hoje = hojeEmBrasilia(new Date(agora));
  const inicial = periodoInicial(hoje, dias);
  expect(inicial.fim).toBe(fim);
  expect(fimQueAcompanha(inicial.inicio, dias)).toBe(fim);
  expect(exemploDoPrazo(hoje, dias)).toContain(` a ${fim.slice(0, 5)}`);
});
