import {
  chaveDosLancamentos, comOPeriodoDosLancamentos, escolhaDosLancamentos, limpoDosLancamentos, chipsDasCobrancas, chipsDosLancamentos, cobrancasParaApi, cobrancasParaEndereco, comOVencimento, descricaoDasCobrancas,
  lancamentosParaEndereco, lerCobrancasDoEndereco, lerLancamentosDoEndereco, limpoDasCobrancas, SEM_FILTROS_DE_COBRANCAS, SEM_FILTROS_DE_LANCAMENTOS,
  semOFiltroDeCobrancas, semOFiltroDeLancamentos, temFiltroDeLancamentos, vencimentoDaApi,
} from './filtrosDoFinanceiro';

const HOJE = '2026-10-19';

describe('filtros das cobranças', () => {
  const ALUNO = 'a0000000-0000-4000-8000-000000000001';
  const PLANO = 'p0000000-0000-4000-8000-000000000002';

  test('endereço: situações, meus, próximos 7 dias ou período, aluno, plano e forma; desconhecido é ignorado', () => {
    expect(lerCobrancasDoEndereco({})).toEqual(SEM_FILTROS_DE_COBRANCAS);
    expect(lerCobrancasDoEndereco({ situacao: 'QUALQUER,TODAS', vencimento: 'ONTEM', meus: 'talvez', forma: 'BOLETO', alunoId: '../x' }))
      .toEqual(SEM_FILTROS_DE_COBRANCAS);
    expect(lerCobrancasDoEndereco({ situacao: 'A_VENCER', vencimento: 'PROXIMOS_7_DIAS', meus: 'true', de: '2026-10-01' }))
      .toEqual({ ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['A_VENCER'], meus: true, proximos7Dias: true });
    // O Vencendo do Início ainda manda ABERTA: abre como A vencer + Vencidas (na janela de hoje em diante, a mesma lista).
    expect(lerCobrancasDoEndereco({ situacao: 'ABERTA', vencimento: 'PROXIMOS_7_DIAS' }))
      .toEqual({ ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['A_VENCER', 'VENCIDA'], proximos7Dias: true });
    expect(lerCobrancasDoEndereco({ situacao: 'vencida,PAGA', alunoId: ALUNO, planoId: PLANO, forma: 'online' }))
      .toEqual({ ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['VENCIDA', 'PAGA'], alunoId: ALUNO, planoId: PLANO, forma: 'ONLINE' });
    expect(lerCobrancasDoEndereco({ de: '2026-10-01', ate: '2026-10-31' }).periodo).toEqual({ de: '2026-10-01', ate: '2026-10-31' });
  });

  test('ida e volta pelo endereço', () => {
    const f = { ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['VENCIDA' as const, 'PAGA' as const], meus: true, periodo: { de: '2026-10-01', ate: null },
      alunoId: ALUNO, planoId: PLANO, forma: 'MANUAL' as const };
    expect(cobrancasParaEndereco(f)).toEqual({ situacao: 'VENCIDA,PAGA', meus: 'true', de: '2026-10-01', alunoId: ALUNO, planoId: PLANO, forma: 'MANUAL' });
    expect(lerCobrancasDoEndereco(cobrancasParaEndereco(f))).toEqual(f);
    expect(cobrancasParaEndereco({ ...SEM_FILTROS_DE_COBRANCAS, proximos7Dias: true })).toEqual({ vencimento: 'PROXIMOS_7_DIAS' });
  });

  test('vencimento e pedido para a API', () => {
    expect(vencimentoDaApi({ ...SEM_FILTROS_DE_COBRANCAS, proximos7Dias: true }, HOJE)).toEqual({ de: HOJE, ate: '2026-10-26' });
    expect(vencimentoDaApi({ ...SEM_FILTROS_DE_COBRANCAS, periodo: { de: null, ate: '2026-10-31' } }, HOJE)).toEqual({ ate: '2026-10-31' });
    expect(vencimentoDaApi(SEM_FILTROS_DE_COBRANCAS, HOJE)).toEqual({});
    expect(cobrancasParaApi({ ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['PAGA'], planoId: PLANO, forma: 'ONLINE', proximos7Dias: true }, HOJE))
      .toEqual({ situacoes: ['PAGA'], meus: false, de: HOJE, ate: '2026-10-26', planoId: PLANO, forma: 'ONLINE' });
  });

  test('chips, ✕ e descrição', () => {
    const f = { ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['A_VENCER' as const, 'VENCIDA' as const], meus: true, proximos7Dias: true,
      alunoId: ALUNO, planoId: PLANO, forma: 'ONLINE' as const };
    // O aluno é o contexto da tela (D5): nem chip nem contador.
    // Nem o vencimento e o segmento de situação, que moram à vista no topo (21/12).
    expect(chipsDasCobrancas(f, { plano: () => 'Mensal' }).map((c) => c.texto)).toEqual([
      'Responsável: Meus', 'Plano: Mensal', 'Forma: Pagamento online',
    ]);
    for (const situacoes of [['A_VENCER', 'VENCIDA'], ['VENCIDA'], ['PAGA'], []] as const) {
      expect(chipsDasCobrancas({ ...SEM_FILTROS_DE_COBRANCAS, situacoes: [...situacoes], mesVencimento: '2026-10', alunoId: ALUNO })).toEqual([]);
    }
    // Fora do segmentado, a situação vira chip.
    expect(chipsDasCobrancas({ ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['CANCELADA', 'ESTORNADA'] }).map((c) => c.texto)).toEqual(['Situação: Canceladas, Estornadas']);
    expect(chipsDasCobrancas({ ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['A_VENCER'] }).map((c) => c.texto)).toEqual(['Situação: A vencer']);
    expect(semOFiltroDeCobrancas(f, 'responsavel').meus).toBe(false);
    expect(semOFiltroDeCobrancas(f, 'situacao').situacoes).toEqual([]);
    // "Ver cobranças de todos os alunos": só o aluno sai, os outros critérios ficam.
    expect(semOFiltroDeCobrancas(f, 'aluno')).toEqual({ ...f, alunoId: null });
    expect(semOFiltroDeCobrancas(f, 'plano').planoId).toBeNull();
    expect(semOFiltroDeCobrancas(f, 'forma').forma).toBeNull();
    expect(descricaoDasCobrancas({ ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['A_VENCER'], proximos7Dias: true }, HOJE, 1))
      .toBe('A vencer, vencimento de hoje até 26/10/2026: 1 cobrança, do vencimento mais antigo ao mais novo. Toque na linha para abrir.');
    expect(descricaoDasCobrancas(SEM_FILTROS_DE_COBRANCAS, HOJE, 2)).toBe('Todas: 2 cobranças, do vencimento mais novo ao mais antigo. Toque na linha para abrir.');
  });
  test('o vencimento: mês, próximos 7 dias, período ou todos, um tira o outro', () => {
    const f = { ...SEM_FILTROS_DE_COBRANCAS, meus: true, mesVencimento: '2026-10' };
    const periodo = { de: '2026-10-05', ate: null };
    expect(comOVencimento(f, { mes: '2026-11' })).toEqual({ ...f, mesVencimento: '2026-11' });
    expect(comOVencimento(f, { proximos7Dias: true })).toEqual({ ...f, mesVencimento: null, proximos7Dias: true });
    expect(comOVencimento(f, { periodo })).toEqual({ ...f, mesVencimento: null, periodo });
    expect(comOVencimento({ ...f, mesVencimento: null, periodo }, null)).toEqual({ ...f, mesVencimento: null });
  });
  test('"Limpar filtros" tira só o que veio do painel: ficam o vencimento, o segmento e o aluno de quem chegou pela ficha', () => {
    const f = { ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['PAGA' as const], meus: true, proximos7Dias: true, alunoId: ALUNO, planoId: PLANO,
      forma: 'MANUAL' as const, emissao: { de: '2026-09-01', ate: null }, pagamento: { de: null, ate: '2026-10-01' } };
    expect(limpoDasCobrancas(f)).toEqual({ ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['PAGA'], proximos7Dias: true, alunoId: ALUNO });
    const doMes = { ...f, alunoId: null, proximos7Dias: false, mesVencimento: '2026-10' };
    expect(limpoDasCobrancas(doMes)).toEqual({ ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['PAGA'], mesVencimento: '2026-10' });
    // Situação fora do segmentado veio do painel: sai e volta para Todas.
    expect(limpoDasCobrancas({ ...doMes, situacoes: ['CANCELADA'] })).toEqual({ ...SEM_FILTROS_DE_COBRANCAS, mesVencimento: '2026-10' });
  });
  test('emissão e pagamento: endereço, API, chips e ✕', () => {
    const f = { ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['PAGA' as const], emissao: { de: '2026-09-01', ate: '2026-09-30' },
      pagamento: { de: '2026-10-01', ate: null } };
    const endereco = cobrancasParaEndereco(f);
    expect(endereco).toEqual({ situacao: 'PAGA', emissaoDe: '2026-09-01', emissaoAte: '2026-09-30', pagoDe: '2026-10-01' });
    expect(lerCobrancasDoEndereco(endereco)).toEqual(f);
    expect(lerCobrancasDoEndereco({ emissaoDe: '31/02/2026', pagoAte: 'ontem' })).toEqual(SEM_FILTROS_DE_COBRANCAS);
    expect(cobrancasParaApi(f, HOJE)).toEqual({ situacoes: ['PAGA'], meus: false, emissaoDe: '2026-09-01', emissaoAte: '2026-09-30',
      pagoDe: '2026-10-01' });
    expect(chipsDasCobrancas(f).map((c) => c.texto)).toEqual(['Emissão: 01/09/2026 a 30/09/2026',
      'Pagamento: a partir de 01/10/2026']);
    expect(semOFiltroDeCobrancas(f, 'emissao').emissao).toEqual({ de: null, ate: null });
    expect(semOFiltroDeCobrancas(f, 'pagamento').pagamento).toEqual({ de: null, ate: null });
  });
});

describe('filtros dos lançamentos', () => {
  test('período, tipo e categorias no endereço, tipo e categorias nos chips; categoria com vírgula volta inteira', () => {
    const f = lerLancamentosDoEndereco({ de: '2026-10-01', ate: '2026-10-31' });
    expect(lancamentosParaEndereco(f)).toEqual({ de: '2026-10-01', ate: '2026-10-31' });
    // O período é do seletor de mês do topo (22/12): não vira chip nem sai no "Limpar filtros".
    expect(chipsDosLancamentos(f)).toEqual([]);
    expect(temFiltroDeLancamentos(f)).toBe(false);
    expect(limpoDosLancamentos({ ...f, tipo: 'SAIDA' })).toEqual(f);
    expect(escolhaDosLancamentos(f)).toEqual({ mes: '2026-10' });
    expect(escolhaDosLancamentos(lerLancamentosDoEndereco({ de: '2026-10-02', ate: '2026-10-31' }))).toEqual({ periodo: { de: '2026-10-02', ate: '2026-10-31' } });
    expect(escolhaDosLancamentos(lerLancamentosDoEndereco({ de: 'x' }))).toBeNull();
    expect(comOPeriodoDosLancamentos(f, { mes: '2028-02' }).periodo).toEqual({ de: '2028-02-01', ate: '2028-02-29' });
    expect(comOPeriodoDosLancamentos(f, { periodo: { de: '2026-10-05', ate: '2026-10-06' } }).periodo).toEqual({ de: '2026-10-05', ate: '2026-10-06' });
    expect(comOPeriodoDosLancamentos(f, null)).toEqual(SEM_FILTROS_DE_LANCAMENTOS);
    const g = { periodo: { de: null, ate: null }, tipo: 'SAIDA' as const, categorias: ['Aluguel, luz e água', '100% Aulas ~1'] };
    const endereco = lancamentosParaEndereco(g);
    expect(endereco).toEqual({ tipo: 'SAIDA', categoria: 'Aluguel~1 luz e água,100% Aulas ~01' });
    expect(lerLancamentosDoEndereco(endereco)).toEqual(g);
    expect(lerLancamentosDoEndereco({ tipo: 'TRANSFERENCIA', categoria: ' , ' })).toEqual(SEM_FILTROS_DE_LANCAMENTOS);
    expect(chipsDosLancamentos(g).map((c) => c.texto)).toEqual(['Tipo: Saídas', 'Categoria: Aluguel, luz e água, 100% Aulas ~1']);
    expect(semOFiltroDeLancamentos(g, 'categoria').categorias).toEqual([]);
    expect(semOFiltroDeLancamentos(g, 'tipo').tipo).toBeNull();
    expect(temFiltroDeLancamentos(SEM_FILTROS_DE_LANCAMENTOS)).toBe(false);
    expect(chaveDosLancamentos(g, 'luz')).not.toBe(chaveDosLancamentos(g));
  });
});
