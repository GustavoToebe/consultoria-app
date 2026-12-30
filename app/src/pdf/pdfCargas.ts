import type { Marca } from '../api/tipos';
import { montagensDoAparelho, partesDosLados } from '../dominio/aparelho';
import { dataParaTela } from '../dominio/formatos';
import { textoDoVolume, totalDeRegistros, type DivisaoRelatorio, type LinhaCarga } from '../dominio/relatorio';
import { textoDaCarga, type UnidadeDeCarga } from '../dominio/unidadeDeCarga';
import { textoSobre } from '../tema/tokens';
import type { ValoresPdf } from '../dominio/configuracaoPdf';
import { BORDA_SUAVE } from './cssDosTemas';
import { ajustesDoGerador } from './cssDosAjustes';
import { cabecalhoDoPdf, coresDoPdf, cssBase, esc, type Documento } from './html';
import { cssDasSecoes, rodapeDaConsultoria, secoesMontadas, type ContatoDoPdf } from './secoes';

export interface DadosPdfCargas {
  marca: Marca;
  logoDataUri: string | null;
  aluno: string;
  de: string;
  ate: string;
  divisoes: DivisaoRelatorio[];
  rodapePdf: string | null;
  emitidoEm: Date;
  /** WhatsApp e redes da consultoria para o rodapé (`pdf/secoes`); só saem se ela ligou. */
  contato?: ContatoDoPdf;
  /** Unidade de quem vê o PDF (padrão kg): cada um na dele, o aluno ou o treinador. */
  unidade?: UnidadeDeCarga;
}

export const TEXTO_FEITO_SEM_CARGA_NA_TABELA = 'Feito, sem carga';

/**
 * Carga da linha: "75 kg", "Sem carga" (peso corporal), "Carga variável" (etapas com cargas diferentes; nunca a maior nem a
 * última), "Feito, sem carga" (D4: a série de trabalho foi marcada sem carga; única exceção ao "—") ou "—" (nada registrado).
 */
export function textoCarga(l: LinhaCarga, unidade: UnidadeDeCarga = 'kg'): string {
  if (l.carga !== null) return textoDaCarga(l.carga, unidade);
  if (l.cargaVariavel) return 'Carga variável';
  if (l.semCarga) return 'Sem carga';
  return l.feitoSemCarga ? TEXTO_FEITO_SEM_CARGA_NA_TABELA : '—';
}

/** Repetições da linha: os blocos da série por etapa ("4+4+4+2 = 14"), "6 reps" ou "—" (na tabela só "Feito, sem carga" foge do "—"). */
export function textoReps(l: LinhaCarga): string {
  if (l.etapas !== null) return l.etapas;
  if (l.repeticoes === null) return '—';
  return `${l.repeticoes} reps`;
}

/** Última coluna: o volume do exercício no dia e, embaixo, o aparelho (com o peso por ponto) e as observações do aluno; "—" sem nada. */
function celulaDeDetalhe(l: LinhaCarga, unidade: UnidadeDeCarga): string {
  const volume = textoDoVolume(l.volume, unidade);
  const aparelhos = l.montadas ? montagensDoAparelho(l.montadas, unidade) : null;
  const partes = [
    volume ? `<span class="suave">${esc(volume)}</span>` : '',
    aparelhos ? `<span class="suave">Aparelho: ${partesDosLados(aparelhos).map((p) => (p.destaque ? `<strong>${esc(p.texto)}</strong>` : esc(p.texto))).join('')}</span>` : '',
    l.observacoes.length ? `<span class="obs">${l.observacoes.map(esc).join(' · ')}</span>` : '',
  ].filter(Boolean);
  return partes.length ? partes.join('<br>') : '—';
}

/** Regras próprias do relatório por estilo de cabeçalho (`FAIXA` não acrescenta nada; `LINHA` e `CARTAO` = Minimalista e Marcante). Fundo sempre com texto em `textoSobre`. */
function cssDoTemaDeCargas(estilo: ValoresPdf['cabecalho']['estilo'], marca: string): string {
  if (estilo === 'LINHA') {
    return `.doc .titulo-divisao { background: none; border-left: 0; border-bottom: 1px solid ${marca}; border-radius: 0; padding-left: 0; }
`;
  }
  if (estilo === 'CARTAO') {
    return `.doc .titulo-divisao { background: ${marca}; color: ${textoSobre(marca)}; border-left: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.doc .titulo-divisao .pequeno { color: inherit; }
.doc .exercicio { border-color: ${BORDA_SUAVE}; border-radius: 6pt; }
`;
  }
  return '';
}

/**
 * Relatório de cargas (como o do protótipo): divisão → exercício → uma linha por dia com a carga de trabalho, as
 * repetições e a observação do aluno. Só o que foi registrado.
 */
export function documentoCargas(d: DadosPdfCargas): Documento {
  const { valores, fundo: marca, texto: marcaTexto, textoNoCinza } = coresDoPdf(d.marca);
  const total = totalDeRegistros(d.divisoes);
  const divisoes = d.divisoes
    .map((div) => {
      const exercicios = div.exercicios
        .map((e) => {
          const linhas = e.linhas
            .map(
              (l) => `<tr><td><strong>${esc(dataParaTela(l.data))}</strong></td><td class="carga">${esc(textoCarga(l, d.unidade))}</td>` +
                `<td>${esc(textoReps(l))}</td><td>${esc(l.series)}</td>` +
                `<td>${celulaDeDetalhe(l, d.unidade ?? 'kg')}</td></tr>`,
            )
            .join('');
          return `<div class="exercicio bloco"><div class="cab"><strong>${esc(e.nome)}</strong><span class="pequeno">${e.linhas.length} ${e.linhas.length === 1 ? 'sessão' : 'sessões'}</span></div>` +
            `<table><thead><tr><th style="width:14%">Data</th><th style="width:18%">Carga de trabalho</th><th style="width:22%">Reps</th><th style="width:9%">Séries</th><th>Volume e observação</th></tr></thead><tbody>${linhas}</tbody></table></div>`;
        })
        .join('');
      return `<div class="divisao"><div class="titulo-divisao"><span>${esc(div.nome)}</span><span class="pequeno">${div.exercicios.length} ${div.exercicios.length === 1 ? 'exercício' : 'exercícios'}</span></div>${exercicios}</div>`;
    })
    .join('');

  const corpo = [
    cabecalhoDoPdf({
      marca: d.marca,
      logoDataUri: d.logoDataUri,
      documento: 'Relatório de cargas',
      aluno: d.aluno,
      periodo: `${dataParaTela(d.de)} a ${dataParaTela(d.ate)}`,
      emitidoEm: d.emitidoEm,
    }),
    ...secoesMontadas('cargas', valores, {
      RESUMO: `<div class="resumo"><span><strong>${esc(d.aluno)}</strong><br><span class="suave">Período: ${esc(dataParaTela(d.de))} a ${esc(dataParaTela(d.ate))}</span></span>` +
        `<span style="text-align:right"><strong style="color:${marcaTexto}">${total} ${total === 1 ? 'registro' : 'registros'}</strong><br><span class="pequeno">Agrupado por divisão do plano</span></span></div>`,
      CARGAS: divisoes || '<p class="suave">Nenhum registro no período.</p>',
    }).map((s) => s.html),
    `<div class="rodape">${d.rodapePdf ? `${esc(d.rodapePdf)} · ` : ''}Carga e repetições como o aluno registrou no app.</div>${rodapeDaConsultoria(valores, d.emitidoEm, d.contato)}`,
  ].join('');

  const css = `${cssBase(d.marca.corPrimaria, d.marca.temaPdf, d.marca.opcoesPdf)}
.doc .resumo { display: flex; justify-content: space-between; gap: 12pt; border: 1px solid #ddd; border-radius: 6px; padding: 8pt 10pt; margin: 6pt 0 10pt; }
.doc .divisao { margin-top: 12pt; }
.doc .titulo-divisao { display: flex; justify-content: space-between; align-items: center; background: #f3f3f4; border-left: 4px solid ${marca}; border-radius: 4px; padding: 6pt 10pt; font-weight: 700; font-size: 11.5pt; text-transform: uppercase; letter-spacing: .6px; break-after: avoid; page-break-after: avoid; }
.doc .exercicio { border: 1px solid #ddd; border-radius: 6px; margin: 6pt 0; overflow: hidden; }
.doc .exercicio .cab { display: flex; justify-content: space-between; align-items: center; padding: 5pt 8pt; background: #fafafa; border-bottom: 1px solid #ddd; }
.doc .exercicio table { margin: 0; }
.doc .exercicio th { background: #fff; color: #666; border-bottom: 1px solid #ddd; }
.doc table, .doc .resumo { font-variant-numeric: tabular-nums; }
.doc .carga { color: ${textoNoCinza}; font-weight: 700; }
.doc .obs { display: inline-block; border-left: 3px solid #d4a017; padding-left: 5pt; font-style: italic; }
${cssDoTemaDeCargas(valores.cabecalho.estilo, marca)}${ajustesDoGerador('CARGAS', valores)}${cssDasSecoes('cargas', valores)}`;
  return { titulo: `Cargas - ${d.aluno}`, css, corpo };
}
