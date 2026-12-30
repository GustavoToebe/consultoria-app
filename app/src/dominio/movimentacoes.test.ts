import type { Categoria, ContaFinanceira, Contas, ItemDoExtrato, LancamentoResponse, ResultadoDoFinanceiro } from '../api/financeiroTipos';
import {
  categoriaNova, categoriasDoTipo, contagemParaTela, contaDaBaixa, criadosComAtraso, contasParaEscolher, corpoDoLancamento, dataAoTrocarSituacao, errosDaConta,
  errosDaTransferencia, errosDoLancamento, mexeNasProximas, origensParaEscolher, pedidoDoEnvio, podeFicarAPagar, repeticaoParaTela, saldoInicial,
  comparacao, diferencaParaTela, linhasDoResultado, resultadoParaTela, textoDaComparacao, situacaoParaTela, contaDoItem, gruposAPagar, podeDesfazerPagamento, quandoVence, textoDoItem, urgentesAPagar, valorDoItem, type FormularioDoLancamento,
} from './movimentacoes';

const HOJE = '2026-12-29';
const formulario = (f: Partial<FormularioDoLancamento> = {}): FormularioDoLancamento & { data: string; valorCentavos: number } => ({
  tipo: 'SAIDA', situacao: 'PAGO', data: HOJE, descricao: ' Aluguel ', valorCentavos: 100000, categoriaId: null, categoria: null, contaId: null,
  repeticao: null, parcelas: null, paraQuem: '', forma: null, observacao: '', ...f,
}) as FormularioDoLancamento & { data: string; valorCentavos: number };
const lancamento = (l: Partial<LancamentoResponse> = {}): LancamentoResponse => ({
  id: 'l1', data: HOJE, descricao: 'Aluguel', valorCentavos: 100000, tipo: 'SAIDA', categoria: null, criadoEm: '', versao: 3, categoriaId: null, contaId: null,
  situacao: 'A_PAGAR', vencimento: HOJE, paraQuem: null, forma: null, observacao: null, temComprovante: false, repeticao: 'MENSAL', parcela: null, parcelas: null, ...l,
});

const conta = (id: string, arquivada = false) => ({ id, arquivada }) as ContaFinanceira;
const categoria = (id: string, grupo: Categoria['grupo'], arquivada = false) => ({ id, grupo, arquivada }) as Categoria;

describe('movimentações', () => {
  it('oferece a arquivada só a quem já a usa', () => {
    const contas = [conta('a'), conta('b', true)];
    expect(contasParaEscolher(contas).map((c) => c.id)).toEqual(['a']);
    expect(contasParaEscolher(contas, 'b').map((c) => c.id)).toEqual(['a', 'b']);
  });

  it('preenche a conta padrão da forma, sem inventar', () => {
    const dados = {
      contas: [conta('a'), conta('b', true)],
      padroes: [{ origem: 'DINHEIRO', contaId: 'a' }, { origem: 'PIX_DIRETO', contaId: 'b' }],
    } as Contas;
    expect(contaDaBaixa('DINHEIRO', dados)).toBe('a');
    expect(contaDaBaixa('PIX_DIRETO', dados)).toBeNull();
    expect(contaDaBaixa('OUTRO', dados)).toBeNull();
    expect(contaDaBaixa('DINHEIRO', null)).toBeNull();
  });

  it('separa as categorias pelo tipo do lançamento', () => {
    const todas = [categoria('r', 'RECEITA'), categoria('d', 'DESPESA'), categoria('t', 'RETIRADA'), categoria('v', 'DESPESA', true)];
    expect(categoriasDoTipo('ENTRADA', todas).map((c) => c.id)).toEqual(['r']);
    expect(categoriasDoTipo('SAIDA', todas).map((c) => c.id)).toEqual(['d', 't']);
    expect(categoriasDoTipo('SAIDA', todas, 'v').map((c) => c.id)).toEqual(['d', 't', 'v']);
  });

  it('confere o lançamento antes de enviar', () => {
    expect(errosDoLancamento(formulario(), HOJE)).toEqual({});
    expect(Object.keys(errosDoLancamento(formulario({ descricao: ' ', valorCentavos: null, data: null }), HOJE)).sort()).toEqual(['data', 'descricao', 'valorCentavos']);
    expect(errosDoLancamento(formulario({ data: '2026-12-30' }), HOJE).data).toContain('futuro');
    expect(errosDoLancamento(formulario({ data: '2026-12-30', situacao: 'A_PAGAR' }), HOJE)).toEqual({});
    for (const parcelas of [null, 1, 25, 2.5]) expect(errosDoLancamento(formulario({ repeticao: 'PARCELADO', parcelas }), HOJE).parcelas).toBeTruthy();
    for (const parcelas of [2, 24]) expect(errosDoLancamento(formulario({ repeticao: 'PARCELADO', parcelas }), HOJE)).toEqual({});
  });

  it('ajusta a data ao trocar a situação', () => {
    expect(dataAoTrocarSituacao('PAGO', '2027-01-10', HOJE, null)).toBe(HOJE);
    expect(dataAoTrocarSituacao('PAGO', '2026-12-01', HOJE, null)).toBe('2026-12-01');
    expect(dataAoTrocarSituacao('PAGO', '2026-12-10', HOJE, { situacao: 'A_PAGAR', data: '2026-12-10' })).toBe(HOJE);
    expect(dataAoTrocarSituacao('A_PAGAR', HOJE, HOJE, { situacao: 'A_PAGAR', data: '2026-12-10' })).toBe('2026-12-10');
    expect(dataAoTrocarSituacao('A_PAGAR', '2026-12-01', HOJE, null)).toBe('2026-12-01');
  });

  it('entrada só fica a receber se já veio assim', () => {
    expect(podeFicarAPagar('SAIDA', null)).toBe(true);
    expect(podeFicarAPagar('ENTRADA', null)).toBe(false);
    expect(podeFicarAPagar('ENTRADA', lancamento({ tipo: 'ENTRADA' }))).toBe(true);
    expect(podeFicarAPagar('ENTRADA', lancamento())).toBe(false);
  });

  it('manda a situação sempre, a repetição só ao criar uma saída e a versão só ao editar', () => {
    expect(corpoDoLancamento(formulario({ repeticao: 'PARCELADO', parcelas: 3, categoria: ' Aluguel ' }), null)).toEqual({
      data: HOJE, descricao: 'Aluguel', valorCentavos: 100000, tipo: 'SAIDA', situacao: 'PAGO', categoriaId: null, categoria: 'Aluguel', contaId: null,
      paraQuem: null, forma: null, observacao: null, repeticao: 'PARCELADO', parcelas: 3,
    });
    expect(corpoDoLancamento(formulario({ tipo: 'ENTRADA', repeticao: 'MENSAL', parcelas: 3 }), null)).toMatchObject({ repeticao: null, parcelas: null });
    const editado = corpoDoLancamento(formulario({ categoriaId: 'c1', categoria: 'Texto antigo' }), lancamento());
    expect(editado).toMatchObject({ versao: 3, situacao: 'PAGO', categoriaId: 'c1', categoria: null });
    expect(editado).not.toHaveProperty('repeticao');
  });

  it('só pergunta das próximas quando a edição mexe no que elas têm', () => {
    const corpo = (f: Partial<FormularioDoLancamento>) => corpoDoLancamento(formulario({ situacao: 'A_PAGAR', ...f }), lancamento());
    expect(mexeNasProximas(corpo({}), lancamento())).toBe(false);
    expect(mexeNasProximas(corpo({ situacao: 'PAGO', data: '2026-12-20' }), lancamento())).toBe(false);
    expect(mexeNasProximas(corpo({ data: '2027-01-05' }), lancamento())).toBe(true);
    expect(mexeNasProximas(corpo({ valorCentavos: 1 }), lancamento())).toBe(true);
    expect(mexeNasProximas(corpo({ valorCentavos: 1 }), lancamento({ repeticao: null }))).toBe(false);
    expect(mexeNasProximas(corpo({ categoriaId: 'c1' }), lancamento({ categoriaId: 'c1', categoria: 'Aluguel' }))).toBe(false);
  });

  it('repete o id do pedido só com o mesmo conteúdo', () => {
    let n = 0;
    const id = () => `p${++n}`;
    const primeiro = pedidoDoEnvio(null, { a: 1 }, id);
    expect(pedidoDoEnvio(primeiro, { a: 1 }, id).id).toBe('p1');
    expect(pedidoDoEnvio(primeiro, { a: 2 }, id).id).toBe('p2');
  });

  it('diz a situação e a repetição', () => {
    expect(situacaoParaTela(lancamento({ situacao: 'PAGO' }), HOJE).texto).toBe('Pago');
    expect(situacaoParaTela(lancamento({ situacao: 'PAGO', tipo: 'ENTRADA' }), HOJE).texto).toBe('Recebido');
    expect(situacaoParaTela(lancamento(), HOJE)).toEqual({ texto: 'A pagar', tipo: 'atencao' });
    expect(situacaoParaTela(lancamento({ tipo: 'ENTRADA' }), HOJE).texto).toBe('A receber');
    expect(situacaoParaTela(lancamento({ data: '2026-12-28' }), HOJE)).toEqual({ texto: 'Vencido', tipo: 'perigo' });
    expect(repeticaoParaTela(lancamento())).toBe('Repete todo mês');
    expect(repeticaoParaTela(lancamento({ repeticao: 'PARCELADO', parcela: 3, parcelas: 12 }))).toBe('Parcela 3 de 12');
    expect(repeticaoParaTela(lancamento({ repeticao: null }))).toBeNull();
  });

  it('conta o que está sem conta', () => {
    expect(contagemParaTela({ pagamentos: 1, lancamentos: 2 })).toBe('1 pagamento e 2 lançamentos');
    expect(contagemParaTela({ pagamentos: 0, lancamentos: 1 })).toBe('1 lançamento');
    expect(contagemParaTela({ pagamentos: 0, lancamentos: 0 })).toBeNull();
  });

  it('esconde a forma online desligada, menos se já tem conta', () => {
    const desligadas = { OVERTRAINING_PAY: false, INFINITEPAY: false, KIWIFY: false };
    expect(origensParaEscolher([], desligadas)).toEqual(['PIX_DIRETO', 'DINHEIRO', 'TRANSFERENCIA', 'OUTRO']);
    expect(origensParaEscolher([{ origem: 'KIWIFY', contaId: 'a' }], desligadas)[0]).toBe('KIWIFY');
  });

  it('confere a conta e lê o saldo inicial vazio como zero e o negativo com sinal', () => {
    expect(saldoInicial({ saldo: '', negativo: true })).toBe(0);
    expect(saldoInicial({ saldo: 'R$ 1.200,00', negativo: false })).toBe(120000);
    expect(saldoInicial({ saldo: 'R$ 1.200,00', negativo: true })).toBe(-120000);
    expect(errosDaConta({ nome: 'Banco', saldo: '', negativo: false, dataInicial: HOJE }, HOJE)).toEqual({});
    expect(Object.keys(errosDaConta({ nome: ' ', saldo: 'R$ 99.000.000,00', negativo: false, dataInicial: '2026-12-30' }, HOJE)).sort()).toEqual(['dataInicial', 'nome', 'saldoInicialCentavos']);
  });

  it('confere a transferência', () => {
    expect(errosDaTransferencia({ origemId: 'a', destinoId: 'b', valorCentavos: 100, data: HOJE }, HOJE)).toEqual({});
    expect(errosDaTransferencia({ origemId: 'a', destinoId: 'a', valorCentavos: 100, data: HOJE }, HOJE).destinoId).toContain('diferente');
    expect(Object.keys(errosDaTransferencia({ origemId: null, destinoId: null, valorCentavos: null, data: '2026-12-30' }, HOJE)).sort()).toEqual(['data', 'destinoId', 'origemId', 'valorCentavos']);
  });

  it('não oferece criar uma categoria que já existe', () => {
    expect(categoriaNova('  Limpeza   geral ', [{ nome: 'Aluguel' }])).toBe('Limpeza geral');
    expect(categoriaNova('alugúel', [{ nome: 'Aluguel' }])).toBeNull();
    expect(categoriaNova(' ', [])).toBeNull();
  });
});

describe('extrato e a pagar', () => {
  const item = (i: Partial<ItemDoExtrato>): ItemDoExtrato => ({
    origem: 'LANCAMENTO', id: 'x', data: HOJE, tipo: 'SAIDA', valorCentavos: 398, contaId: null, destinoId: null, categoria: null, grupo: null,
    descricao: 'Aluguel', alunoNome: null, cobranca: null, lancamento: null, transferencia: null, ...i,
  });
  const contas = [{ id: 'a', nome: 'Pay' }, { id: 'b', nome: 'Nubank' }];

  it('diz o que é, de quem, em que conta e com que sinal', () => {
    expect(textoDoItem(item({ origem: 'TAXA', descricao: 'Taxa do recebimento', alunoNome: 'Marina Fictícia' }))).toEqual({ titulo: 'Taxa do recebimento', detalhe: 'Marina Fictícia · automática' });
    expect(textoDoItem(item({ lancamento: lancamento({ paraQuem: 'Imobiliária Exemplo', temComprovante: true, repeticao: null }) })).detalhe).toBe('Imobiliária Exemplo · com comprovante');
    expect(textoDoItem(item({ origem: 'TRANSFERENCIA', descricao: null }))).toEqual({ titulo: 'Transferência', detalhe: 'Entre as suas contas' });
    expect(contaDoItem(item({ origem: 'TRANSFERENCIA', contaId: 'a', destinoId: 'b' }), contas)).toBe('Pay → Nubank');
    expect(contaDoItem(item({}), contas)).toBe('Sem conta');
    expect(valorDoItem(item({}))).toMatch(/^−R\$\s3,98$/);
    expect(valorDoItem(item({ tipo: 'ENTRADA' }))).toMatch(/^\+/);
    expect(valorDoItem(item({ tipo: null }))).toMatch(/^R\$/);
  });

  it('separa em atrasadas, hoje, próximos 7 dias e depois, inclusive na virada do ano', () => {
    const em = (data: string) => lancamento({ id: data, data });
    expect(gruposAPagar([em('2026-12-27'), em(HOJE), em('2027-01-05'), em('2027-01-06')], HOJE).map((g) => [g.titulo, g.itens.length]))
      .toEqual([['Atrasadas', 1], ['Hoje', 1], ['Próximos 7 dias', 1], ['Depois', 1]]);
    expect(gruposAPagar([em(HOJE)], HOJE)).toHaveLength(1);
    expect(quandoVence('2026-12-27', HOJE).texto).toBe('Venceu 27/12');
    expect(quandoVence(HOJE, HOJE).texto).toBe('Vence hoje');
    expect(quandoVence('2027-01-03', HOJE).texto).toBe('Vence 03/01/2027');
  });

  it('o cartão do Início só existe com atrasada ou de hoje; desfazer pede vencimento', () => {
    const grupo = (quantidade: number) => ({ quantidade, valorCentavos: quantidade * 100 });
    expect(urgentesAPagar({ atrasadas: grupo(0), hoje: grupo(0) })).toBeNull();
    expect(urgentesAPagar(undefined)).toBeNull();
    expect(urgentesAPagar({ atrasadas: grupo(1), hoje: grupo(2) })?.quantidade).toBe(3);
    expect(podeDesfazerPagamento(lancamento({ situacao: 'PAGO' }))).toBe(true);
    expect(podeDesfazerPagamento(lancamento({ situacao: 'PAGO', vencimento: null }))).toBe(false);
    expect(podeDesfazerPagamento(lancamento())).toBe(false);
  });
});

describe('criadosComAtraso (a mesma regra do garantirProxima da API)', () => {
  const de = (data: string, repeticao: 'MENSAL' | 'ANUAL' | 'PARCELADO' | null, situacao: 'PAGO' | 'A_PAGAR' = 'A_PAGAR', parcelas: number | null = null) =>
    criadosComAtraso({ data, repeticao, situacao, parcelas }, HOJE);

  it('conta uma por mês até a primeira que não venceu, sempre da data de início', () => {
    // 31/08, 30/09, 31/10 e 30/11 atrasadas; 31/12 ainda não venceu.
    expect(de('2026-08-31', 'MENSAL')).toEqual({ total: 5, atrasados: 4 });
    expect(de('2025-01-31', 'ANUAL')).toEqual({ total: 3, atrasados: 2 });
  });

  it('a primeira já paga não conta como atrasada', () => {
    expect(de('2026-11-19', 'MENSAL', 'PAGO')).toEqual({ total: 3, atrasados: 1 });
    expect(de(HOJE, 'MENSAL', 'PAGO')).toBeNull();
    expect(de('2026-12-20', 'MENSAL', 'PAGO')).toBeNull();
  });

  it('o parcelado para no total, mesmo todo no passado', () => {
    expect(de('2025-01-10', 'PARCELADO', 'A_PAGAR', 3)).toEqual({ total: 3, atrasados: 3 });
    expect(de('2025-01-10', 'PARCELADO', 'PAGO', 3)).toEqual({ total: 3, atrasados: 2 });
  });

  it('sem repetição ou começando hoje, não há o que avisar', () => {
    expect(de('2025-01-10', null)).toBeNull();
    expect(de(HOJE, 'MENSAL')).toBeNull();
  });
});

describe('resultado do mês', () => {
  it('compara com o mês anterior sem inventar percentual', () => {
    expect(comparacao(1500, 1000)).toEqual({ valorCentavos: 1500, anteriorCentavos: 1000, diferencaCentavos: 500, percentual: 50 });
    expect(comparacao(0, 300).percentual).toBe(-100);
    expect(comparacao(200, 300).percentual).toBe(-33);
    expect(comparacao(200, 0)).toMatchObject({ diferencaCentavos: 200, percentual: null });
    expect(comparacao(200, -100)).toMatchObject({ diferencaCentavos: 300, percentual: null });
    expect(comparacao(200, null)).toMatchObject({ diferencaCentavos: null, percentual: null });
  });

  it('separa por grupo, nomeia o que não tem categoria e esconde o grupo vazio', () => {
    const totais = { receitasCentavos: 1000, despesasCentavos: 1500, resultadoCentavos: -500, retiradasCentavos: 0 };
    const dados: ResultadoDoFinanceiro = {
      mes: '2026-12', parcial: true, periodo: { de: '2026-12-01', ate: HOJE }, periodoAnterior: { de: '2026-11-01', ate: '2026-11-30' },
      totais, totaisAnteriores: null,
      categorias: [
        { categoriaId: 'r', categoria: 'Consultoria', grupo: 'RECEITA', valorCentavos: 1000, anteriorCentavos: null },
        { categoriaId: null, categoria: null, grupo: 'DESPESA', valorCentavos: 1500, anteriorCentavos: null },
      ],
    };
    const tela = resultadoParaTela(dados);
    expect(tela.resultado).toMatchObject({ valorCentavos: -500, diferencaCentavos: null });
    expect(tela.grupos.map((g) => [g.rotulo, g.total.valorCentavos])).toEqual([['Receitas', 1000], ['Despesas', 1500]]);
    expect(tela.grupos[1].categorias[0].rotulo).toBe('Sem categoria');
    const comAnterior = resultadoParaTela({ ...dados, totaisAnteriores: { ...totais, despesasCentavos: 1000, resultadoCentavos: 0 } });
    expect(comAnterior.grupos[1].total.percentual).toBe(50);
    expect(comAnterior.resultado).toMatchObject({ diferencaCentavos: -500, percentual: null });
    const semMes = resultadoParaTela({ ...dados, totais: null, totaisAnteriores: totais, categorias: [] });
    expect(semMes.resultado).toEqual({ valorCentavos: null, anteriorCentavos: -500, diferencaCentavos: null, percentual: null });
    expect(semMes.grupos).toEqual([]);
  });

  it('põe as linhas na ordem da conta, com a retirada depois do resultado, e nada quando não há categoria', () => {
    const totais = { receitasCentavos: 1000, despesasCentavos: 400, resultadoCentavos: 600, retiradasCentavos: 100 };
    const c = (grupo: 'RECEITA' | 'DESPESA' | 'RETIRADA', categoria: string | null, valorCentavos: number) => ({ categoriaId: categoria, categoria, grupo, valorCentavos, anteriorCentavos: 0 });
    const dados: ResultadoDoFinanceiro = {
      mes: '2026-12', parcial: true, periodo: { de: '2026-12-01', ate: HOJE }, periodoAnterior: { de: '2026-11-01', ate: '2026-11-30' },
      totais, totaisAnteriores: totais, categorias: [c('RECEITA', 'Consultoria', 1000), c('DESPESA', null, 400), c('RETIRADA', 'Retirada', 100)],
    };
    expect(linhasDoResultado(dados).map((l) => [l.tipo, l.rotulo, l.categoriaId, l.valorCentavos])).toEqual([
      ['grupo', 'Receitas', null, 1000], ['categoria', 'Consultoria', 'Consultoria', 1000],
      ['grupo', 'Despesas', null, 400], ['categoria', 'Sem categoria', null, 400],
      ['resultado', 'Resultado (receitas menos despesas)', null, 600],
      ['grupo', 'Retirada do dono (fora do resultado)', null, 100], ['categoria', 'Retirada', 'Retirada', 100],
    ]);
    expect(linhasDoResultado({ ...dados, totais: null, categorias: [] })).toEqual([]);

    expect(textoDaComparacao(dados)).toBe('Dezembro de 2026 está em andamento: os valores vão até 29/12. A comparação é com novembro de 2026 inteiro.');
    expect(textoDaComparacao({ ...dados, totaisAnteriores: null })).toContain('Não há dado de novembro de 2026 para comparar.');
    expect(textoDaComparacao({ ...dados, parcial: false })).toBe('Comparado com novembro de 2026.');
    expect(textoDaComparacao({ ...dados, parcial: false, totaisAnteriores: null })).toBe('Não há dado de novembro de 2026 para comparar.');
  });

  it('escreve a diferença com sinal e só mostra o percentual que existe', () => {
    const texto = (v: number | null, a: number | null) => diferencaParaTela(comparacao(v, a)).replace(/\u00A0/g, ' ');
    expect(texto(1500, 1000)).toBe('+R$ 5,00 (+50%)');
    expect(texto(200, 300)).toBe('-R$ 1,00 (-33%)');
    expect(texto(1_250_000, 1000)).toBe('+R$ 12.490,00 (+124.900%)');
    expect(texto(200, 0)).toBe('+R$ 2,00');
    expect(texto(300, 300)).toBe('Igual');
    expect(texto(0, 0)).toBe('Igual');
    expect(texto(200, null)).toBe('—');
  });
});
