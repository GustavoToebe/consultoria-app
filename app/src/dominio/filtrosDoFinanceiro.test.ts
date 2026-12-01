import {
  chaveDosLancamentos, chipsDasCobrancas, chipsDosLancamentos, cobrancasParaApi, cobrancasParaEndereco, descricaoDasCobrancas,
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
    expect(chipsDasCobrancas(f, HOJE, { plano: () => 'Mensal' }).map((c) => c.texto)).toEqual([
      'Responsável: Meus', 'Situação: A vencer, Vencidas', 'Vencimento: de hoje até 26/10/2026', 'Plano: Mensal', 'Forma: Pagamento online',
    ]);
    expect(chipsDasCobrancas({ ...SEM_FILTROS_DE_COBRANCAS, alunoId: ALUNO }, HOJE)).toEqual([]);
    expect(semOFiltroDeCobrancas(f, 'vencimento').proximos7Dias).toBe(false);
    expect(semOFiltroDeCobrancas(f, 'responsavel').meus).toBe(false);
    expect(semOFiltroDeCobrancas(f, 'situacao').situacoes).toEqual([]);
    // "Ver cobranças de todos os alunos": só o aluno sai, os outros critérios ficam.
    expect(semOFiltroDeCobrancas(f, 'aluno')).toEqual({ ...f, alunoId: null });
    expect(semOFiltroDeCobrancas(f, 'plano').planoId).toBeNull();
    expect(semOFiltroDeCobrancas(f, 'forma').forma).toBeNull();
    expect(descricaoDasCobrancas({ ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['A_VENCER'], proximos7Dias: true }, HOJE, 1))
      .toBe('A vencer, vencimento de hoje até 26/10/2026: 1 cobrança, por vencimento. Toque na linha para abrir.');
    expect(descricaoDasCobrancas(SEM_FILTROS_DE_COBRANCAS, HOJE, 2)).toBe('Todas: 2 cobranças, por vencimento. Toque na linha para abrir.');
  });
  test('"Limpar filtros" tira os critérios e mantém o aluno de quem chegou pela ficha', () => {
    const f = { ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['PAGA' as const], meus: true, proximos7Dias: true, alunoId: ALUNO, planoId: PLANO,
      forma: 'MANUAL' as const, emissao: { de: '2026-09-01', ate: null }, pagamento: { de: null, ate: '2026-10-01' } };
    expect(limpoDasCobrancas(f)).toEqual({ ...SEM_FILTROS_DE_COBRANCAS, alunoId: ALUNO });
    expect(limpoDasCobrancas({ ...f, alunoId: null })).toEqual(SEM_FILTROS_DE_COBRANCAS);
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
    expect(chipsDasCobrancas(f, HOJE).map((c) => c.texto)).toEqual(['Situação: Pagas', 'Emissão: 01/09/2026 a 30/09/2026',
      'Pagamento: a partir de 01/10/2026']);
    expect(semOFiltroDeCobrancas(f, 'emissao').emissao).toEqual({ de: null, ate: null });
    expect(semOFiltroDeCobrancas(f, 'pagamento').pagamento).toEqual({ de: null, ate: null });
  });
});

describe('filtros dos lançamentos', () => {
  test('período, tipo e categorias no endereço e nos chips; categoria com vírgula volta inteira', () => {
    const f = lerLancamentosDoEndereco({ de: '2026-10-01', ate: '2026-10-31' });
    expect(lancamentosParaEndereco(f)).toEqual({ de: '2026-10-01', ate: '2026-10-31' });
    expect(chipsDosLancamentos(f)).toEqual([{ chave: 'periodo', texto: 'Data: 01/10/2026 a 31/10/2026' }]);
    expect(chipsDosLancamentos(lerLancamentosDoEndereco({ de: 'x' }))).toEqual([]);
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
