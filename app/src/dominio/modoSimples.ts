import type { Cardio, Carga, Configuracao, ConteudoTreino, ExercicioPlano, Serie, Sessao } from '../api/tipos';
import { DESCANSO_MAXIMO_SEGUNDOS, duplicarSerie, LIMITE_SERIES, novaSerie, sessaoComUidsNovos } from './editorTreino';
import { nomeDaTecnica, nomeDoTipo, tipoPorCodigo } from './metodologia';
import { mensagemDaCargaFixa, RIR_MAXIMO, VALOR_KG_MAXIMO } from './validacaoDeSerie';
import { todasAsSessoes } from './semanasDoTreino';

/**
 * Modo simples do editor de treino (`docs/planos/modo-simples-do-editor.md`): uma linha "4 × 8 a 10, 90 s" por exercício
 * no lugar da tabela de séries. Nada novo é guardado: a linha vira N séries de trabalho normais e o "modo" é só a forma
 * de ver. Tudo aqui é puro (devolve cópia) e nunca produz o que a publicação recusa.
 */

/** Atalhos de repetições que a linha oferece (o campo também aceita "8", "8-10" e "AMRAP"). */
export const OPCOES_DE_REPS = ['6 a 8', '8 a 10', '10 a 12', '12 a 15', 'AMRAP'] as const;

/** Mesmo teto de `validacaoDeSerie.problemasDasRepeticoes` (a API aceita de 0 a 500); o Simples pede ao menos 1. */
const REPS_MAXIMAS = 500;
const DURACAO_MAXIMA_MIN = 600;

export interface RepsLidas {
  repsMin: number | null;
  repsMax: number | null;
  amrap: boolean;
}

/** "8", "8 a 10", "8-10", "8–10" ou "AMRAP" (sem caixa, com espaços); vazio, ilegível ou mínimo maior que o máximo dão erro. */
export function lerReps(texto: string): RepsLidas | { erro: string } {
  const t = texto.trim().toLowerCase();
  if (!t) return { erro: 'Informe as repetições, por exemplo 8, 8 a 10 ou AMRAP.' };
  if (t === 'amrap') return { repsMin: null, repsMax: null, amrap: true };
  const m = /^(\d{1,3})(?:\s*(?:a|-|–|—)\s*(\d{1,3}))?$/.exec(t);
  if (!m) return { erro: 'Repetições: use 8, 8 a 10 ou AMRAP.' };
  const min = Number(m[1]);
  const max = m[2] === undefined ? min : Number(m[2]);
  if (min < 1 || max > REPS_MAXIMAS) return { erro: `Repetições entre 1 e ${REPS_MAXIMAS}.` };
  if (max < min) return { erro: 'A repetição máxima não pode ser menor que a mínima.' };
  return { repsMin: min, repsMax: max, amrap: false };
}

/** O inverso de `lerReps`: "8 a 10", "10", "AMRAP"; série sem repetições (por tempo) dá vazio. */
export function textoDeReps(s: Pick<Serie, 'repsMin' | 'repsMax' | 'amrap'>): string {
  if (s.amrap) return 'AMRAP';
  if (s.repsMin == null || s.repsMax == null) return '';
  return s.repsMin === s.repsMax ? String(s.repsMin) : `${s.repsMin} a ${s.repsMax}`;
}

export interface LinhaSimples {
  natureza: 'FORCA' | 'CARDIO';
  quantidade: number;
  repsTexto: string;
  /** Segundos; nulo = sem descanso definido (o "Nenhum" do editor). */
  descansoSegundos: number | null;
  /** Só força: carga fixa em kg para todas as séries; nulo = não mexe (ou volta à padrão da metodologia se era fixa). */
  cargaKg: number | null;
  /** Só força: RIR igual em todas as séries (0 = até a falha); nulo = nenhuma série tem RIR. Gravar muda todas; nulo tira de todas. */
  rir: number | null;
  /** Só cardio. */
  duracaoMin: number | null;
}

const plural = (n: number, singular: string, pluralDe: string) => (n === 1 ? singular : pluralDe);
const codigoDe = (s: Serie): string => (s.tipo ?? '').trim();
const valoresUnicos = (chaves: string[]): number => new Set(chaves).size;

/** Chave que diz se duas cargas "são a mesma": sem carga e `NENHUMA` são iguais; a fixa compara o valor. */
function chaveDaCarga(s: Serie): string {
  const modo = s.carga?.modo ?? 'NENHUMA';
  return modo === 'CARGA_FIXA' ? `F${s.carga?.valorKg ?? ''}` : modo;
}

const chaveDeReps = (s: Serie): string => (s.amrap ? 'A' : `${s.repsMin ?? ''}-${s.repsMax ?? ''}`);
const temRir = (s: Serie): boolean => s.esforco?.rir != null;
const temRpe = (s: Serie): boolean => s.esforco?.rpe != null;
const temObservacao = (s: Serie): boolean => !!s.alvoExtra?.trim();
const chaveDoDescanso = (s: Serie): string => String(s.descansoSegundos ?? '');

/** Cardio só com a duração: sem distância, ritmo, zona, intervalos, intervalado, protocolo, aquecimento nem recuperação. */
function cardioSoDuracao(c: Cardio | null | undefined): boolean {
  if (!c) return true;
  return c.distanciaKm == null && !c.ritmo && c.zona == null && c.intervalos == null && (c.modo == null || c.modo === 'CONTINUO')
    && c.protocolo == null && c.aquecimentoSeg == null && c.desaquecimentoSeg == null && c.recuperacaoTipo == null && !c.esforcoMaximo;
}

function motivosDoCardio(series: Serie[]): string[] {
  if (series.some((s) => !cardioSoDuracao(s.cardio))) return ['Cardio com distância, ritmo ou intervalos'];
  const motivos: string[] = [];
  if (valoresUnicos(series.map((s) => String(s.cardio?.duracaoMin ?? ''))) > 1) motivos.push('Duração diferente por série');
  if (valoresUnicos(series.map(chaveDoDescanso)) > 1) motivos.push('Descanso diferente por série');
  // D3 (02/12): a linha não mostra a observação da série, então qualquer uma já é Avançado (o Simples nunca esconde dado).
  if (series.some(temObservacao)) motivos.push('Observação da série');
  return motivos;
}

function motivosDaForca(series: Serie[], config: Configuracao | null | undefined): string[] {
  const motivos: string[] = [];
  const ehTrabalho = (s: Serie) => tipoPorCodigo(config, s.tipo)?.papel === 'TRABALHO';
  // A série de trabalho "de verdade" é a primeira de papel TRABALHO; as de outro código viram motivo pelo nome do tipo.
  const primeira = series.find(ehTrabalho);
  const base = primeira ? codigoDe(primeira) : null;

  const contagem = new Map<string, number>();
  for (const s of series) if (codigoDe(s) !== base) contagem.set(codigoDe(s), (contagem.get(codigoDe(s)) ?? 0) + 1);
  for (const [codigo, n] of contagem) {
    const nome = nomeDoTipo(config, codigo);
    if (!nome) motivos.push('Série sem tipo');
    else if (tipoPorCodigo(config, codigo)?.papel === 'AQUECIMENTO') motivos.push(`${n} ${plural(n, 'série', 'séries')} de ${nome.toLowerCase()}`);
    else motivos.push(nome);
  }

  const daBase = series.filter((s) => codigoDe(s) === base);
  if (base !== null) {
    const tecnicas = [...new Set(daBase.flatMap((s) => (s.tecnica ? [s.tecnica.tipo] : [])))];
    for (const t of tecnicas) motivos.push(nomeDaTecnica(config, t));
    if (daBase.some((s) => s.carga?.modo === 'PERCENTUAL_WS')) motivos.push('Carga em %');
    else if (valoresUnicos(daBase.map(chaveDaCarga)) > 1) motivos.push('Carga diferente por série');
    if (valoresUnicos(daBase.map(chaveDeReps)) > 1) motivos.push('Repetições diferentes por série');
    if (valoresUnicos(daBase.map(chaveDoDescanso)) > 1) motivos.push('Descanso diferente por série');
  }
  // D19 (02/12, revista): o Simples nunca esconde dado da série. O RIR igual em todas as séries aparece na linha (como a carga
  // fixa), então é simples; RIR diferente entre elas (uma com e outra sem também conta), RPE e observação não aparecem: Avançado.
  const comRir = series.filter(temRir);
  if (comRir.length > 0 && (comRir.length < series.length || valoresUnicos(comRir.map((x) => String(x.esforco?.rir))) > 1)) motivos.push('RIR diferente por série');
  if (series.some(temRpe)) motivos.push('RPE');
  if (series.some(temObservacao)) motivos.push('Observação da série');
  // 3.2 (03/12): a linha não mostra a fixa sem valor e, ao gravar, a trocaria pela padrão. O Simples não muda o que o
  // treinador não tocou: o valor se completa no Avançado.
  if (series.some(cargaFixaSemValor)) motivos.push('Falta a carga');
  return motivos;
}

const cargaFixaSemValor = (s: Serie): boolean => s.carga?.modo === 'CARGA_FIXA' && s.carga.valorKg == null;

/**
 * Por que o exercício não cabe na linha simples (D2 a D4 e D19 do plano); vazio = simples. Série de trabalho do mesmo tipo e
 * iguais entre si (inclusive o RIR, que a linha mostra), sem técnica, sem %, sem RPE nem observação da série (a linha não
 * os mostra: o Simples nunca esconde dado da série), sem carga fixa sem valor ("Falta a carga": a linha a trocaria) e fora
 * de grupo; exercício sem séries é simples (vazio). Cadência, isometria,
 * observação, alternativas, progressão e vídeo são do cartão e nunca tornam o exercício avançado.
 */
export function motivosAvancados(ex: ExercicioPlano, config: Configuracao | null | undefined): string[] {
  const motivos = ex.modalidade === 'CARDIO' ? motivosDoCardio(ex.series) : motivosDaForca(ex.series, config);
  // O do exercício aparece resumido na linha; o da série não caberia nela (o Simples nunca esconde dado).
  if (ex.series.some((s) => s.perfilDeResistencia != null)) motivos.push('Perfil de resistência por série');
  if (ex.grupoUid) motivos.push('Em grupo (superset, circuito…)');
  return motivos;
}

/** A linha do exercício simples; `null` quando ele é avançado. Sem séries, quantidade 0. */
export function linhaSimples(ex: ExercicioPlano, config: Configuracao | null | undefined): LinhaSimples | null {
  if (motivosAvancados(ex, config).length) return null;
  const primeira = ex.series[0];
  const cardio = ex.modalidade === 'CARDIO';
  return {
    natureza: cardio ? 'CARDIO' : 'FORCA',
    quantidade: ex.series.length,
    repsTexto: !cardio && primeira ? textoDeReps(primeira) : '',
    descansoSegundos: primeira?.descansoSegundos ?? null,
    cargaKg: !cardio && primeira?.carga?.modo === 'CARGA_FIXA' ? (primeira.carga.valorKg ?? null) : null,
    rir: !cardio ? (primeira?.esforco?.rir ?? null) : null,
    duracaoMin: cardio ? (primeira?.cardio?.duracaoMin ?? null) : null,
  };
}

/**
 * O exercício que o editor cria no Simples nasce sem RIR, RPE nem observação de série: a metodologia padrão dá RIR 0 à
 * WS, e com ele o exercício já nasceria Avançado (D19). Só vale para o que nasce no Simples; o que já existe nunca é limpo.
 */
export function paraOSimples(ex: ExercicioPlano): ExercicioPlano {
  if (!ex.series.some((s) => s.esforco != null || s.alvoExtra != null)) return ex;
  return { ...ex, series: ex.series.map((s) => ({ ...s, esforco: null, alvoExtra: null })) };
}

/**
 * A carga padrão da metodologia para o tipo, se couber na linha; senão sem carga (nula). Em % ou fixa sem valor, a série
 * do Simples nasceria "Avançado" ou "Falta a carga" (metodologia personalizada).
 */
function cargaPadraoNoSimples(config: Configuracao | null | undefined, tipo: string | null | undefined, modalidade: string | null | undefined): Carga | null {
  const c = novaSerie(config, tipo ?? undefined, modalidade ?? null).carga;
  return c?.modo === 'PERCENTUAL_WS' || (c?.modo === 'CARGA_FIXA' && c.valorKg == null) ? null : c;
}

/** Muda a quantidade sem perder os uids: mantém as primeiras, soma clones da última (ou a série nova) ou tira do fim. */
function comQuantidade(ex: ExercicioPlano, n: number, config: Configuracao | null | undefined): Serie[] {
  if (n <= ex.series.length) return ex.series.slice(0, n);
  let series = ex.series.length ? ex.series
    : [{ ...novaSerie(config, undefined, ex.modalidade), esforco: null, carga: cargaPadraoNoSimples(config, undefined, ex.modalidade) }];
  while (series.length < n) series = duplicarSerie(series, series.length - 1);
  return series;
}

function comReps(s: Serie, r: RepsLidas): Serie {
  if ((s.repsMin ?? null) === r.repsMin && (s.repsMax ?? null) === r.repsMax && !!s.amrap === r.amrap) return s;
  return { ...s, repsMin: r.repsMin, repsMax: r.repsMax, amrap: r.amrap ? true : null };
}

function comCargaFixa(s: Serie, kg: number | null, config: Configuracao | null | undefined): Serie {
  if (kg != null) {
    if (s.carga?.modo === 'CARGA_FIXA' && s.carga.valorKg === kg) return s;
    return { ...s, carga: { modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg: kg } };
  }
  // Carga limpa (nulo sobre uma fixa com valor só vem de quem pede limpar: `linhaSimples` devolve o valor gravado): a fixa
  // com valor volta à padrão da metodologia que cabe na linha. A sem valor nem chega aqui (é Avançado) e fica como está.
  if (s.carga?.modo === 'CARGA_FIXA' && s.carga.valorKg != null) return { ...s, carga: cargaPadraoNoSimples(config, s.tipo, null) };
  return s;
}

/** Grava o mesmo RIR em todas as séries (esforço só com RIR); nulo tira o RIR. Série com RPE nunca chega aqui (é Avançado). */
function comRir(s: Serie, rir: number | null): Serie {
  if ((s.esforco?.rir ?? null) === rir) return s;
  return { ...s, esforco: rir == null ? null : { rir, rpe: null } };
}

const inteiroEntre = (v: number, min: number, max: number) => Number.isInteger(v) && v >= min && v <= max;

/**
 * Aplica a linha às séries do exercício simples (nunca mexe em tipo, esforço, observação da série nem técnica). Repetições
 * em branco não mudam as que já estão (série por tempo continua por tempo). Dado inválido ou exercício avançado: `{erro}`.
 */
export function aplicarLinhaSimples(
  ex: ExercicioPlano,
  linha: LinhaSimples,
  config: Configuracao | null | undefined,
): { exercicio: ExercicioPlano } | { erro: string } {
  if (motivosAvancados(ex, config).length) return { erro: 'Este exercício tem recursos avançados: edite pela tabela de séries.' };
  const cardio = ex.modalidade === 'CARDIO';
  if (!inteiroEntre(linha.quantidade, 0, LIMITE_SERIES)) return { erro: `Séries: de 0 a ${LIMITE_SERIES}.` };
  const descanso = linha.descansoSegundos;
  if (descanso != null && !inteiroEntre(descanso, 0, DESCANSO_MAXIMO_SEGUNDOS)) return { erro: `Descanso: de 0 a ${DESCANSO_MAXIMO_SEGUNDOS} s.` };

  let reps: RepsLidas | null = null;
  if (!cardio && linha.repsTexto.trim()) {
    const lidas = lerReps(linha.repsTexto);
    if ('erro' in lidas) return { erro: lidas.erro };
    reps = lidas;
  }
  const kg = cardio ? null : linha.cargaKg;
  if (kg != null && (!Number.isFinite(kg) || kg <= 0 || kg > VALOR_KG_MAXIMO || Math.abs(Math.round(kg * 100) - kg * 100) > 1e-6)) return { erro: mensagemDaCargaFixa() };
  const rirDaLinha = cardio ? null : linha.rir;
  if (rirDaLinha != null && !inteiroEntre(rirDaLinha, 0, RIR_MAXIMO)) return { erro: `RIR entre 0 (falha) e ${RIR_MAXIMO}.` };
  const duracao = cardio ? linha.duracaoMin : null;
  if (duracao != null && !inteiroEntre(duracao, 1, DURACAO_MAXIMA_MIN)) return { erro: `Duração de 1 a ${DURACAO_MAXIMA_MIN} minutos.` };

  const series = comQuantidade(ex, linha.quantidade, config).map((original) => {
    let s = original;
    if ((s.descansoSegundos ?? null) !== descanso) s = { ...s, descansoSegundos: descanso };
    if (cardio) return (s.cardio?.duracaoMin ?? null) === duracao ? s : { ...s, cardio: { ...(s.cardio ?? {}), duracaoMin: duracao } };
    if (reps) s = comReps(s, reps);
    return comRir(comCargaFixa(s, kg, config), rirDaLinha);
  });
  return { exercicio: { ...ex, series } };
}

/** Valores do exercício novo no Simples sem um do mesmo tipo acima (item 3 de `modo-simples-lista-unica.md`). */
const INICIAL_DA_FORCA: LinhaSimples = { natureza: 'FORCA', quantidade: 3, repsTexto: '10 a 12', descansoSegundos: 60, cargaKg: null, rir: null, duracaoMin: null };
const INICIAL_DO_CARDIO: LinhaSimples = { natureza: 'CARDIO', quantidade: 1, repsTexto: '', descansoSegundos: null, cargaKg: null, rir: null, duracaoMin: 20 };

/** Serve de base ao novo: simples (linha de grupo é avançada), com séries e do mesmo tipo (força só de força, cardio só de cardio). */
function serveDeBase(ex: ExercicioPlano, novo: ExercicioPlano, config: Configuracao | null | undefined): boolean {
  return ex.series.length > 0 && (ex.modalidade === 'CARDIO') === (novo.modalidade === 'CARDIO') && motivosAvancados(ex, config).length === 0;
}

/**
 * De onde o novo herda no Simples: o exercício simples do mesmo tipo mais próximo acima do ponto de inserção (`acima` = a
 * sessão até ali, na ordem), pulando avançados, linhas de grupo e os do outro tipo; nulo = nenhum (valores iniciais).
 */
export function deOndeHerdar(acima: readonly ExercicioPlano[], novo: ExercicioPlano, config: Configuracao | null | undefined): ExercicioPlano | null {
  return acima.findLast((e) => serveDeBase(e, novo, config)) ?? null;
}

/**
 * O exercício novo criado no Simples (só nele, D9; o Avançado cria sem séries): herda do `deCima` (use `deOndeHerdar`) só a
 * quantidade, as repetições e o descanso (no cardio, quantidade, duração e descanso). Carga volta à padrão da metodologia
 * (sem carga quando ela não cabe na linha) e RIR, RPE e observação nunca vêm. Sem base (nulo, avançado, vazio ou do outro tipo): força com 3 séries de trabalho de
 * 10 a 12 e 60 s, sem RIR; cardio com 1 bloco contínuo de 20 min. Nunca nasce "Sem séries"/"Sem prescrição". Não toca no de cima.
 */
export function herdarDoDeCima(deCima: ExercicioPlano | null, novo: ExercicioPlano, config: Configuracao | null | undefined): ExercicioPlano {
  if (!deCima || !serveDeBase(deCima, novo, config)) {
    const inicial = aplicarLinhaSimples({ ...novo, series: [] }, novo.modalidade === 'CARDIO' ? INICIAL_DO_CARDIO : INICIAL_DA_FORCA, config);
    return 'erro' in inicial ? paraOSimples(novo) : inicial.exercicio;
  }
  const cardio = deCima.modalidade === 'CARDIO';
  const series = deCima.series.map((s) => {
    const clone: Serie = { ...duplicarSerie([s], 0)[1], alvoExtra: null };
    return cardio ? clone : { ...clone, carga: cargaPadraoNoSimples(config, clone.tipo, novo.modalidade) };
  });
  return paraOSimples({ ...novo, series });
}

export interface ExercicioAvancado {
  sessaoUid: string;
  exercicioUid: string;
  nome: string;
  motivos: string[];
}

/** Os exercícios do plano que não cabem no simples, com o porquê: o aviso de "voltar ao simples". */
export function avancadosDoPlano(conteudo: Pick<ConteudoTreino, 'sessoes'> & Partial<Pick<ConteudoTreino, 'semanas'>>, config: Configuracao | null | undefined): ExercicioAvancado[] {
  return todasAsSessoes(conteudo).flatMap((sessao) =>
    sessao.exercicios.flatMap((ex) => {
      const motivos = motivosAvancados(ex, config);
      return motivos.length ? [{ sessaoUid: sessao.uid, exercicioUid: ex.uid, nome: ex.nome, motivos }] : [];
    }),
  );
}

/** Uma linha por exercício: "Supino reto: 2 séries de aquecimento, Rest-pause". */
export function textoDoAvisoDeVoltar(lista: readonly ExercicioAvancado[]): string[] {
  return lista.map((e) => `${e.nome.trim() || 'Exercício sem nome'}: ${e.motivos.join(', ')}`);
}

/** "Dia pronto" e "Copiar de outro dia": os exercícios e grupos de `origem` (uids novos) entram em `destino`, que mantém uid, nome e dia. */
export function sessaoPreenchidaCom(destino: Sessao, origem: Sessao): Sessao {
  const copia = sessaoComUidsNovos(origem);
  return { ...destino, exercicios: copia.exercicios, grupos: copia.grupos };
}
