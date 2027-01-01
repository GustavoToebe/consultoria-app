import type { Configuracao, ConteudoTreino, ExercicioPlano, Marca, PerfilPrescrito, Serie, Sessao } from '../api/tipos';
import { agrupar, descreverGrupo } from '../dominio/agrupamento';
import type { UnidadeDeCarga } from '../dominio/unidadeDeCarga';
import { estruturaDaSerie, linhasDasEtapas, ROTULO_DA_OBSERVACAO_DA_SERIE } from '../dominio/resumoDaSerie';
import { explicacaoDoCatalogo } from '../dominio/catalogoMetodologia';
import { gruposDaSessao } from '../dominio/combinacoes';
import { rotuloDescanso } from '../dominio/descanso';
import { DIAS_SEMANA } from '../dominio/editorTreino';
import { textoExecucao } from '../dominio/execucaoDoExercicio';
import { textoDoPerfil } from '../dominio/perfilDeResistencia';
import { dataParaTela } from '../dominio/formatos';
import {
  explicacaoDaCombinacao,
  explicacaoDaTecnica,
  explicacaoDoTipo,
  nomeDaCombinacao,
  nomeDaTecnica,
  nomeDoTipo,
  tiposETecnicasUsados,
} from '../dominio/metodologia';
import { CONFIGURACAO_PADRAO } from '../dominio/metodologiaPadrao';
import type { ValoresPdf } from '../dominio/configuracaoPdf';
import { rotuloDoDia, rotuloDoTipo, sessoesDaSemana } from '../dominio/semana';
import { daSemana, quantasSemanas, rotuloDaSemana, todasAsSessoes } from '../dominio/semanasDoTreino';
import { tituloDoPlano } from '../dominio/tituloDoPlano';
import { descansoSoDoGrupo, detalheDoBloco } from '../dominio/textoDoGrupo';
import { ajustesDoGerador } from './cssDosAjustes';
import { cabecalhoDoPdf, cssBase, esc, escLinhas, link, valoresDoPdf, type Documento } from './html';
import { cssDasSecoes, rodapeDaConsultoria, secoesMontadas, type ContatoDoPdf } from './secoes';

export interface DadosPdfTreino {
  marca: Marca;
  logoDataUri: string | null;
  aluno: string;
  titulo: string;
  inicio: string | null;
  fim: string | null;
  /** Número da versão publicada; `null` = rascunho (sai marcado). */
  versao: number | null;
  conteudo: ConteudoTreino;
  instrucoesTreino: string | null;
  rodapePdf: string | null;
  emitidoEm: Date;
  /** WhatsApp e redes da consultoria para o rodapé (`pdf/secoes`); só saem se ela ligou. */
  contato?: ContatoDoPdf;
  /** Unidade de quem baixa o PDF (padrão kg): cada um na dele, o aluno ou o treinador. */
  unidade?: UnidadeDeCarga;
}

/** Descanso das séries do grupo: "1 min" ou "1 min a 1 min 30 s"; vazio quando nenhuma tem. */
function textoDoDescansoDasSeries(series: readonly Serie[]): string {
  const valores = series.map((s) => s.descansoSegundos ?? 0).filter((d) => d > 0);
  if (!valores.length) return '';
  const menor = Math.min(...valores);
  const maior = Math.max(...valores);
  return menor === maior ? rotuloDescanso(menor) : `${rotuloDescanso(menor)} a ${rotuloDescanso(maior)}`;
}

export interface SerieDoPdf {
  /** Linha do grupo, na língua da planilha: "3x3 - FS 50/70/85 a 90% da WS", "1x16 - WS com Cluster · 1 RIR". */
  linha: string;
  /** Embaixo dela: as etapas (blocos e pausa, ou etapa inicial e retomadas) e o descanso depois da série. */
  detalhes: string[];
  /** "Observação desta série: …": do treinador, então sai no recado (nunca cinza nem menor). */
  observacao?: string;
}

/**
 * Coluna "Séries": um bloco por grupo de séries iguais. A linha tem o nome do tipo da metodologia (nunca o código), as
 * repetições ("AMRAP" quando pedido), a carga em faixa de percentual, o esforço (RIR/RPE, "até a falha" para RIR 0), a
 * técnica e a prescrição de cardio. Cluster e Rest-pause levam as etapas numa linha própria, e o descanso
 * depois da série fica separado da pausa entre etapas. A observação da série (`alvoExtra`) vai numa linha própria,
 * "Observação desta série: …", com o mesmo nome do editor e da prévia (reunião de 30/10). `comDescanso` falso nos membros de grupo cujo descanso é o do grupo
 * (a linha do grupo o diz).
 */
export function seriesDoPdf(e: Pick<ExercicioPlano, 'series'>, config: Configuracao, comDescanso = true, unidade: UnidadeDeCarga = 'kg'): SerieDoPdf[] {
  return agrupar(e.series).map((g) => {
    const primeira = g.series[0];
    const detalhes: string[] = [];
    if (!primeira.cardio && (primeira.tecnica?.tipo === 'CLUSTER' || primeira.tecnica?.tipo === 'REST_PAUSE')) {
      detalhes.push(estruturaDaSerie(primeira, config), ...linhasDasEtapas(primeira, config));
    }
    const descanso = comDescanso ? textoDoDescansoDasSeries(g.series) : '';
    if (descanso) detalhes.push(`Descanso depois da série: ${descanso}`);
    const observacao = primeira.alvoExtra?.trim();
    detalhes.push(...linhasDoPerfil(primeira.perfilDeResistencia, 'Perfil desta série'));
    return {
      linha: descreverGrupo(g, config, { etapasAParte: true, semObservacao: true, unidade }), detalhes,
      ...(observacao ? { observacao: `${ROTULO_DA_OBSERVACAO_DA_SERIE}: ${observacao}` } : null),
    };
  });
}

/** O pedido do treinador e o recado; nada preenchido, nada sai. */
function linhasDoPerfil(perfil: PerfilPrescrito | null | undefined, rotulo: string): string[] {
  const texto = textoDoPerfil(perfil);
  const recado = perfil?.recado?.trim();
  return [texto && `${rotulo}: ${texto}`, recado && `Recado: ${recado}`].filter((x): x is string => !!x);
}

/** Coluna "Obs": a observação do exercício e o perfil de resistência dele (a técnica fica nas séries e no glossário, sem repetir). */
export function obsDoExercicio(e: ExercicioPlano): string[] {
  // Se toda série tem o próprio, o do exercício não vale para nenhuma.
  const doExercicio = !e.series?.length || e.series.some((s) => !s.perfilDeResistencia) ? linhasDoPerfil(e.perfilDeResistencia, 'Perfil de resistência') : [];
  return [e.observacao, e.progressao ? null : 'Foco em controle, não em carga', ...doExercicio].filter((x): x is string => !!x);
}

const TEXTO_RIR =
  'Repetições na reserva: quantas repetições você ainda conseguiria fazer ao terminar a série. 2 RIR = parar com 2 repetições sobrando.\nRIR 0 = até a falha: faça até não conseguir mais repetir com boa técnica.';
const TEXTO_RPE = 'Percepção de esforço, de 1 a 10 (de meio em meio ponto). 10 é o esforço máximo, sem nenhuma repetição sobrando.';

/** O treino usa RIR e/ou RPE em alguma série? Só então o glossário os explica. */
function esforcosUsados(conteudo: Pick<ConteudoTreino, 'sessoes' | 'semanas'>): { rir: boolean; rpe: boolean } {
  let rir = false;
  let rpe = false;
  for (const s of todasAsSessoes(conteudo)) {
    for (const e of s.exercicios ?? []) {
      for (const x of e.series ?? []) {
        if (x.esforco?.rir != null) rir = true;
        if (x.esforco?.rpe != null) rpe = true;
      }
    }
  }
  return { rir, rpe };
}

/**
 * "Como ler este treino": só o que o treino usa, na ordem tipos, técnicas, combinações de exercícios e, quando aparecem,
 * RIR (com "RIR 0 = até a falha") e RPE. Nome e explicação vêm da metodologia da versão; sem explicação, o item
 * não entra.
 */
export function blocoGlossario(conteudo: ConteudoTreino, config: Configuracao): string {
  const usados = tiposETecnicasUsados(conteudo);
  const esforcos = esforcosUsados(conteudo);
  const itens: { nome: string; texto: string | null }[] = [
    ...usados.tipos.map((codigo) => ({ nome: nomeDoTipo(config, codigo), texto: explicacaoDoTipo(config, codigo) })),
    ...usados.tecnicas.map((t) => ({ nome: nomeDaTecnica(config, t), texto: explicacaoDaTecnica(config, t) || explicacaoDoCatalogo(t) })),
    ...usados.combinacoes.map((c) => ({ nome: nomeDaCombinacao(config, c), texto: explicacaoDaCombinacao(config, c) })),
    ...(esforcos.rir ? [{ nome: 'RIR', texto: TEXTO_RIR }] : []),
    ...(esforcos.rpe ? [{ nome: 'RPE', texto: TEXTO_RPE }] : []),
  ].filter((x) => x.texto);
  if (!itens.length) return '';
  const linhas = itens.map((x) => `<tr><td class="termo">${esc(x.nome)}</td><td>${escLinhas(x.texto!)}</td></tr>`).join('');
  return `<section><h2>Como ler este treino</h2><table class="instrucoes"><tbody>${linhas}</tbody></table></section>`;
}

function celulaDeSeries(e: ExercicioPlano, config: Configuracao, comDescanso: boolean, unidade: UnidadeDeCarga): string {
  const grupos = seriesDoPdf(e, config, comDescanso, unidade);
  if (!grupos.length) return '—';
  return grupos.map((g) => `<div class="serie">${esc(g.linha)}${g.detalhes.map((d) => `<div class="etapas">${esc(d)}</div>`).join('')}${g.observacao ? `<div class="recado">${escLinhas(g.observacao)}</div>` : ''}</div>`).join('');
}

function linhaExercicio(e: ExercicioPlano, config: Configuracao, comDescanso: boolean, unidade: UnidadeDeCarga): string {
  const obs = obsDoExercicio(e);
  const execucao = textoExecucao(e);
  return `<tr>
<td><strong>${esc(e.nome)}</strong>${execucao ? `<div>${esc(execucao)}</div>` : ''}</td>
<td>${celulaDeSeries(e, config, comDescanso, unidade)}</td>
<td>${obs.map(esc).join('<br>') || '—'}</td>
<td>${link(e.videoUrl, 'Vídeo')}</td>
</tr>`;
}

/**
 * Exercícios da sessão. Os feitos juntos (superset, circuito, pré e pós-exaustão...) ganham uma linha com o nome da
 * combinação, a ordem, as voltas e o descanso depois do grupo; nos grupos com descanso depois da volta, a coluna das séries
 * não repete o descanso por série.
 */
function linhasDosExercicios(s: Sessao, config: Configuracao, unidade: UnidadeDeCarga): string {
  return gruposDaSessao(s, config)
    .map((g) => {
      const comDescanso = !(g.nome && g.grupo && descansoSoDoGrupo(g.grupo));
      const linhas = g.exercicios.map((e) => linhaExercicio(e, config, comDescanso, unidade)).join('');
      if (!g.nome) return linhas;
      return `<tr><td colspan="4"><strong>${esc(g.nome)}</strong> · ${esc(detalheDoBloco(g))}</td></tr>${linhas}`;
    })
    .join('');
}

const NOVA_PAGINA = 'nova-pagina';
const classes = (...nomes: (string | false)[]) => nomes.filter(Boolean).join(' ');

function blocoSessao(s: Sessao, config: Configuracao, unidade: UnidadeDeCarga, novaPagina: boolean): string {
  // Sem dia fixo: acrescenta "2x na semana" só se o nome ainda não diz.
  const dia = rotuloDoDia(s);
  const titulo = s.diaSemana || s.nome.toLowerCase().includes(dia.toLowerCase()) ? s.nome : `${s.nome} (${dia})`;
  const extras = [s.cardio ? `<div><strong>Cardio:</strong> ${esc(s.cardio)}</div>` : '', s.observacao ? `<div class="recado">${escLinhas(s.observacao)}</div>` : ''].join('');
  if (!s.exercicios.length) {
    return `<div class="${classes('bloco', novaPagina && NOVA_PAGINA)}"><h2>${esc(titulo)}</h2><div class="suave">${esc(rotuloDoTipo(s))}</div>${extras}</div>`;
  }
  // Título preso à tabela: sessão curta vai inteira para a página seguinte em vez de deixar o título sozinho.
  return `<section class="${classes(s.exercicios.length <= 8 && 'bloco', novaPagina && NOVA_PAGINA)}">
<h2>${esc(titulo)}</h2>${extras}
<table><thead><tr><th style="width:34%">Exercício</th><th style="width:26%">Séries</th><th>Obs</th><th style="width:9%">Vídeo</th></tr></thead>
<tbody>${linhasDosExercicios(s, config, unidade)}</tbody></table>
</section>`;
}

const CSS_INSTRUCOES = `
.doc .serie { border-left: 2pt solid #c8c8c8; padding: 1pt 0 1pt 5pt; margin: 0 0 4pt; break-inside: avoid; }
.doc .serie:last-child { margin-bottom: 0; }
.doc table.instrucoes td { border-bottom: 1px solid #e3e3e3; padding: 5pt 6pt; }
.doc table.instrucoes td.termo { width: 26%; font-weight: 700; white-space: nowrap; }
.doc table.instrucoes .sub { color: #333; padding-left: 8pt; }
`;

/**
 * Instruções do treinador em bloco organizado: cada linha "Termo: explicação" vira uma linha de tabela (termo à
 * esquerda, texto à direita); linhas seguintes sem "Termo:" (cálculo de FS, exemplos) ficam sob o termo anterior;
 * linha solta sem termo vira nota de largura inteira. Tudo passa por `esc()`.
 */
export function blocoInstrucoes(texto: string): string {
  const itens: { termo: string | null; linhas: string[] }[] = [];
  for (const bruta of texto.split(/\r?\n/)) {
    const linha = bruta.trim();
    if (!linha) continue;
    const m = /^([^:]{2,60}):\s*(.*)$/.exec(linha);
    if (m) itens.push({ termo: m[1], linhas: m[2] ? [m[2]] : [] });
    else if (itens.length && itens[itens.length - 1].termo) itens[itens.length - 1].linhas.push(linha);
    else itens.push({ termo: null, linhas: [linha] });
  }
  if (!itens.length) return '';
  const linhas = itens
    .map((i) =>
      i.termo
        ? `<tr><td class="termo">${esc(i.termo)}</td><td>${i.linhas.map((l, n) => (n === 0 ? esc(l) : `<div class="sub">${esc(l)}</div>`)).join('')}</td></tr>`
        : `<tr><td colspan="2">${esc(i.linhas.join(' '))}</td></tr>`,
    )
    .join('');
  return `<section><h2>Instruções</h2><table class="instrucoes"><tbody>${linhas}</tbody></table></section>`;
}

/**
 * A tabela dos dias da semana e, depois, as sessões dela na ordem da semana. Sem a tabela (opção da consultoria), o treino por
 * semanas ainda diz qual é cada uma. Com "nova página por sessão", a primeira sessão fica com o começo da semana dela.
 */
function blocoDaSemana(c: ConteudoTreino, semana: number | null, config: Configuracao, unidade: UnidadeDeCarga, { tabelaDaSemana, paginaPorSessao }: ValoresPdf['treino']): string {
  const quebraAntes = paginaPorSessao && !!semana;
  const titulo = semana === null ? 'Semana' : rotuloDaSemana(semana);
  const dias = DIAS_SEMANA.map((dia, i) => {
    const nomes = c.sessoes.filter((s) => s.diaSemana === i + 1).map((s) => esc(s.nome));
    return `<tr><td><strong>${dia}</strong></td><td>${nomes.join('<br>') || '—'}</td></tr>`;
  }).join('');
  const semDia = c.sessoes.filter((s) => !s.diaSemana)
    .map((s) => `<tr><td><strong>${esc(rotuloDoDia(s))}</strong></td><td>${esc(s.nome)}</td></tr>`).join('');
  const comeco = tabelaDaSemana
    ? [`<div class="${classes('bloco', quebraAntes && NOVA_PAGINA)}"><h2>${esc(titulo)}</h2><table><thead><tr><th style="width:25%">Dia</th><th>Treino</th></tr></thead><tbody>${dias}${semDia}</tbody></table></div>`]
    : semana === null ? [] : [`<h2${quebraAntes ? ` class="${NOVA_PAGINA}"` : ''}>${esc(titulo)}</h2>`];
  return [...comeco, ...sessoesDaSemana(c).map((s, i) => blocoSessao(s, config, unidade, paginaPorSessao && i > 0))].join('\n');
}

/** PDF do treino no formato do Saraiva: semana, sessões com tabela e, no fim, o glossário e as instruções. */
export function documentoTreino(d: DadosPdfTreino): Documento {
  const metodologia = d.conteudo.metodologia?.configuracao;
  if (metodologia) d = { ...d, instrucoesTreino: metodologia.instrucoesTreino, rodapePdf: metodologia.rodapePdf };
  const c = d.conteudo;
  const titulo = tituloDoPlano(d.titulo, 'treino', d.aluno);
  const periodo = d.inicio || d.fim ? `${dataParaTela(d.inicio) || '—'} a ${dataParaTela(d.fim) || '—'}` : null;
  // Treino por semanas (14/12): um bloco por semana ("Semana N", a tabela dos dias e as sessões dela); sem separação, "Semana".
  const quantas = quantasSemanas(c);
  const valores = valoresDoPdf(d.marca);
  const semanas = Array.from({ length: quantas }, (_, w) => blocoDaSemana(daSemana(c, w), quantas > 1 ? w : null, metodologia ?? CONFIGURACAO_PADRAO, d.unidade ?? 'kg', valores.treino));
  const corpo = [
    cabecalhoDoPdf({
      marca: d.marca,
      logoDataUri: d.logoDataUri,
      documento: 'Treino',
      titulo,
      versao: d.versao,
      aluno: d.aluno,
      periodo,
      emitidoEm: d.emitidoEm,
    }),
    ...secoesMontadas('treino', valores, {
      APRESENTACAO: [c.objetivo ? `<div><strong>Objetivo:</strong> ${esc(c.objetivo)}</div>` : '', c.orientacoes ? `<div>${escLinhas(c.orientacoes)}</div>` : ''].join('\n'),
      SESSOES: semanas.join('\n'),
      GLOSSARIO: blocoGlossario(c, metodologia ?? CONFIGURACAO_PADRAO),
      INSTRUCOES: d.instrucoesTreino?.trim() ? blocoInstrucoes(d.instrucoesTreino) : '',
    }).map((s) => s.html),
    (d.rodapePdf?.trim() ? `<div class="rodape">${esc(d.rodapePdf)}</div>` : '') + rodapeDaConsultoria(valores, d.emitidoEm, d.contato),
  ].join('\n');
  return { titulo: `Treino - ${d.aluno} - ${titulo}`, css: cssBase(d.marca.corPrimaria, d.marca.temaPdf, d.marca.opcoesPdf) + CSS_INSTRUCOES + ajustesDoGerador('TREINO', valores) + cssDasSecoes('treino', valores), corpo };
}
