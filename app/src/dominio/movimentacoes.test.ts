import type { Categoria, ContaFinanceira, Contas } from '../api/financeiroTipos';
import { categoriasDoTipo, contaDaBaixa, contasParaEscolher } from './movimentacoes';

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
});
