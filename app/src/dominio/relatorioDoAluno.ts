import type { RecordeDoRelatorio, RelatorioDoAluno } from '../api/relatorioTipos';
import type { DiaDeTreino, SerieFeita } from '../api/tipos';
import { adesaoDoAluno, type AdesaoDoAluno, type FaixaDeDias, type MotivoSemConta } from './adesaoDoAluno';
import { lerMontagem, temAnilhas, totalDaMontagem } from './aparelho';
import { chaveDaSerie, cmParaTela, diferenca, diferencaParaTela, MEDIDAS, origemDa, pesoParaTela, rotuloDaUnidade, type RotuloDaUnidade } from './avaliacaoFisica';
import { dataParaTela, inteiroComMilhar, numeroParaTela, plural, SEM_DADO, somarDias } from './formatos';
import { dataNaTabela, type Periodo } from './periodoDaEvolucao';
import { textoDoRecorde } from './recordesPessoais';
import { volumeDoExercicio } from './relatorio';
import { exerciciosDaEvolucao, forcaDaMarca, textoDaMarca, type ExercicioNaEvolucao, type MarcaDoDia, type RegistroDoDia, type Tendencia } from './tendenciaDoExercicio';
import { serieMarcada } from './totaisDoTreino';
import { kgParaTela, type UnidadeDeCarga } from './unidadeDeCarga';

/**
 * O relatório da ficha como documento neutro (23/12): seções com blocos de texto, lista, tabela e imagem. A tela
 * (`treinador/relatorio/LeituraDoRelatorio`) e o PDF (`pdf/pdfRelatorioDoAluno`) só desenham este documento, então os dois
 * dizem sempre o mesmo. Seção nova = um id em `BLOCOS_DO_RELATORIO` e um montador em `MONTADORES`, sem mexer em quem desenha.
 * Ausência é "—" com a explicação; nada é estimado.
 */

export type BlocoDoRelatorio = 'ADESAO' | 'FREQUENCIA' | 'EXERCICIOS' | 'MESES' | 'RECORDES' | 'MEDIDAS' | 'FOTOS' | 'AUSENCIAS';

export const BLOCOS_DO_RELATORIO: readonly { id: BlocoDoRelatorio; rotulo: string; padrao: boolean }[] = [
  { id: 'ADESAO', rotulo: 'Adesão', padrao: true },
  { id: 'FREQUENCIA', rotulo: 'Frequência semanal', padrao: true },
  { id: 'EXERCICIOS', rotulo: 'Evolução por exercício', padrao: true },
  { id: 'MESES', rotulo: 'Resumo por mês', padrao: true },
  { id: 'RECORDES', rotulo: 'Recordes', padrao: true },
  { id: 'MEDIDAS', rotulo: 'Peso e medidas', padrao: false },
  { id: 'FOTOS', rotulo: 'Fotos', padrao: false },
  { id: 'AUSENCIAS', rotulo: 'O que não foi registrado', padrao: true },
];

/** Barra de "feito" sobre "previsto" de uma linha; `null` = sem base para a conta. */
export interface CelulaDeBarra {
  fracao: number | null;
}
export type Celula = string | CelulaDeBarra;
export interface Coluna {
  titulo: string;
  /** Número: alinhado à direita, com dígitos de largura igual. */
  numero?: boolean;
  /** Largura no PDF e na tela larga, em partes. */
  peso?: number;
}
export type Linha = { celulas: Celula[] } | { grupo: string; detalhe: string | null };

export interface FotoDoRelatorio {
  posicao: string;
  data: string;
  /** Data URI da imagem já reduzida; `null` = não foi possível carregar. */
  uri: string | null;
}

export type Parte =
  | { tipo: 'indicadores'; itens: { rotulo: string; valor: string; detalhe: string | null }[] }
  | { tipo: 'texto'; texto: string }
  | { tipo: 'lista'; titulo: string | null; itens: string[] }
  | { tipo: 'tabela'; rotulo: string; colunas: Coluna[]; linhas: Linha[] }
  | { tipo: 'fotos'; pares: { posicao: string; fotos: FotoDoRelatorio[] }[] };

export interface SecaoDoRelatorio {
  id: BlocoDoRelatorio;
  titulo: string;
  /** Sem dado no período: a frase que ocupa o lugar do conteúdo. */
  vazia: string | null;
  partes: Parte[];
}

export interface OpcoesDoRelatorio {
  blocos: ReadonlySet<BlocoDoRelatorio>;
  omitirVazias: boolean;
  unidade: UnidadeDeCarga;
  hoje: string;
  /** Já baixadas por quem monta a tela (só com a seção escolhida e a permissão). */
  fotos: readonly FotoDoRelatorio[];
}

// ---------- Período ----------

export type PeriodoDoRelatorio = 'INICIO' | '30' | '3M' | '6M' | 'ESCOLHER';

export const PERIODOS_DO_RELATORIO: { valor: PeriodoDoRelatorio; rotulo: string }[] = [
  { valor: '30', rotulo: '30 dias' },
  { valor: '3M', rotulo: '3 meses' },
  { valor: '6M', rotulo: '6 meses' },
  { valor: 'INICIO', rotulo: 'Desde o início' },
  { valor: 'ESCOLHER', rotulo: 'Escolher' },
];

/** `n` meses antes, no mesmo dia do mês (ou no último dia, se o mês é mais curto), mais um dia: 23/09 a 22/12 são 3 meses. */
function mesesAntes(iso: string, n: number): string {
  const [a, m, d] = iso.split('-').map(Number);
  const ultimoDia = new Date(Date.UTC(a, m - n, 0)).getUTCDate();
  return somarDias(new Date(Date.UTC(a, m - 1 - n, Math.min(d, ultimoDia))).toISOString().slice(0, 10), 1);
}

export function periodoDoRelatorio(escolha: Exclude<PeriodoDoRelatorio, 'ESCOLHER'>, hoje: string): Periodo {
  if (escolha === 'INICIO') return { de: null, ate: hoje };
  return { de: escolha === '30' ? somarDias(hoje, -29) : mesesAntes(hoje, escolha === '3M' ? 3 : 6), ate: hoje };
}

// ---------- Textos ----------

const MOTIVO: Record<MotivoSemConta, string> = {
  SEM_PERMISSAO: 'Seu perfil não vê os planos de treino, então não há previsto.',
  SEM_PLANO: 'Nenhum plano publicado valia nestes dias.',
  PAUSADO: 'O acesso do aluno ficou pausado.',
  SEM_DIA_NEM_VEZES: 'O plano não diz o dia nem quantas vezes por semana de cada treino.',
  SEM_INICIO: 'O plano tem mais de uma semana e não tem data de início: não dá para saber qual semana valia.',
  SEMANA_INCOMPLETA: 'Treino por vezes na semana só entra na conta em semana inteira, de segunda a domingo.',
  NADA_PREVISTO: 'Nenhum treino estava previsto até ontem.',
};
const MOTIVO_CURTO: Record<MotivoSemConta, string> = {
  SEM_PERMISSAO: 'sem acesso ao plano', SEM_PLANO: 'sem plano', PAUSADO: 'acesso pausado',
  SEM_DIA_NEM_VEZES: 'plano sem dia nem vezes', SEM_INICIO: 'plano sem início', SEMANA_INCOMPLETA: 'semana incompleta', NADA_PREVISTO: 'nada previsto até ontem',
};

export const textoDaTaxa = (taxa: number | null): string => (taxa === null ? SEM_DADO : `${(taxa * 100).toFixed(1).replace('.', ',')}%`);

/** "02/11 a 08/11", com o ano só quando não é o de `hoje`. */
const intervalo = (f: FaixaDeDias, hoje: string) => (f.de === f.ate ? dataNaTabela(f.de, hoje) : `${dataNaTabela(f.de, hoje)} a ${dataNaTabela(f.ate, hoje)}`);
const treinos = (n: number) => plural(n, 'treino', 'treinos');
const series = (n: number) => plural(n, 'série', 'séries');

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** "nov/2026". */
export const textoDoMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]}/${mes.slice(0, 4)}`;
const mesDe = (data: string) => data.slice(0, 7);

// ---------- Séries válidas ----------

/** Montagem com anilhas de um lado só: a carga total não é conhecida (na série com etapas, a carga é a de cada uma). */
const montagemIncompleta = (s: SerieFeita) => {
  const m = s.etapas ? null : lerMontagem(s.montagem);
  return !!m && temAnilhas(m) && totalDaMontagem(m) === null;
};

export interface SeriesForaDaEvolucao {
  montagemIncompleta: number;
  semCarga: number;
  semRepeticoes: number;
  /** Aquecimento e preparação: não são de trabalho. */
  deApoio: number;
}

/**
 * Separa as séries que dá para comparar das que ficam de fora, com o motivo. Válida = série de trabalho feita, com carga (ou com
 * repetições, no exercício sem carga). Montagem com um lado só fica fora mesmo com um número digitado: o total não é conhecido.
 */
export function separarSeries(dias: readonly DiaDeTreino[]): { validos: DiaDeTreino[]; fora: SeriesForaDaEvolucao } {
  const fora: SeriesForaDaEvolucao = { montagemIncompleta: 0, semCarga: 0, semRepeticoes: 0, deApoio: 0 };
  const valida = (s: SerieFeita) => {
    if (!serieMarcada(s)) return false;
    if (!s.trabalho) { fora.deApoio += 1; return false; }
    if (montagemIncompleta(s)) { fora.montagemIncompleta += 1; return false; }
    const feitas = s.etapas?.filter((e) => e.situacao === 'FEITA');
    const temCarga = feitas ? feitas.some((e) => (e.carga ?? s.carga) !== null) : s.carga !== null;
    const temReps = feitas ? feitas.some((e) => e.repeticoes !== null) : s.repeticoes !== null;
    if (s.unidade === 'nenhuma') { if (!temReps) fora.semRepeticoes += 1; return temReps; }
    if (!temCarga) fora.semCarga += 1;
    return temCarga;
  };
  const validos = dias.map((d) => ({
    ...d, sessoes: d.sessoes.map((s) => ({ ...s, exercicios: s.exercicios.map((e) => ({ ...e, series: e.series.filter(valida) })) })),
  }));
  return { validos, fora };
}

interface VolumeSomado { valor: number; completo: boolean }

/** Volume conhecido de vários dias; `null` quando nenhum tem número. `completo: false` = faltou carga ou repetição em parte. */
function somarVolume(registros: readonly { series: SerieFeita[] }[]): VolumeSomado | null {
  const volumes = registros.map((r) => volumeDoExercicio(r.series));
  const conhecidos = volumes.filter((v) => v !== null);
  if (!conhecidos.length) return null;
  return { valor: conhecidos.reduce((n, v) => n + v.valor, 0), completo: conhecidos.length === volumes.length && conhecidos.every((v) => v.completo) };
}

const textoDoVolumeSomado = (v: VolumeSomado | null, unidade: UnidadeDeCarga) =>
  (v === null ? SEM_DADO : `${inteiroComMilhar(Math.round(kgParaTela(v.valor, unidade) ?? 0))} ${unidade}${v.completo ? '' : ' *'}`);
const NOTA_DO_SUBTOTAL = '* Subtotal: em parte das séries faltou a carga ou a repetição.';

const melhorDosRegistros = (registros: readonly RegistroDoDia[]): MarcaDoDia =>
  registros.map((r) => r.melhor).reduce((a, b) => {
    if ((a.carga === null) !== (b.carga === null)) return a.carga === null ? b : a;
    return forcaDaMarca(b) > forcaDaMarca(a) ? b : a;
  });

const DIRECAO = { SUBIU: 'Subiu', ESTAVEL: 'Estável', CAIU: 'Caiu' } as const;
function textoDaVariacao(t: Tendencia | null, dias: number, unidade: UnidadeDeCarga): string {
  if (t) return `${textoDaMarca(t.primeiro, unidade)} para ${textoDaMarca(t.ultimo, unidade)} · ${DIRECAO[t.direcao]}`;
  return dias === 1 ? 'Um dia só: sem comparação' : 'Sem comparação';
}

// ---------- Seções ----------

interface Base extends OpcoesDoRelatorio {
  r: RelatorioDoAluno;
  adesao: AdesaoDoAluno;
  validos: DiaDeTreino[];
  fora: SeriesForaDaEvolucao;
  exercicios: ExercicioNaEvolucao[];
}

type Montador = (b: Base) => Omit<SecaoDoRelatorio, 'id' | 'titulo'>;
const vazia = (texto: string, partes: Parte[] = []) => ({ vazia: texto, partes });

const adesao: Montador = ({ r, adesao: a, hoje }) => {
  const conta = a.taxa === null ? (MOTIVO[a.motivo ?? 'NADA_PREVISTO'])
    : `${a.cumpridas} de ${treinos(a.previstas)} ${a.previstas === 1 ? 'previsto' : 'previstos'}: ${a.cumpridas} ÷ ${a.previstas} = ${textoDaTaxa(a.taxa)}.`;
  const comoContou = [
    ...(a.porDia ? [`${treinos(a.porDia)} com dia definido no plano: um previsto em cada data. Feito em outro dia da mesma semana também vale.`] : []),
    ...(a.porVezes ? [`${treinos(a.porVezes)} por vezes na semana: contam só as semanas inteiras, de segunda a domingo.`] : []),
    ...(a.extras ? [`${treinos(a.extras)} além do previsto: ${a.extras === 1 ? 'aparece como extra e não aumenta' : 'aparecem como extras e não aumentam'} a adesão.`] : []),
    ...(a.foraDaConta ? [`${treinos(a.foraDaConta)} em dias sem previsto: fora da conta.`] : []),
  ];
  const planos = (r.programacao ?? []).filter((t) => t.planoVersaoId && t.de <= r.ate && t.ate >= r.de)
    .map((t) => `${t.titulo?.trim() || 'Plano sem nome'} (versão ${t.numero}): ${intervalo({ de: t.de < r.de ? r.de : t.de, ate: t.ate > r.ate ? r.ate : t.ate }, hoje)}`);
  return {
    vazia: a.previstas === 0 && a.realizadas === 0 ? `Sem treino previsto nem registrado no período. ${conta}` : null,
    partes: [
      {
        tipo: 'indicadores',
        itens: [
          { rotulo: 'Adesão', valor: textoDaTaxa(a.taxa), detalhe: a.taxa === null ? 'Sem previsto para comparar' : `${a.cumpridas} de ${a.previstas}` },
          { rotulo: 'Previstos', valor: a.previstas ? String(a.previstas) : SEM_DADO, detalhe: a.previstas ? null : 'Sem base para contar' },
          { rotulo: 'Feitos', valor: String(a.realizadas), detalhe: null },
          { rotulo: 'Extras', valor: a.previstas ? String(a.extras) : SEM_DADO, detalhe: a.previstas ? null : 'Sem previsto para comparar' },
        ],
      },
      { tipo: 'texto', texto: conta },
      ...(comoContou.length ? [{ tipo: 'lista' as const, titulo: 'Como contamos', itens: comoContou }] : []),
      ...(planos.length ? [{ tipo: 'lista' as const, titulo: planos.length === 1 ? 'Plano do período' : 'Planos do período', itens: planos }] : []),
    ],
  };
};

/** Acima disto a tabela da frequência agrupa por mês (6 meses são até 27 semanas). */
const SEMANAS_NA_TABELA = 27;

const frequencia: Montador = ({ adesao: a, hoje }) => {
  if (!a.realizadas && !a.previstas) return vazia('Nenhum treino previsto nem registrado no período.');
  const porMes = a.semanas.length > SEMANAS_NA_TABELA;
  const grupos = porMes
    ? [...new Set(a.semanas.map((s) => mesDe(s.de)))].map((mes) => ({ rotulo: textoDoMes(mes), semanas: a.semanas.filter((s) => mesDe(s.de) === mes) }))
    : a.semanas.map((s) => ({ rotulo: intervalo(s, hoje), semanas: [s] }));
  const linhas = grupos.map(({ rotulo, semanas }): Linha => {
    const comBase = semanas.filter((s) => s.previstas !== null);
    const previstas = comBase.length ? comBase.reduce((n, s) => n + (s.previstas ?? 0), 0) : null;
    const soma = (campo: 'cumpridas' | 'extras' | 'foraDaConta') => semanas.reduce((n, s) => n + s[campo], 0);
    const [cumpridas, extras, fora] = [soma('cumpridas'), soma('extras'), soma('foraDaConta')];
    const notas = [
      ...(extras ? [plural(extras, 'extra', 'extras')] : []),
      ...(fora ? [`${fora} fora da conta`] : []),
      ...(previstas === null && semanas[0].motivo ? [MOTIVO_CURTO[semanas[0].motivo]] : []),
    ];
    return { celulas: [rotulo, previstas === null ? SEM_DADO : String(previstas), String(cumpridas + extras + fora),
      { fracao: previstas === null ? null : cumpridas / previstas }, notas.join(', ') || (previstas !== null && cumpridas === previstas ? 'Completa' : '')] };
  });
  const media = a.realizadas / a.semanas.length;
  return {
    vazia: null,
    partes: [
      { tipo: 'texto', texto: `Média de ${numeroParaTela(media, 1)} ${media === 1 ? 'treino' : 'treinos'} por semana (${a.realizadas} em ${plural(a.semanas.length, 'semana', 'semanas')}, contando as cortadas pelo período).` },
      {
        tipo: 'tabela', rotulo: 'Frequência semanal',
        colunas: [{ titulo: porMes ? 'Mês' : 'Semana', peso: 4 }, { titulo: 'Previstos', numero: true, peso: 2 }, { titulo: 'Feitos', numero: true, peso: 2 }, { titulo: 'Previsto cumprido', peso: 4 }, { titulo: 'Observação', peso: 3 }],
        linhas,
      },
      ...(porMes ? [{ tipo: 'texto' as const, texto: 'Cada semana entra no mês em que começa.' }] : []),
    ],
  };
};

const exercicios: Montador = ({ exercicios: lista, unidade }) => {
  if (!lista.length) return vazia('Nenhuma série de trabalho com carga ou repetições no período.');
  let subtotal = false;
  const linhas = lista.flatMap((e) => e.posicoes.flatMap((p): Linha[] => [
    { grupo: e.posicoes.length > 1 ? `${e.nome} (${p.rotulo})` : e.nome, detalhe: textoDaVariacao(p.tendencia, p.registros.length, unidade) },
    ...[...new Set(p.registros.map((x) => mesDe(x.data)))].map((mes): Linha => {
      const doMes = p.registros.filter((x) => mesDe(x.data) === mes);
      const volume = somarVolume(doMes);
      subtotal = subtotal || volume?.completo === false;
      return { celulas: [textoDoMes(mes), String(doMes.length), String(doMes.reduce((n, x) => n + x.series.length, 0)), textoDaMarca(melhorDosRegistros(doMes), unidade), textoDoVolumeSomado(volume, unidade)] };
    }),
  ]));
  return {
    vazia: null,
    partes: [
      { tipo: 'texto', texto: `Cargas em ${unidade}. A melhor série é a que mais rende somando carga e repetições; a comparação é entre o primeiro e o último dia do período.` },
      {
        tipo: 'tabela', rotulo: 'Evolução por exercício e por mês',
        colunas: [{ titulo: 'Mês', peso: 3 }, { titulo: 'Dias', numero: true, peso: 2 }, { titulo: 'Séries', numero: true, peso: 2 }, { titulo: 'Melhor série', numero: true, peso: 4 }, { titulo: 'Volume', numero: true, peso: 4 }],
        linhas,
      },
      ...(subtotal ? [{ tipo: 'texto' as const, texto: NOTA_DO_SUBTOTAL }] : []),
    ],
  };
};

const contarRecordes = (lista: readonly RecordeDoRelatorio[]) => lista.reduce((n, x) => n + x.recordes.length, 0);

const meses: Montador = ({ r, adesao: a, validos, unidade }) => {
  if (!a.realizadas) return vazia('Nenhum treino registrado no período.');
  let subtotal = false;
  const lista: string[] = [];
  for (let mes = mesDe(r.de); mes <= mesDe(r.ate); mes = mesDe(somarDias(`${mes}-28`, 7))) lista.push(mes);
  const linhas = lista.map((mes): Linha => {
    const dias = validos.filter((d) => mesDe(d.data) === mes);
    const doMes = dias.flatMap((d) => d.sessoes.flatMap((s) => s.exercicios)).filter((e) => e.series.length);
    const volume = somarVolume(doMes.filter((e) => e.series.some((s) => s.unidade !== 'nenhuma')));
    subtotal = subtotal || volume?.completo === false;
    return { celulas: [textoDoMes(mes), String(a.feitosPorMes[mes] ?? 0), String(doMes.reduce((n, e) => n + e.series.length, 0)),
      textoDoVolumeSomado(volume, unidade), String(contarRecordes(r.recordes.filter((x) => mesDe(x.data) === mes)))] };
  });
  return {
    vazia: null,
    partes: [
      {
        tipo: 'tabela', rotulo: 'Resumo por mês',
        colunas: [{ titulo: 'Mês', peso: 3 }, { titulo: 'Treinos', numero: true, peso: 2 }, { titulo: 'Séries', numero: true, peso: 2 }, { titulo: 'Volume', numero: true, peso: 4 }, { titulo: 'Recordes', numero: true, peso: 2 }],
        linhas,
      },
      ...(subtotal ? [{ tipo: 'texto' as const, texto: NOTA_DO_SUBTOTAL }] : []),
    ],
  };
};

const recordes: Montador = ({ r, unidade, hoje }) => {
  const total = contarRecordes(r.recordes);
  if (!total) return vazia('Nenhum recorde no período. O primeiro registro de um exercício não conta como recorde.');
  const porExercicio = new Map<string, RecordeDoRelatorio[]>();
  for (const x of [...r.recordes].sort((a, b) => a.data.localeCompare(b.data))) porExercicio.set(x.exercicioId, [...(porExercicio.get(x.exercicioId) ?? []), x]);
  const linhas = [...porExercicio.values()].map((lista) => ({ lista, ultimo: lista[lista.length - 1] }))
    .sort((a, b) => b.ultimo.data.localeCompare(a.ultimo.data) || a.ultimo.exercicio.localeCompare(b.ultimo.exercicio, 'pt-BR'))
    .map(({ lista, ultimo }): Linha => ({ celulas: [ultimo.exercicio, String(contarRecordes(lista)), textoDoRecorde(ultimo.recordes[0], unidade), dataNaTabela(ultimo.data, hoje)] }));
  return {
    vazia: null,
    partes: [
      { tipo: 'texto', texto: `${plural(total, 'recorde', 'recordes')} em ${plural(porExercicio.size, 'exercício', 'exercícios')}. Cada série é comparada com tudo o que veio antes no mesmo exercício, no mesmo aparelho e na mesma posição.` },
      { tipo: 'tabela', rotulo: 'Recordes por exercício', colunas: [{ titulo: 'Exercício', peso: 5 }, { titulo: 'Total', numero: true, peso: 2 }, { titulo: 'Mais recente', peso: 5 }, { titulo: 'Data', numero: true, peso: 2 }], linhas },
    ],
  };
};

const medidas: Montador = ({ r, hoje }) => {
  const pesos = [...(r.pesos ?? [])].sort((a, b) => a.data.localeCompare(b.data));
  const avaliacoes = [...(r.avaliacoes ?? [])].sort((a, b) => a.data.localeCompare(b.data));
  if (!pesos.length && !avaliacoes.length) return vazia('Nenhum peso nem medida registrada no período.');
  const linha = (rotulo: string, unidade: RotuloDaUnidade | 'kg', valores: { data: string; valor: number }[]): Linha[] => {
    if (!valores.length) return [];
    const [primeiro, ultimo] = [valores[0], valores[valores.length - 1]];
    const texto = (v: { data: string; valor: number }) => `${unidade === 'kg' ? pesoParaTela(v.valor) : `${cmParaTela(v.valor)} ${unidade}`} (${dataNaTabela(v.data, hoje)})`;
    const um = valores.length === 1;
    return [{ celulas: [rotulo, texto(primeiro), um ? SEM_DADO : texto(ultimo), um ? 'Uma medida só' : diferencaParaTela(diferenca(primeiro.valor, ultimo.valor), unidade)] }];
  };
  // Uma série por origem e unidade, sem converter nem misturar; a do profissional primeiro.
  const series = [...new Set(avaliacoes.map(chaveDaSerie))].sort().reverse().map((chave) => avaliacoes.filter((a) => chaveDaSerie(a) === chave));
  return {
    vazia: null,
    partes: [{
      tipo: 'tabela', rotulo: 'Peso e medidas do período',
      colunas: [{ titulo: 'Medida', peso: 4 }, { titulo: 'Primeira', numero: true, peso: 4 }, { titulo: 'Última', numero: true, peso: 4 }, { titulo: 'Diferença', numero: true, peso: 3 }],
      linhas: [
        ...linha('Peso', 'kg', pesos.map((p) => ({ data: p.data, valor: p.pesoKg }))),
        ...MEDIDAS.flatMap(({ campo, rotulo }) => series.flatMap((serie) => linha(origemDa(serie[0]) === 'ALUNO' ? `${rotulo} (informado pelo aluno)` : rotulo,
          rotuloDaUnidade(serie[0]), serie.flatMap((a) => (a.medidas[campo] == null ? [] : [{ data: a.data, valor: a.medidas[campo] as number }]))))),
      ],
    }],
  };
};

const fotos: Montador = ({ fotos: lista }) => {
  if (!lista.length) return vazia('Nenhuma foto no período.');
  const posicoes = [...new Set(lista.map((f) => f.posicao))];
  return { vazia: null, partes: [{ tipo: 'fotos', pares: posicoes.map((posicao) => ({ posicao, fotos: lista.filter((f) => f.posicao === posicao) })) }] };
};

/** Quantas faltas saem uma a uma; o resto vira contagem. */
const FALTAS_NA_LISTA = 12;

const ausencias: Montador = ({ r, adesao: a, fora, blocos, fotos: lista, hoje }) => {
  const faixas = (lista: readonly FaixaDeDias[]) => lista.map((f) => intervalo(f, hoje)).join('; ');
  const faltas = a.faltas.map((f) => (f.data
    ? `${dataNaTabela(f.data, hoje)}: ${f.nome}`
    : `Semana de ${dataNaTabela(f.semana, hoje)}: ${f.nome}, ${f.faltaram} de ${f.de}`));
  const semRegistro = [
    ...(faltas.length ? [{ tipo: 'lista' as const, titulo: `Previstos sem registro (${a.previstas - a.cumpridas})`,
      itens: [...faltas.slice(0, FALTAS_NA_LISTA), ...(faltas.length > FALTAS_NA_LISTA ? [`e mais ${faltas.length - FALTAS_NA_LISTA}`] : [])] }] : []),
  ];
  const dias = [
    ...(a.semPlano.length ? [`Sem plano publicado: ${faixas(a.semPlano)}.`] : []),
    ...(a.pausados.length ? [`Acesso pausado: ${faixas(a.pausados)}.`] : []),
    ...(a.semDiaNemVezes.length ? [`Plano sem o dia nem as vezes por semana de cada treino, ou plano excluído: ${faixas(a.semDiaNemVezes)}.`] : []),
    ...(a.semInicio.length ? [`Plano com mais de uma semana e sem data de início, sem como saber qual semana valia: ${faixas(a.semInicio)}.`] : []),
    ...(a.semanasIncompletas.length ? [`Semanas incompletas, fora da conta dos treinos por vezes na semana: ${faixas(a.semanasIncompletas)}.`] : []),
    ...(r.programacao === null ? [MOTIVO.SEM_PERMISSAO] : []),
    ...(r.programacao !== null && r.de < r.pausasConhecidasDesde ? [`Antes de ${dataParaTela(r.pausasConhecidasDesde)} o histórico de pausas, inativações e prazos de acesso pode estar incompleto: um período sem acesso pode aparecer como falta.`] : []),
  ];
  const incompletos = [
    ...(fora.montagemIncompleta ? [`${series(fora.montagemIncompleta)} com anilhas de um lado só: a carga total não é conhecida, e ${fora.montagemIncompleta === 1 ? 'ficou' : 'ficaram'} fora da comparação e do volume.`] : []),
    ...(fora.semCarga ? [`${series(fora.semCarga)} de trabalho sem a carga: ${fora.semCarga === 1 ? 'conta' : 'contam'} no treino feito, não na evolução.`] : []),
    ...(fora.semRepeticoes ? [`${series(fora.semRepeticoes)} de exercício sem carga e sem as repetições: fora da evolução.`] : []),
    ...(fora.deApoio ? [`${series(fora.deApoio)} de aquecimento ou preparação: não ${fora.deApoio === 1 ? 'entra' : 'entram'} na evolução.`] : []),
    ...(blocos.has('MEDIDAS') && r.pesos?.length === 0 ? ['Nenhum peso registrado no período.'] : []),
    ...(blocos.has('MEDIDAS') && r.avaliacoes?.length === 0 ? ['Nenhuma medida corporal registrada no período.'] : []),
    ...(blocos.has('FOTOS') && lista.length === 0 ? ['Nenhuma foto enviada no período.'] : []),
  ];
  const partes: Parte[] = [
    ...semRegistro,
    ...(dias.length ? [{ tipo: 'lista' as const, titulo: 'Dias fora da conta', itens: dias }] : []),
    ...(incompletos.length ? [{ tipo: 'lista' as const, titulo: 'Dados incompletos', itens: incompletos }] : []),
  ];
  return partes.length ? { vazia: null, partes: [{ tipo: 'texto', texto: 'O aluno pode ter treinado sem registrar no app.' }, ...partes] } : vazia('Nada ficou de fora no período.');
};

const MONTADORES: Record<BlocoDoRelatorio, Montador> = {
  ADESAO: adesao, FREQUENCIA: frequencia, EXERCICIOS: exercicios, MESES: meses, RECORDES: recordes, MEDIDAS: medidas, FOTOS: fotos, AUSENCIAS: ausencias,
};

/** As seções escolhidas, na ordem do relatório. Com `omitirVazias`, as sem dado saem e o resto não muda. */
export function montarRelatorio(r: RelatorioDoAluno, opcoes: OpcoesDoRelatorio): SecaoDoRelatorio[] {
  const { validos, fora } = separarSeries(r.dias);
  const lista = exerciciosDaEvolucao(validos).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const base: Base = { ...opcoes, r, adesao: adesaoDoAluno(r, opcoes.hoje), validos, fora, exercicios: lista };
  return BLOCOS_DO_RELATORIO.filter((b) => opcoes.blocos.has(b.id))
    .map((b) => ({ id: b.id, titulo: b.rotulo, ...MONTADORES[b.id](base) }))
    .filter((s) => !opcoes.omitirVazias || s.vazia === null);
}
