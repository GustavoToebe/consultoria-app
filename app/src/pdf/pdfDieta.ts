import type { ConteudoDieta, ItemDieta, Marca, Refeicao, RegistroPeso, Suplemento } from '../api/tipos';
import { NOMES_DOS_DIAS } from '../dominio/calendario';
import { secoesDaDieta, soAVariacao } from '../dominio/variacoesDaDieta';
import { algumValorParcial, modoDePreparoParaMostrar, nomeDaOpcao, opcaoDoTotalDoDia, somar, textoDaAgua, textoEscolhaDasOpcoes, totalDoDia, type TotaisComFibra } from '../dominio/dieta';
import { textoDaQuantidade } from '../dominio/medidaCaseira';
import { textoDoSubstituto } from '../dominio/substitutos';
import { DIAS_DO_PERIODO, NOTA_DA_LISTA, NOTA_DA_PREVIA, type LinhaDaLista, type PeriodoDaLista } from '../dominio/listaDeCompras';
import { cabecalhoDaTabela, corpoDaTabela } from './pdfListaDeCompras';
import { ergogenicosPreenchidos } from '../dominio/ergogenicos';
import { valoresVisiveis, type ValoresVisiveis } from '../dominio/exibicaoDosValores';
import { dataParaTela, numeroParaTela } from '../dominio/formatos';
import { doseNaTela } from '../dominio/doseDoSuplemento';
import { linkParaAbrir } from '../dominio/links';
import { tomDaVariacaoDoPeso } from '../dominio/corDaVariacaoDoPeso';
import { tituloDoPlano } from '../dominio/tituloDoPlano';
import { variacaoDoPeso } from '../dominio/variacaoDoPeso';
import { textoSobre } from '../tema/tokens';
import type { ValoresPdf } from '../dominio/configuracaoPdf';
import { CINZA_DO_TEXTO_FRACO, FUNDO_LEVE } from './cssDosTemas';
import { ajustesDoGerador } from './cssDosAjustes';
import { cabecalhoDoPdf, coresDoPdf, cssBase, esc, escLinhas, type Documento } from './html';
import { cssDasSecoes, rodapeDaConsultoria, secoesMontadas, type ContatoDoPdf } from './secoes';
import { htmlFormatadoNoPdf } from './textoFormatadoNoPdf';

export interface DadosPdfDieta {
  marca: Marca;
  logoDataUri: string | null;
  aluno: string;
  titulo: string;
  versao: number | null;
  /** Início do período do plano (o da pasta); sem ele, a linha "Data Início" não sai. */
  inicio: string | null;
  conteudo: ConteudoDieta;
  /** Uid de uma variação: o PDF leva só ela. Nulo, ausente ou desconhecido = todas as variações. */
  variacaoUid?: string | null;
  pesos: RegistroPeso[];
  rodapePdf: string | null;
  emitidoEm: Date;
  /** WhatsApp e redes da consultoria para o rodapé (`pdf/secoes`); só saem se ela ligou. */
  contato?: ContatoDoPdf;
  /**
   * Lista de compras no fim do PDF. Sem este campo o HTML é o da dieta simples.
   * Os fatores da conta já estão nas linhas; `mostrarFatores` só liga as colunas.
   */
  lista?: {
    periodo: PeriodoDaLista;
    opcoes: string[];
    linhas: LinhaDaLista[];
    mostrarFatores: boolean;
  };
}

const g = (v: number | null) => (v === null ? '—' : `${numeroParaTela(v, 1)} g`);
const kcal = (v: number | null) => (v === null ? '—' : `${numeroParaTela(v, 0)} kcal`);

/** Soma de só uma parte dos itens (algum sem fibra informada): o número leva "(parcial)"; "—" nunca é parcial. */
const fibraParcial = (t: TotaisComFibra) => t.fibra !== null && !t.fibraCompleta;
/** Fibra (V089): neutra, fora da kcal; "—" sem valor, nunca zero. */
const fibra = (t: TotaisComFibra) => `${g(t.fibra)}${fibraParcial(t) ? ' (parcial)' : ''}`;

/** Kcal e macros que somam só os itens com valor (01/12, a regra da fibra): "(parcial)" depois do número, como na tela. */
const p = (t: TotaisComFibra, m: keyof TotaisComFibra['parcial']) => (t.parcial[m] ? ' (parcial)' : '');
const kcalT = (t: TotaisComFibra) => `${kcal(t.kcal)}${p(t, 'kcal')}`;
const gT = (t: TotaisComFibra, m: 'proteina' | 'carboidrato' | 'gordura') => `${g(t[m])}${p(t, m)}`;

const TUDO: ValoresVisiveis = valoresVisiveis('COMPLETO');

/** Kcal, macros e fibra numa linha; sem a kcal ("Sem kcal" do aluno, D1 de 14/12), começa nos macros. */
export function textoTotaisPdf(t: TotaisComFibra, v: ValoresVisiveis = TUDO): string {
  return [v.kcal ? kcalT(t) : null, `P: ${gT(t, 'proteina')}`, `C: ${gT(t, 'carboidrato')}`, `G: ${gT(t, 'gordura')}`, v.fibra ? `Fibra: ${fibra(t)}` : null]
    .filter(Boolean).join(' · ');
}

/** Algum valor à vista soma só uma parte dos itens (sem a kcal, só os macros contam). */
const algumParcialVisivel = (t: TotaisComFibra, v: ValoresVisiveis) => (v.kcal ? algumValorParcial(t) : t.parcial.proteina || t.parcial.carboidrato || t.parcial.gordura);

/** "seg, qua, sex" para os dias da variação (1 = segunda ... 7 = domingo), em ordem; sem dia válido, "—". */
/** A nota sob o total do dia ("Total do dia considerando a opção A de cada refeição." ou "Total do dia · Principal de cada refeição."); já escapada. */
function fraseDoTotal(refeicoes: Refeicao[], inicio: string): string {
  const { padrao, nome } = opcaoDoTotalDoDia(refeicoes);
  return esc(padrao ? `${inicio} considerando a ${nome} de cada refeição.` : `${inicio} · ${nome} de cada refeição.`);
}

export function textoDosDias(dias: number[]): string {
  const validos = [...new Set(dias)].filter((d) => Number.isInteger(d) && d >= 1 && d <= 7).sort((a, b) => a - b);
  return validos.length ? validos.map((d) => NOMES_DOS_DIAS[d % 7]).join(', ') : '—';
}

/** Nome do suplemento; vira link só se o link passa na regra (https sem credenciais). Nome e link passam por `esc()`. */
export function nomeDoSuplemento(s: Pick<Suplemento, 'nome' | 'link'>): string {
  const nome = esc(s.nome) || '—';
  const url = linkParaAbrir(s.link);
  return url ? `<a href="${esc(url)}">${nome}</a>` : nome;
}

/** A dose como na tela do aluno (`doseNaTela`, 01/12): a principal e, numa linha suave embaixo, o parêntese do fim; vazia, "—". */
export function celulaDaDose(dose: string): string {
  const { principal, detalhe } = doseNaTela(dose);
  return `${esc(principal) || '—'}${detalhe ? `<br><span class="suave">${esc(detalhe)}</span>` : ''}`;
}

/** Cor da faixa de cada opção (A usa a cor da marca). */
const COR_OPCAO = ['', '#1A5276', '#117A65', '#7D3C98'];
const NAVY = '#1A1A2E';

function linhaItem(i: ItemDieta, cor: string, v: ValoresVisiveis): string {
  // Com medida caseira, "4 colheres de sopa (100 g)": o peso real sempre aparece (D4).
  const qtd = textoDaQuantidade(i);
  // Observação do alimento: só texto abaixo da linha (nada é calculado); vazia ou nula não gera linha.
  const obs = i.observacao?.trim();
  const valores = v.macros ? ` <span class="macros">| ${esc(textoTotaisPdf(somar([i]), v))}</span>` : '';
  // Substitutos (D3): linhas recuadas, só nome e quantidade (não somam e não têm valores a esconder).
  const subs = (i.substitutos ?? []).map((s) => `<div class="sub">ou ${esc(textoDoSubstituto(s))}</div>`).join('');
  return `<div class="item">• ${esc(i.nome)} <strong style="color:${cor}">${esc(qtd)}</strong>${valores}${obs ? `<div class="obs">${escLinhas(obs)}</div>` : ''}${subs}</div>`;
}

function secaoDaLista(lista: NonNullable<DadosPdfDieta['lista']>, versao: number | null, cor: string, comVariacoes: boolean): string {
  const dias = DIAS_DO_PERIODO[lista.periodo];
  const tabela = lista.linhas.length
    ? `<table><thead>${cabecalhoDaTabela(lista.mostrarFatores)}</thead><tbody>${corpoDaTabela(lista.linhas, lista.mostrarFatores)}</tbody></table>`
    : '<div class="suave">—</div>';
  const previa = versao ? '' : `<div class="rodape">${esc(NOTA_DA_PREVIA)}</div>`;
  return `<div class="lista-pdf"><h2 class="sec" style="color:${cor}">Lista de compras · ${dias} dias</h2>
${comVariacoes ? '<div class="pequeno">Cada variação entra pelo número de dias dela na semana.</div>\n' : ''}${lista.opcoes.length ? `<div class="pequeno">${lista.opcoes.map(esc).join(' · ')}</div>` : ''}
${tabela}
<div class="rodape">${esc(NOTA_DA_LISTA)}</div>${previa}</div>`;
}

/**
 * Variação no PDF como na tela: seta e sinal sempre, e a cor da meta efetiva do item (verde no caminho da meta, vermelho
 * contra; sem meta, sem cor). Nunca a cor da marca. O PDF é fundo branco: os tons de status do tema claro.
 */
function celulaDaVariacao(p: RegistroPeso): string {
  const v = variacaoDoPeso(p);
  if (!v) return '<td>—</td>';
  const tom = tomDaVariacaoDoPeso(p.variacao, p.metaDoPeso);
  // O PDF não segue o tema do app: verde e vermelho fixos (os do CLARO até 16/11), senão o documento muda a cada ajuste de token.
  const cor = tom === 'positivo' ? '#125C32' : tom === 'problema' ? '#B71C1C' : null;
  const seta = v.seta === 'sobe' ? '▲ ' : v.seta === 'desce' ? '▼ ' : '';
  return `<td${cor ? ` style="color:${cor}"` : ''}>${esc(`${seta}${v.texto}`)}</td>`;
}

const CSS_DIETA = `
.doc .barra { height: 12pt; margin: 14pt 0 10pt; }
.doc h2.sec { border: 0; padding: 0; font-size: 11pt; text-transform: uppercase; margin: 8pt 0 6pt; }
.doc table.id td { border: 0; padding: 4pt 8pt; }
.doc table.id tr:nth-child(even) td { background: #f4f4f4; }
.doc table.id td:first-child { width: 28%; font-weight: 700; font-size: 9.5pt; color: ${NAVY}; }
.doc table.macros td { border: 1px solid #ddd; padding: 5pt 8pt; }
.doc table.macros tr:nth-child(even) td { background: #f4f4f4; }
.doc table.macros td:last-child { font-weight: 800; }
.doc .refeicao { margin: 8pt 0 12pt; }
.doc .refeicao > .cab { background: ${NAVY}; color: #fff; font-weight: 800; padding: 6pt 8pt; font-size: 10.5pt; break-after: avoid; page-break-after: avoid; }
.doc .opcao > .cab { color: #fff; font-weight: 800; font-size: 9pt; padding: 3pt 8pt 3pt 18pt; margin: 6pt 0 4pt; letter-spacing: .5px; }
.doc .item { margin: 2pt 0; }
.doc .item .macros { color: ${CINZA_DO_TEXTO_FRACO}; font-size: 9pt; }
.doc .item .obs { color: ${CINZA_DO_TEXTO_FRACO}; font-size: 9pt; margin: 0 0 0 9pt; }
.doc .item .sub { font-size: 9pt; margin: 0 0 0 18pt; }
.doc .total { font-size: 9pt; font-weight: 700; margin: 3pt 0 2pt; }
.doc .escolha { font-size: 9pt; font-weight: 700; margin: 4pt 0 0; }
.doc .preparo { margin: 6pt 0 2pt; padding: 5pt 8pt; border-left: 3px solid #bbb; background: #f7f7f7; break-inside: avoid; page-break-inside: avoid; }
.doc .preparo strong { display: block; font-size: 9pt; text-transform: uppercase; letter-spacing: .4px; margin-bottom: 2pt; }
.doc .orient { margin-bottom: 3pt; }
.doc table.dark th { background: ${NAVY}; color: #fff; }
.doc table.dark td { border: 1px solid #ddd; font-weight: 700; }
.doc table.dark tr:nth-child(even) td { background: #f4f4f4; }
.doc .centro { text-align: center; }
.doc .lista-pdf { break-inside: avoid; page-break-inside: avoid; }
`;

/**
 * Regras da dieta por estilo de cabeçalho (`FAIXA`, o Clássico, não acrescenta nada; `LINHA` e `CARTAO` reproduzem o Minimalista e o
 * Marcante). Fundo na cor de destaque ou escuro sempre com texto
 * legível: no `MINIMALISTA` as faixas escuras viram linhas e o texto é escuro; no `MARCANTE` o cabeçalho das tabelas é leve.
 */
function cssDoTemaDeDieta(estilo: ValoresPdf['cabecalho']['estilo'], cor: string): string {
  if (estilo === 'LINHA') {
    return `.doc .refeicao > .cab { background: none; color: #111; padding: 4pt 0; border-bottom: 1px solid ${cor}; }
.doc .opcao > .cab { background: none !important; color: #111 !important; padding: 2pt 0 2pt 6pt; border-left: 2pt solid ${cor}; }
.doc table.dark th { background: none; color: #333; }
.doc table.id tr:nth-child(even) td, .doc table.macros tr:nth-child(even) td, .doc table.dark tr:nth-child(even) td { background: none; }
.doc .barra { height: 1px; margin: 10pt 0; }
`;
  }
  if (estilo === 'CARTAO') {
    // O canto da faixa da refeição vem do raio do `.cab`, não de `overflow: hidden` no cartão, que pode cortar o que passa
    // para a página seguinte na impressão.
    return `.doc .barra { display: none; }
.doc > .refeicao { padding: 0 0 6pt; }
.doc > .refeicao > .cab { border-radius: 5pt 5pt 0 0; }
.doc .refeicao > :not(.cab) { margin-left: 10pt; margin-right: 10pt; }
.doc table.dark th { background: ${FUNDO_LEVE}; color: #333; }
`;
  }
  return '';
}

/**
 * PDF da dieta no layout do Saraiva Team (barras da marca, refeições em faixas escuras), com o cabeçalho comum dos PDFs
 * (logo na faixa da marca). Refeição com várias opções diz para escolher uma; o modo de preparo sai no fim da refeição,
 * com as quebras de linha. O que o aluno vê dos valores (`exibicaoValores`, D1 de 14/12) vale aqui também: "Sem kcal" tira a
 * kcal das linhas e dos totais; "Só quantidades" tira macros, fibra e todos os totais (o bloco da distribuição diária some).
 */
export function documentoDieta(d: DadosPdfDieta): Documento {
  const c = soAVariacao(d.conteudo, d.variacaoUid ?? null);
  const v = valoresVisiveis(c.exibicaoValores);
  const titulo = tituloDoPlano(d.titulo, 'dieta', d.aluno);
  const { valores, fundo: cor, texto: corTexto, textoNoCinza } = coresDoPdf(d.marca);
  const barra = `<div class="barra" style="background:${cor}"></div>`;
  const sec = (t: string) => `<h2 class="sec" style="color:${corTexto}">${esc(t)}</h2>`;
  const comVariacoes = c.variacoes.length > 0;
  const tabelaDoTotal = (t: TotaisComFibra) => `<table class="macros"><tbody>
${v.kcal ? `<tr><td>Calorias Totais</td><td style="color:${textoNoCinza}">${esc(kcalT(t))}</td></tr>\n` : ''}<tr><td>Proteína</td><td style="color:${textoNoCinza}">${esc(gT(t, 'proteina'))}</td></tr>
<tr><td>Carboidrato</td><td style="color:${textoNoCinza}">${esc(gT(t, 'carboidrato'))}</td></tr>
<tr><td>Gordura</td><td style="color:${textoNoCinza}">${esc(gT(t, 'gordura'))}</td></tr>
${v.fibra ? `<tr><td>Fibra</td><td>${esc(fibra(t))}</td></tr>` : ''}</tbody></table>${algumParcialVisivel(t, v) ? `<div class="pequeno">${esc('Valores parciais: há itens sem valor informado.')}</div>` : ''}${v.fibra && fibraParcial(t) ? `<div class="pequeno">${esc('Fibra parcial: há itens sem fibra informada.')}</div>` : ''}`;
  // Nome do aluno e data de emissão ficam no cabeçalho comum (`cabecalhoDoPdf`), sem repetir aqui.
  const identificacao = [
    ['Objetivo', c.objetivo],
    ...(d.inicio ? [['Data Início', dataParaTela(d.inicio)]] : []),
    ...(textoDaAgua(c.aguaLitros) ? [['Água', textoDaAgua(c.aguaLitros)]] : []),
  ]
    .map(([r, v]) => `<tr><td>${esc(r)}</td><td>${esc(v || '—')}</td></tr>`)
    .join('');
  const htmlDasRefeicoes = (lista: Refeicao[]) => lista
    .map((r, ri) => {
      const varias = r.opcoes.length > 1;
      const opcoes = r.opcoes
        .map((o, oi) => {
          const corOpcao = oi === 0 ? cor : (COR_OPCAO[oi] ?? NAVY);
          const corDoItem = oi === 0 ? corTexto : corOpcao;
          // O CSS da faixa já é branco: só o fundo claro (destaque amarelo, por exemplo) leva a cor no atributo.
          const textoDaFaixa = textoSobre(corOpcao) === '#FFFFFF' ? '' : `;color:${textoSobre(corOpcao)}`;
          const faixa = varias ? `<div class="cab" style="background:${corOpcao}${textoDaFaixa}">▸ ${esc(nomeDaOpcao(o.rotulo).toUpperCase())}</div>` : '';
          const itens = o.itens.map((i) => linhaItem(i, varias ? corDoItem : corTexto, v)).join('') || '<div class="suave">—</div>';
          const total = v.macros ? `<div class="total">Total: ${esc(textoTotaisPdf(somar(o.itens), v))}</div>` : '';
          return `<div class="opcao">${faixa}${itens}${total}</div>`;
        })
        .join('');
      // Opções são alternativas: o PDF diz para escolher uma (nada é somado nem comparado entre elas).
      const escolha = textoEscolhaDasOpcoes(r.opcoes.map((o) => o.rotulo));
      const preparo = modoDePreparoParaMostrar(r.modoDePreparo);
      return `<div class="refeicao">
<div class="cab">Sugestão — Refeição ${ri + 1} — ${esc(r.nome.toUpperCase())}${r.horario ? ` (${esc(r.horario)})` : ''}</div>
${r.observacao ? `<div class="suave">${escLinhas(r.observacao)}</div>` : ''}${escolha ? `<div class="escolha">${esc(escolha)}</div>` : ''}${opcoes}${
        preparo ? `<div class="preparo"><strong>Modo de preparo</strong>${escLinhas(preparo)}</div>` : ''
      }</div>`;
    })
    .join('');
  // Sem variação, a dieta de sempre (macros do dia e refeições); com variações, uma seção por variação: rótulo, dias em
  // texto, total do dia dela e refeições. Orientações, suplementos e o resto abaixo são globais.
  const planoAlimentar = comVariacoes
    ? [
        sec('Sugestão de plano alimentar'),
        ...secoesDaDieta(c).map((s) => `<div class="bloco">${sec(`Variação · ${s.rotulo ?? ''}`)}<div class="escolha">Dias: ${esc(textoDosDias(s.dias))}</div>
${v.macros ? `${tabelaDoTotal(totalDoDia(s.refeicoes))}\n<div class="pequeno">${fraseDoTotal(s.refeicoes, 'Total do dia desta variação')}</div>` : ''}</div>
${htmlDasRefeicoes(s.refeicoes) || '<div class="suave">—</div>'}`),
      ]
    : [
        ...(v.macros ? [`<div class="bloco">${sec('Distribuição diária de macronutrientes')}
${tabelaDoTotal(totalDoDia(c.refeicoes))}
<div class="pequeno">${fraseDoTotal(c.refeicoes, 'Total do dia')}</div></div>`, barra] : []),
        sec('Sugestão de plano alimentar'),
        htmlDasRefeicoes(c.refeicoes) || '<div class="suave">—</div>',
      ];
  const suplementos = c.suplementacao.filter((s) => s.nome || s.dose || s.horario || s.observacao || s.cupom?.trim());
  const ergogenicos = ergogenicosPreenchidos(c.ergogenicos);
  const comPrescricao = ergogenicos.some((e) => e.prescricao.trim() !== '');
  const secoes = secoesMontadas('dieta', valores, {
    IDENTIFICACAO: `<div class="bloco">${sec('Identificação do aluno')}<table class="id"><tbody>${identificacao}</tbody></table></div>`,
    REFEICOES: planoAlimentar.join('\n'),
    ORIENTACOES: [
      ...(c.orientacoes.length
        ? [`<div class="bloco">${sec('Orientações e recomendações')}${c.orientacoes
            .map((o) => `<div class="orient">${o.titulo ? `<strong>${esc(o.titulo)}:</strong> ` : ''}${htmlFormatadoNoPdf(o.texto)}</div>`)
            .join('')}</div>`]
        : []),
      ...(c.observacoes ? [`<div class="bloco"><strong>Observações e Diretrizes do Protocolo:</strong><div class="suave">${htmlFormatadoNoPdf(c.observacoes)}</div></div>`] : []),
    ].join('\n'),
    SUPLEMENTOS: suplementos.length
      ? `<div class="bloco">${sec('Sugestão de suplementação')}<table class="dark"><thead><tr><th>Suplemento</th><th>Dose</th><th>Horário</th><th>Obs</th></tr></thead><tbody>${suplementos
          .map((s) => `<tr><td>${nomeDoSuplemento(s)}${s.cupom?.trim() ? ` · Cupom: ${esc(s.cupom.trim())}` : ''}</td><td>${celulaDaDose(s.dose)}</td><td>${esc(s.horario) || '—'}</td><td>${esc(s.observacao) || '—'}</td></tr>`)
          .join('')}</tbody></table></div>`
      : '',
    ERGOGENICOS: ergogenicos.length
      ? `<div class="bloco">${sec('Medicação e ergogênicos')}<table class="dark"><thead><tr><th>Item</th><th>Dose</th><th>Horário</th><th>Obs</th>${comPrescricao ? '<th>Prescrição</th>' : ''}</tr></thead><tbody>${ergogenicos
          .map(
            (e) =>
              `<tr><td>${esc(e.nome) || '—'}${e.principioAtivo ? `<br><span class="suave">${esc(e.principioAtivo)}</span>` : ''}</td><td>${celulaDaDose(e.dose)}</td><td>${esc(e.horario) || '—'}</td><td>${esc(e.observacao) || '—'}</td>${comPrescricao ? `<td>${esc(e.prescricao) || '—'}</td>` : ''}</tr>`,
          )
          .join('')}</tbody></table></div>`
      : '',
    PESO: d.pesos.length
      ? `<div class="bloco">${sec('Acompanhamento de peso')}<table class="dark"><thead><tr><th>Atualização</th><th>Data</th><th>Peso</th><th>Variação</th></tr></thead><tbody>${d.pesos
          .map(
            (p, n) =>
              `<tr><td>Atualização ${n + 1}</td><td>${esc(dataParaTela(p.data))}</td><td>${esc(numeroParaTela(p.pesoKg))} kg</td>${celulaDaVariacao(p)}</tr>`,
          )
          .join('')}</tbody></table></div>`
      : '',
    LISTA: d.lista ? secaoDaLista(d.lista, d.versao, corTexto, comVariacoes) : '',
  }).filter((s) => s.html);
  const partes = [
    cabecalhoDoPdf({
      marca: d.marca,
      logoDataUri: d.logoDataUri,
      documento: 'Sugestão de plano alimentar',
      titulo,
      versao: d.versao,
      aluno: d.aluno,
      emitidoEm: d.emitidoEm,
    }),
    // A barra da marca separa uma seção da anterior; a lista de compras (com o título e a página dela) sai sem.
    ...secoes.map((s, i) => (i > 0 && s.id !== 'LISTA' ? `${barra}\n${s.html}` : s.html)),
    `<div class="fim">${d.rodapePdf?.trim() ? `<div class="rodape">${esc(d.rodapePdf)}</div>` : ''}${rodapeDaConsultoria(valores, d.emitidoEm, d.contato)}<div class="pequeno centro" style="margin-top:14pt">${esc(d.marca.nome)}</div></div>`,
  ];
  return { titulo: `Dieta - ${d.aluno} - ${titulo}`, css: cssBase(d.marca.corPrimaria, d.marca.temaPdf, d.marca.opcoesPdf) + CSS_DIETA + cssDoTemaDeDieta(valores.cabecalho.estilo, cor) + ajustesDoGerador('DIETA', valores) + cssDasSecoes('dieta', valores), corpo: partes.join('\n') };
}
