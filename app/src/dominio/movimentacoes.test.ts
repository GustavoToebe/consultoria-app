import type { Categoria, ContaFinanceira, Contas, LancamentoResponse } from '../api/financeiroTipos';
import {
  categoriaNova, categoriasDoTipo, contagemParaTela, contaDaBaixa, contasParaEscolher, corpoDoLancamento, dataAoTrocarSituacao, errosDaConta,
  errosDaTransferencia, errosDoLancamento, mexeNasProximas, origensParaEscolher, pedidoDoEnvio, podeFicarAPagar, repeticaoParaTela, saldoInicial,
  situacaoParaTela, type FormularioDoLancamento,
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
