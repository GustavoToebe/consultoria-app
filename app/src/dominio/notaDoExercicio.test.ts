import {
  chaveDaNota,
  contadorDaNota,
  NOTA_MAXIMA,
  normalizarNota,
  notaPertoDoLimite,
  notasPorData,
  ultimaNotaDoExercicio,
  validarNota,
  vistoDaNota,
} from './notaDoExercicio';

describe('regra de nota do exercício (D5)', () => {
  it('limite de 300 depois do strip: 300 passa, 301 não', () => {
    expect(NOTA_MAXIMA).toBe(300);
    expect(validarNota('a'.repeat(300))).toEqual({ valida: true, texto: 'a'.repeat(300) });
    expect(validarNota('a'.repeat(301))).toEqual({ valida: false, problema: expect.stringContaining('300') });
    expect(validarNota(`   ${'a'.repeat(300)}   `).valida).toBe(true);
  });

  it('strip nas pontas e caractere nulo removido', () => {
    expect(normalizarNota('  ombro estalando \n')).toBe('ombro estalando');
    expect(normalizarNota('dor\u0000 leve')).toBe('dor leve');
  });

  it('em branco apaga a nota (texto nulo)', () => {
    for (const vazio of ['', '   ', '\n\t', '\u0000', null, undefined]) expect(validarNota(vazio)).toEqual({ valida: true, texto: null });
  });

  it('a mensagem de erro nunca repete o texto da nota', () => {
    const resultado = validarNota('segredo'.repeat(60));
    expect(resultado.valida).toBe(false);
    if (!resultado.valida) expect(resultado.problema).not.toContain('segredo');
  });

  it('contador mostra o que o campo tem e pede atenção perto do limite', () => {
    expect(contadorDaNota('abc')).toBe('3/300');
    expect(notaPertoDoLimite('a'.repeat(269))).toBe(false);
    expect(notaPertoDoLimite('a'.repeat(270))).toBe(true);
  });

  it('a chave natural é versão, exercício do plano e dia', () => {
    expect(chaveDaNota({ planoVersaoId: 'v1', exercicioUid: 'e1', data: '2026-11-30' })).toBe('v1|e1|2026-11-30');
  });
});

describe('ultimaNotaDoExercicio ("Última vez", funciona offline)', () => {
  const servidor = [
    { exercicioId: 'x1', data: '2026-11-20', texto: 'do servidor, antiga' },
    { exercicioId: 'x2', data: '2026-11-25', texto: 'outro exercício' },
  ];
  const local = (data: string, texto: string | null, exercicioId: string | null = 'x1') => ({ exercicioId, data, texto });

  it('casa pelo exercício da biblioteca e devolve a mais recente', () => {
    expect(ultimaNotaDoExercicio('x1', servidor, [])).toEqual({ data: '2026-11-20', texto: 'do servidor, antiga' });
    expect(ultimaNotaDoExercicio('x1', servidor, [local('2026-11-28', 'do aparelho')])).toEqual({ data: '2026-11-28', texto: 'do aparelho' });
    expect(ultimaNotaDoExercicio('x3', servidor, [])).toBeNull();
  });

  it('com troca vale o id da alternativa: a nota do exercício trocado não aparece no principal', () => {
    const doDia = [local('2026-11-28', 'na alternativa', 'alt1')];
    expect(ultimaNotaDoExercicio('alt1', servidor, doDia)?.texto).toBe('na alternativa');
    expect(ultimaNotaDoExercicio('x1', servidor, doDia)?.texto).toBe('do servidor, antiga');
  });

  it('antesDe deixa de fora a nota do próprio dia', () => {
    const hoje = [local('2026-11-30', 'de hoje')];
    expect(ultimaNotaDoExercicio('x1', servidor, hoje)?.texto).toBe('de hoje');
    expect(ultimaNotaDoExercicio('x1', servidor, hoje, '2026-11-30')?.texto).toBe('do servidor, antiga');
  });

  it('nota apagada no aparelho esconde a do servidor daquela data; apagada de outro dia não atrapalha', () => {
    expect(ultimaNotaDoExercicio('x1', servidor, [local('2026-11-20', null)])).toBeNull();
    expect(ultimaNotaDoExercicio('x1', servidor, [local('2026-11-29', null)])?.texto).toBe('do servidor, antiga');
  });

  it('exercício livre (sem id da biblioteca) não casa com nada', () => {
    expect(ultimaNotaDoExercicio(null, servidor, [local('2026-11-28', 'x', null)])).toBeNull();
    expect(ultimaNotaDoExercicio(undefined, servidor, [])).toBeNull();
  });
});

describe('vistoDaNota ("Visto" do treinador na nota do aluno)', () => {
  const VISTO = '2026-11-30T12:00:00Z';
  it('mostra o instante quando a nota do aparelho é a mesma do servidor', () => {
    expect(vistoDaNota('Banco no furo 4', { texto: 'Banco no furo 4', vistoEm: VISTO })).toBe(VISTO);
    expect(vistoDaNota('  Banco no furo 4 ', { texto: 'Banco no furo 4', vistoEm: VISTO })).toBe(VISTO);
  });
  it('não mostra "Visto" velho: nota editada no aparelho, apagada, sem visto ou sem dado do servidor', () => {
    expect(vistoDaNota('Banco no furo 5', { texto: 'Banco no furo 4', vistoEm: VISTO })).toBeNull();
    expect(vistoDaNota(null, { texto: 'Banco no furo 4', vistoEm: VISTO })).toBeNull();
    expect(vistoDaNota('Banco no furo 4', { texto: 'Banco no furo 4', vistoEm: null })).toBeNull();
    expect(vistoDaNota('Banco no furo 4', undefined)).toBeNull();
  });
});

describe('notasPorData (marca de nota no Progresso)', () => {
  const nota = (parcial: Partial<{ planoVersaoId: string; exercicioUid: string; exercicioId: string | null; data: string; texto: string | null }>) =>
    ({ planoVersaoId: 'v1', exercicioUid: 'u1', exercicioId: 'x1', data: '2026-10-16', texto: 'Banco no furo 4', ...parcial });

  it('só as do exercício, por data; exercício livre fica fora', () => {
    const notas = notasPorData('x1', [nota({}), nota({ exercicioUid: 'u2', exercicioId: 'x2' }), nota({ exercicioUid: 'u3', exercicioId: null })], []);
    expect([...notas]).toEqual([['2026-10-16', 'Banco no furo 4']]);
  });

  it('a do aparelho vale sobre a do servidor, inclusive apagada', () => {
    expect([...notasPorData('x1', [nota({})], [nota({ texto: 'Furo 5' })])]).toEqual([['2026-10-16', 'Furo 5']]);
    expect(notasPorData('x1', [nota({})], [nota({ texto: null })]).size).toBe(0);
  });

  it('dois treinos no mesmo dia: os dois textos', () => {
    expect(notasPorData('x1', [nota({}), nota({ exercicioUid: 'u9', texto: 'Pegada fechada' })], []).get('2026-10-16')).toBe('Banco no furo 4 · Pegada fechada');
  });
});
