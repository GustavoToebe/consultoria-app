import type { ResultadoDoFinanceiro } from '../api/financeiroTipos';
import type { Marca } from '../api/tipos';
import { documentoDoFinanceiro, NOTA_DO_RESULTADO } from './pdfResultado';

const marca: Marca = { id: 'm', nome: 'Consultoria Exemplo', corPrimaria: '#123456', fonteTitulo: 'SISTEMA' as Marca['fonteTitulo'], temaPadrao: 'CLARO' as Marca['temaPadrao'], logoUrl: null };
const resultado: ResultadoDoFinanceiro = {
  mes: '2026-10', parcial: true, periodo: { de: '2026-10-01', ate: '2026-10-19' }, periodoAnterior: { de: '2026-09-01', ate: '2026-09-30' },
  totais: { receitasCentavos: 150_000, despesasCentavos: 200_000, resultadoCentavos: -50_000, retiradasCentavos: 10_000 }, totaisAnteriores: null,
  categorias: [
    { categoriaId: 'a', categoria: '<img src=x onerror=alert(1)>', grupo: 'RECEITA', valorCentavos: 150_000, anteriorCentavos: null },
    { categoriaId: null, categoria: null, grupo: 'DESPESA', valorCentavos: 200_000, anteriorCentavos: null },
    { categoriaId: 'r', categoria: 'Retirada', grupo: 'RETIRADA', valorCentavos: 10_000, anteriorCentavos: null },
  ],
};
const documento = (r: ResultadoDoFinanceiro | null = resultado, tabelas = [] as Parameters<typeof documentoDoFinanceiro>[0]['tabelas']) =>
  documentoDoFinanceiro({ marca, logoDataUri: null, periodo: resultado.periodo, resultado: r, tabelas, emitidoEm: new Date('2026-10-19T15:00:00Z') });

it('leva o mês, o período, as linhas na ordem da conta e o aviso do mês em andamento; sem mês anterior é "—", nunca zero', () => {
  const { corpo, titulo } = documento();
  expect(titulo).toBe('Resultado - outubro de 2026');
  for (const texto of ['Resultado do mês', 'Outubro 2026', '01/10/2026 a 19/10/2026', 'Mês em andamento, até 19/10', 'Sem categoria', 'Consultoria Exemplo', NOTA_DO_RESULTADO]) expect(corpo).toContain(texto);
  expect(corpo).toContain('<tr class="sobrou"><td>Sobrou</td><td class="num">-R$\u00A0500,00</td><td class="num">—</td><td class="num">—</td></tr>');
  expect(corpo).toContain('<tr class="ficou"><td>Ficou na consultoria</td><td class="num">-R$\u00A0600,00</td>');
  expect(corpo).not.toContain('R$\u00A00,00');
  expect(corpo.indexOf('class="sobrou"')).toBeLessThan(corpo.indexOf('Retirada do dono'));
});

it('o nome da categoria sai escapado', () => {
  const { corpo } = documento();
  expect(corpo).not.toContain('<img');
  expect(corpo).toContain('&lt;img src=x');
});

it('sem o resultado, leva só as tabelas escolhidas, escapadas; tabela vazia diz que não há nada', () => {
  const { corpo, titulo } = documento(null, [
    { titulo: 'Extrato', colunas: ['Data', 'Valor'], linhas: [['02/10/2026', '<b>']] },
    { titulo: 'Cobranças por vencimento', colunas: ['Vencimento', 'Valor'], linhas: [] },
  ]);
  expect(titulo).toBe('Financeiro - 2026-10-01 a 2026-10-19');
  expect(corpo).not.toContain('Resultado do mês');
  expect(corpo).toContain('<td class="num">&lt;b&gt;</td>');
  expect(corpo).toContain('Nada no período.');
});
