import type { ResultadoDoFinanceiro } from '../api/financeiroTipos';
import type { Marca } from '../api/tipos';
import type { TabelaExportada } from '../dominio/exportacaoFinanceira';
import { centavosParaTela, dataParaTela } from '../dominio/formatos';
import { diferencaParaTela, linhasDoResultado, mesDoResultadoPorExtenso, textoDaComparacao, type LinhaDoResultado } from '../dominio/movimentacoes';
import { mesPorExtenso } from '../dominio/seletorDeMes';
import { FUNDO_LEVE } from './cssDosTemas';
import { cabecalhoDoPdf, cssBase, esc, valoresDoPdf, type Documento } from './html';
import { rodapeDaConsultoria } from './secoes';

export interface DadosPdfDoFinanceiro {
  marca: Marca;
  logoDataUri: string | null;
  periodo: { de: string; ate: string };
  /** O que a tela mostra: aqui nada é recalculado. Nulo = o arquivo não leva o Resultado. */
  resultado: ResultadoDoFinanceiro | null;
  /** Extrato e cobranças, quando escolhidos. */
  tabelas?: readonly TabelaExportada[];
  emitidoEm: Date;
}

export const NOTA_DO_RESULTADO = 'Vale a data em que o dinheiro entrou ou saiu. As taxas estão nas despesas. Confira com o seu contador antes de usar para imposto.';

const linha = (l: LinhaDoResultado) =>
  `<tr class="${l.tipo}"><td>${esc(l.rotulo)}</td>${[centavosParaTela(l.valorCentavos), centavosParaTela(l.anteriorCentavos), diferencaParaTela(l)].map((v) => `<td class="num">${esc(v)}</td>`).join('')}</tr>`;

const doResultado = (r: ResultadoDoFinanceiro) => [
  `<p class="pequeno">${esc(textoDaComparacao(r))}</p>`,
  `<table><thead><tr><th>Categoria</th><th class="num">${esc(mesPorExtenso(r.mes))}</th><th class="num">${esc(mesPorExtenso(r.periodoAnterior.de))}</th><th class="num">Diferença</th></tr></thead><tbody>${linhasDoResultado(r).map(linha).join('')}</tbody></table>`,
  `<div class="rodape">${esc(NOTA_DO_RESULTADO)}</div>`,
].join('');

/** A última coluna é sempre o valor. */
const tabela = ({ titulo, colunas, linhas }: TabelaExportada) => {
  const celula = (tag: 'td' | 'th') => (texto: string, i: number) => `<${tag}${i === colunas.length - 1 ? ' class="num"' : ''}>${esc(texto)}</${tag}>`;
  const corpo = linhas.map((l) => `<tr>${l.map(celula('td')).join('')}</tr>`).join('');
  return `<h2>${esc(titulo)}</h2>${linhas.length ? `<table><thead><tr>${colunas.map(celula('th')).join('')}</tr></thead><tbody>${corpo}</tbody></table>` : '<p class="pequeno">Nada no período.</p>'}`;
};

/** O PDF do Financeiro: o resultado do mês (com o anterior ao lado) e, se escolhidos, o extrato e as cobranças do período. Fora das `opcoesPdf`, como o relatório do aluno. */
export function documentoDoFinanceiro({ marca, logoDataUri, periodo, resultado: r, tabelas = [], emitidoEm }: DadosPdfDoFinanceiro): Documento {
  const titulo = r ? mesPorExtenso(r.mes) : 'Financeiro';
  const corpo = [
    cabecalhoDoPdf({
      marca, logoDataUri, documento: r ? 'Resultado do mês' : 'Exportação', titulo, periodo: `${dataParaTela(periodo.de)} a ${dataParaTela(periodo.ate)}`, emitidoEm,
    }),
    r ? doResultado(r) : '',
    ...tabelas.map(tabela),
    rodapeDaConsultoria(valoresDoPdf(marca), emitidoEm),
  ].join('');
  const css = `${cssBase(marca.corPrimaria, marca.temaPdf, marca.opcoesPdf)}
.doc td { overflow-wrap: anywhere; }
.doc .num { text-align: right; font-variant-numeric: tabular-nums; overflow-wrap: normal; white-space: nowrap; }
.doc tr.grupo td, .doc tr.sobrou td, .doc tr.ficou td { font-weight: 700; background: ${FUNDO_LEVE}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.doc tr.grupo { break-after: avoid; page-break-after: avoid; }
.doc tr.categoria td:first-child { padding-left: 14pt; }
`;
  return { titulo: r ? `Resultado - ${mesDoResultadoPorExtenso(r.mes)}` : `Financeiro - ${periodo.de} a ${periodo.ate}`, css, corpo };
}
