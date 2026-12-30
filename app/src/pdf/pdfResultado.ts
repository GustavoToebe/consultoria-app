import type { ResultadoDoFinanceiro } from '../api/financeiroTipos';
import type { Marca } from '../api/tipos';
import { centavosParaTela, dataParaTela } from '../dominio/formatos';
import { diferencaParaTela, linhasDoResultado, mesDoResultadoPorExtenso, textoDaComparacao, type LinhaDoResultado } from '../dominio/movimentacoes';
import { mesPorExtenso } from '../dominio/seletorDeMes';
import { FUNDO_LEVE } from './cssDosTemas';
import { cabecalhoDoPdf, cssBase, esc, valoresDoPdf, type Documento } from './html';
import { rodapeDaConsultoria } from './secoes';

export interface DadosPdfResultado {
  marca: Marca;
  logoDataUri: string | null;
  /** O que a tela mostra: aqui nada é recalculado. */
  resultado: ResultadoDoFinanceiro;
  emitidoEm: Date;
}

export const NOTA_DO_RESULTADO = 'Vale a data em que o dinheiro entrou ou saiu. As taxas estão nas despesas e a retirada do dono fica fora do resultado.';

const linha = (l: LinhaDoResultado) =>
  `<tr class="${l.tipo}"><td>${esc(l.rotulo)}</td>${[centavosParaTela(l.valorCentavos), centavosParaTela(l.anteriorCentavos), diferencaParaTela(l)].map((v) => `<td class="num">${esc(v)}</td>`).join('')}</tr>`;

/** Resultado do mês em PDF: as mesmas linhas da tela, com o mês anterior ao lado. Fora das `opcoesPdf`, como o relatório do aluno; sem nome de aluno. */
export function documentoResultado({ marca, logoDataUri, resultado: r, emitidoEm }: DadosPdfResultado): Documento {
  const titulo = mesPorExtenso(r.mes);
  const corpo = [
    cabecalhoDoPdf({
      marca, logoDataUri, documento: 'Resultado do mês', titulo, periodo: `${dataParaTela(r.periodo.de)} a ${dataParaTela(r.periodo.ate)}`, emitidoEm,
    }),
    `<p class="pequeno">${esc(textoDaComparacao(r))}</p>`,
    `<table><thead><tr><th>Categoria</th><th class="num">${esc(titulo)}</th><th class="num">${esc(mesPorExtenso(r.periodoAnterior.de))}</th><th class="num">Diferença</th></tr></thead><tbody>${linhasDoResultado(r).map(linha).join('')}</tbody></table>`,
    `<div class="rodape">${esc(NOTA_DO_RESULTADO)}</div>${rodapeDaConsultoria(valoresDoPdf(marca), emitidoEm)}`,
  ].join('');
  const css = `${cssBase(marca.corPrimaria, marca.temaPdf, marca.opcoesPdf)}
.doc td { overflow-wrap: anywhere; }
.doc .num { text-align: right; font-variant-numeric: tabular-nums; overflow-wrap: normal; }
.doc tr.grupo td, .doc tr.resultado td { font-weight: 700; background: ${FUNDO_LEVE}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.doc tr.grupo { break-after: avoid; page-break-after: avoid; }
.doc tr.categoria td:first-child { padding-left: 14pt; }
`;
  return { titulo: `Resultado - ${mesDoResultadoPorExtenso(r.mes)}`, css, corpo };
}
