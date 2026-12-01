// agenda: editor unificado (30/11)
import { formularioDeEventoNovo, pedidoDoEvento } from './agendaEvento';
import { formularioNovo, pedidoDoFormulario, PERSONALIZAR_REPETICAO, ROTULOS_DO_ESCOPO } from './agendaPresencial';
import {
  escoposDaEdicao, MOTIVO_SEM_NUNCA, OPCOES_DA_REPETICAO, opcaoDaRepeticao, opcoesDeTermino, previaDasOcorrencias, type RepeticaoNoEditor,
  resumoDaRepeticao, textoDaPrevia, travasDoEscopo, vezesMaximas,
} from './agendaRepeticao';

const HOJE = '2026-11-30';
// 30/11/2026 é segunda-feira.
const base: RepeticaoNoEditor = { tipo: 'NENHUMA', dias: [], fim: 'NUNCA', ate: '', vezes: '' };

describe('opções da lista e do término', () => {
  it('a lista principal tem as cinco opções do pedido', () => {
    expect(OPCOES_DA_REPETICAO.map((o) => o.rotulo)).toEqual(['Não se repete', 'Todo dia', 'Toda semana', 'Todo mês', 'Personalizar…']);
  });
  it('dias úteis e anual ficam em "Personalizar…" (o tipo guardado nunca some da lista)', () => {
    expect(opcaoDaRepeticao('SEMANAL', false)).toBe('SEMANAL');
    expect(opcaoDaRepeticao('DIAS_UTEIS', false)).toBe(PERSONALIZAR_REPETICAO);
    expect(opcaoDaRepeticao('ANUAL', false)).toBe(PERSONALIZAR_REPETICAO);
    expect(opcaoDaRepeticao('SEMANAL', true)).toBe(PERSONALIZAR_REPETICAO);
  });
  it('"Nunca" só no evento; no compromisso aparece desabilitado com o motivo', () => {
    expect(opcoesDeTermino('evento').find((o) => o.valor === 'NUNCA')).toEqual({ valor: 'NUNCA', rotulo: 'Nunca' });
    expect(opcoesDeTermino('compromisso').find((o) => o.valor === 'NUNCA')).toEqual({ valor: 'NUNCA', rotulo: 'Nunca', desabilitada: true, motivo: MOTIVO_SEM_NUNCA });
    expect(vezesMaximas('compromisso')).toBe(52);
    expect(vezesMaximas('evento')).toBe(999);
  });
});

describe('resumo "Repete toda segunda"', () => {
  it('diz o tipo, os dias e o término', () => {
    expect(resumoDaRepeticao(base, HOJE, HOJE)).toBe('Não se repete');
    expect(resumoDaRepeticao({ ...base, tipo: 'SEMANAL', dias: ['MONDAY'], fim: 'NUNCA' }, HOJE, HOJE)).toBe('Repete toda segunda, sem fim');
    expect(resumoDaRepeticao({ ...base, tipo: 'SEMANAL', dias: ['SATURDAY', 'MONDAY'], fim: 'VEZES', vezes: '10' }, HOJE, HOJE))
      .toBe('Repete toda segunda e todo sábado, 10 vezes');
    expect(resumoDaRepeticao({ ...base, tipo: 'DIARIA', fim: 'DATA', ate: '2026-12-20' }, HOJE, HOJE)).toBe('Repete todo dia, até 20/12');
    expect(resumoDaRepeticao({ ...base, tipo: 'MENSAL', fim: 'VEZES', vezes: '' }, '2026-11-18', HOJE)).toBe('Repete todo mês, no dia 18');
    expect(resumoDaRepeticao({ ...base, tipo: 'DIAS_UTEIS', fim: 'NUNCA' }, HOJE, HOJE)).toBe('Repete de segunda a sexta, sem fim');
  });
});

describe('prévia das ocorrências (só para o resumo; quem gera é a API)', () => {
  it('após N vezes e em uma data', () => {
    expect(previaDasOcorrencias(HOJE, { ...base, tipo: 'SEMANAL', dias: ['MONDAY', 'WEDNESDAY'], fim: 'VEZES', vezes: '3' }, 60))
      .toEqual(['2026-11-30', '2026-12-02', '2026-12-07']);
    expect(previaDasOcorrencias(HOJE, { ...base, tipo: 'DIARIA', fim: 'DATA', ate: '2026-12-02' }, 60)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
  });
  it('sem fim, as primeiras; começa no primeiro dia da regra (semanal que não inclui a data)', () => {
    expect(previaDasOcorrencias(HOJE, { ...base, tipo: 'SEMANAL', dias: ['FRIDAY'], fim: 'NUNCA' }, 3)).toEqual(['2026-12-04', '2026-12-11', '2026-12-18']);
  });
  it('entrada incompleta não gera nada (nem trava: semanal sem dia)', () => {
    expect(previaDasOcorrencias(HOJE, { ...base, tipo: 'SEMANAL', dias: [], fim: 'NUNCA' }, 3)).toEqual([]);
    expect(previaDasOcorrencias(HOJE, { ...base, tipo: 'DIARIA', fim: 'VEZES', vezes: '' }, 3)).toEqual([]);
    expect(previaDasOcorrencias(HOJE, { ...base, tipo: 'DIARIA', fim: 'DATA', ate: '' }, 3)).toEqual([]);
  });
  it('texto da prévia', () => {
    expect(textoDaPrevia(['2026-11-30', '2026-12-07'], { fim: 'VEZES' }, HOJE)).toBe('2 vezes, de 30/11 a 07/12');
    expect(textoDaPrevia(['2026-12-04', '2026-12-11'], { fim: 'NUNCA' }, HOJE)).toBe('Próximas: 04/12 e 11/12…');
    expect(textoDaPrevia([], { fim: 'NUNCA' }, HOJE)).toBeNull();
  });
});

describe('mapeamento para a API', () => {
  it('compromisso: término obrigatório e vezes de 2 a 52', () => {
    const f = { ...formularioNovo('r1', HOJE, '09:00'), alunoIds: ['a1'] };
    const semanal = { tipo: 'SEMANAL' as const, dias: ['MONDAY' as const], fim: 'VEZES' as const, ate: '', vezes: '4' };
    expect(pedidoDoFormulario({ ...f, repeticao: semanal }, false).pedido?.repeticao).toEqual({ tipo: 'SEMANAL', diasDaSemana: ['MONDAY'], vezes: 4 });
    expect(pedidoDoFormulario({ ...f, repeticao: { ...semanal, vezes: '53' } }, false).errosDaRepeticao.vezes).toBe('O número de vezes precisa ser de 2 a 52.');
  });
  it('evento: "Nunca" não manda fim; vezes até 999; notificações vão junto', () => {
    const f = { ...formularioDeEventoNovo('a1', HOJE, '09:00'), titulo: 'Corrida' };
    const r = pedidoDoEvento({ ...f, repeticao: { tipo: 'DIARIA', dias: [], fim: 'NUNCA', ate: '', vezes: '' } }).pedido;
    expect(r?.repeticao).toEqual({ tipo: 'DIARIA' });
    expect(r?.lembretesMinutos).toEqual([30]);
    expect(pedidoDoEvento({ ...f, repeticao: { tipo: 'DIARIA', dias: [], fim: 'VEZES', ate: '', vezes: '999' } }).pedido?.repeticao).toEqual({ tipo: 'DIARIA', vezes: 999 });
  });
});

describe('escopo da edição: Só este / Este e os seguintes / Todos', () => {
  it('só numa série; rótulos curtos', () => {
    expect(escoposDaEdicao(false)).toEqual([]);
    expect(escoposDaEdicao(true).map((e) => ROTULOS_DO_ESCOPO[e])).toEqual(['Só este', 'Este e os seguintes', 'Todos']);
  });
  it('a data só muda em "Só este"; a agenda só em "Todos"; repetição e notificações não mudam em "Só este"', () => {
    expect(travasDoEscopo(null)).toEqual({ data: null, agenda: null, repeticao: null, notificacoes: null });
    const esta = travasDoEscopo('ESTA');
    expect([esta.data, esta.agenda !== null, esta.repeticao !== null, esta.notificacoes !== null]).toEqual([null, true, true, true]);
    const seguintes = travasDoEscopo('SEGUINTES');
    expect([seguintes.data, seguintes.agenda !== null, seguintes.repeticao, seguintes.notificacoes]).toEqual(['A data só muda em "Só este".', true, null, null]);
    expect(travasDoEscopo('TODAS')).toEqual({ data: 'A data só muda em "Só este".', agenda: null, repeticao: null, notificacoes: null });
  });
});
