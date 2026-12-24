import type { Marca } from '../api/tipos';
import { dataParaTela } from '../dominio/formatos';
import type { Celula, Coluna, Linha, Parte, SecaoDoRelatorio } from '../dominio/relatorioDoAluno';
import { BORDA_SUAVE, FUNDO_LEVE } from './cssDosTemas';
import { cabecalhoDoPdf, coresDoPdf, cssBase, esc, type Documento } from './html';
import { rodapeDaConsultoria, type ContatoDoPdf } from './secoes';

export interface DadosPdfRelatorioDoAluno {
  marca: Marca;
  logoDataUri: string | null;
  aluno: string;
  de: string;
  ate: string;
  /** As mesmas seções que a tela mostra (`dominio/relatorioDoAluno.montarRelatorio`): aqui nada é recalculado. */
  secoes: readonly SecaoDoRelatorio[];
  /** O instante em que a API respondeu. */
  geradoEm: Date;
  contato?: ContatoDoPdf;
}

export const NOTA_DO_RELATORIO = 'Feito com o que o aluno registrou no app. O que não foi registrado aparece como "—".';
export const AVISO_DE_FOTOS = 'Este arquivo contém fotos do aluno.';

const larguras = (colunas: readonly Coluna[]) => {
  const total = colunas.reduce((n, c) => n + (c.peso ?? 1), 0);
  return `<colgroup>${colunas.map((c) => `<col style="width:${(((c.peso ?? 1) / total) * 100).toFixed(2)}%">`).join('')}</colgroup>`;
};

function celula(valor: Celula, coluna: Coluna): string {
  if (typeof valor === 'string') return `<td${coluna.numero ? ' class="num"' : ''}>${esc(valor)}</td>`;
  if (valor.fracao === null) return '<td class="suave">—</td>';
  const cheio = Math.round(Math.min(1, Math.max(0, valor.fracao)) * 100);
  return `<td><div class="barra"><span class="trilho"><span class="cheio" style="width:${cheio}%"></span></span><span class="parte">${cheio}%</span></div></td>`;
}

const linha = (l: Linha, colunas: readonly Coluna[]) => ('grupo' in l
  ? `<tr class="grupo"><td colspan="${colunas.length}"><strong>${esc(l.grupo)}</strong>${l.detalhe ? `<span class="detalhe">${esc(l.detalhe)}</span>` : ''}</td></tr>`
  : `<tr>${l.celulas.map((c, i) => celula(c, colunas[i])).join('')}</tr>`);

function parte(p: Parte): string {
  switch (p.tipo) {
    case 'indicadores':
      return `<div class="indicadores bloco">${p.itens.map((i) => `<div class="indicador"><div class="rotulo">${esc(i.rotulo)}</div><div class="valor">${esc(i.valor)}</div>${i.detalhe ? `<div class="detalhe">${esc(i.detalhe)}</div>` : ''}</div>`).join('')}</div>`;
    case 'texto': return `<p class="nota">${esc(p.texto)}</p>`;
    case 'lista':
      return `${p.titulo ? `<h3>${esc(p.titulo)}</h3>` : ''}<ul>${p.itens.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
    case 'tabela':
      return `<table>${larguras(p.colunas)}<thead><tr>${p.colunas.map((c) => `<th${c.numero ? ' class="num"' : ''}>${esc(c.titulo)}</th>`).join('')}</tr></thead><tbody>${p.linhas.map((l) => linha(l, p.colunas)).join('')}</tbody></table>`;
    case 'fotos':
      return p.pares.map((par) => `<div class="bloco"><h3>${esc(par.posicao)}</h3><div class="fotos">${par.fotos.map((f) => `<div class="foto">${f.uri
        ? `<img src="${esc(f.uri)}" alt="${esc(`${par.posicao}, ${dataParaTela(f.data)}`)}">` : '<div class="sem-foto">Foto não carregada</div>'}<div class="legenda">${esc(dataParaTela(f.data))}</div></div>`).join('')}</div></div>`).join('');
  }
}

const secao = (s: SecaoDoRelatorio) => `<h2>${esc(s.titulo)}</h2>${s.vazia !== null ? `<p class="nota">${esc(s.vazia)}</p>` : s.partes.map(parte).join('')}`;

/**
 * Relatório da ficha em PDF: o cabeçalho e a cor da consultoria, o período, a data em que foi gerado e as seções escolhidas. Os
 * blocos saem direto no corpo, sem uma caixa por seção: é o que deixa a prévia (`PreviaPaginada`) e o navegador quebrarem a página
 * entre eles e entre as linhas da tabela, repetindo o cabeçalho.
 */
export function documentoRelatorioDoAluno(d: DadosPdfRelatorioDoAluno): Documento {
  const { valores, texto: marcaTexto } = coresDoPdf(d.marca);
  const comFotos = d.secoes.some((s) => s.partes.some((p) => p.tipo === 'fotos' && p.pares.some((par) => par.fotos.some((f) => f.uri))));
  const corpo = [
    cabecalhoDoPdf({
      marca: d.marca, logoDataUri: d.logoDataUri, documento: 'Relatório do aluno', aluno: d.aluno,
      periodo: `${dataParaTela(d.de)} a ${dataParaTela(d.ate)}`, emitidoEm: d.geradoEm,
    }),
    comFotos ? `<p class="nota">${AVISO_DE_FOTOS}</p>` : '',
    ...d.secoes.map(secao),
    `<div class="rodape">${esc(NOTA_DO_RELATORIO)}</div>${rodapeDaConsultoria(valores, d.geradoEm, d.contato)}`,
  ].join('');
  const css = `${cssBase(d.marca.corPrimaria, d.marca.temaPdf, d.marca.opcoesPdf)}
.doc { overflow-wrap: anywhere; }
.doc table { table-layout: fixed; font-variant-numeric: tabular-nums; }
.doc .num { text-align: right; }
.doc .num + :not(.num) { padding-left: 14pt; }
.doc h3 { font-weight: 700; }
.doc p.nota { margin: 4pt 0; }
/* O CSS do app tira os marcadores; a prévia e a impressão da web ficam na mesma página. */
.doc ul { list-style: disc; margin: 2pt 0 6pt; padding-left: 14pt; }
.doc li { margin: 2pt 0; }
.doc .indicadores { display: flex; border: 1px solid ${BORDA_SUAVE}; border-radius: 6px; margin: 4pt 0 6pt; }
.doc .indicador { flex: 1 1 0; min-width: 0; padding: 7pt 10pt; border-left: 1px solid ${BORDA_SUAVE}; }
.doc .indicador:first-child { flex: 1.6 1 0; border-left: 0; }
.doc .indicador .rotulo { font-size: 9pt; color: #555; }
.doc .indicador .valor { font-size: 15pt; font-weight: 700; line-height: 1.2; font-variant-numeric: tabular-nums; }
.doc .indicador:first-child .valor { font-size: 22pt; }
.doc .indicador .detalhe { font-size: 9pt; color: #555; }
.doc tr.grupo td { background: ${FUNDO_LEVE}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.doc tr.grupo { break-after: avoid; page-break-after: avoid; }
.doc tr.grupo .detalhe { display: block; font-size: 9pt; color: #555; }
.doc .barra { display: flex; align-items: center; gap: 6pt; }
.doc .barra .trilho { flex: 1; height: 6pt; background: ${BORDA_SUAVE}; border-radius: 3pt; overflow: hidden; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.doc .barra .cheio { display: block; height: 100%; background: ${marcaTexto}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.doc .barra .parte { width: 28pt; text-align: right; font-size: 9pt; }
.doc .fotos { display: flex; gap: 10pt; }
.doc .foto { flex: 0 1 48%; min-width: 0; }
.doc .foto img { display: block; max-width: 100%; max-height: 260pt; border-radius: 4px; }
.doc .foto .legenda { font-size: 9pt; color: #555; margin-top: 2pt; }
.doc .sem-foto { border: 1px solid ${BORDA_SUAVE}; border-radius: 4px; padding: 20pt 8pt; text-align: center; color: #555; }
`;
  return { titulo: `Relatório - ${d.aluno}`, css, corpo };
}
