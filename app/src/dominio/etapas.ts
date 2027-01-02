import type { CargaDaEtapa, EtapaRegistrada, OrigemDaReferencia, Retomada, Serie } from '../api/tipos';
import { faixa } from './agrupamento';
import { lerMontagem, montagemUsada, temAnilhas, totalDaMontagem, type MontagemDoAparelho } from './aparelho';
import { arredondar } from './cargas';
import { blocosValidos } from './blocos';
import { somaDaCargaExtra, textoDaCarga, type CargaExtra, type UnidadeDeCarga } from './unidadeDeCarga';
import { textoDasRepeticoesDaSerie } from './resumoDaSerie';

/**
 * Etapas de uma série (docs/series-etapas.md): os blocos do Cluster ou a etapa inicial e as retomadas do Rest-pause. A
 * etapa é parte da série, nunca série nova; a posição (1 a N) na versão publicada a identifica. Espelho de
 * `ConteudoTreino.Serie.etapas()` e das contas do `SincronizacaoService` da API.
 */

export interface EtapaPrevista {
  posicao: number;
  /** "Bloco 2", "Etapa inicial", "Rest-pause 1" (o aluno lê "Rest-pause", não "Retomada": reunião de 08/12, C06). */
  rotulo: string;
  /** O que a etapa pede: "4 reps", "6 a 8 reps", "AMRAP", "até a falha". */
  meta: string;
  /** Repetições previstas quando são um número só (bloco do Cluster); nulo em faixa, AMRAP ou sem meta. */
  repsExatas: number | null;
  /** Carga prevista da etapa; `null` = a carga da série (sem carga própria). */
  carga: CargaDaEtapa | null;
}

/**
 * "2 reps", "2 a 3 reps" ou "AMRAP" de uma retomada; sem retomada escrita, "até a falha" (o Rest-pause de sempre: mesma
 * carga até a falha). Retomada sem número nem AMRAP não passa na publicação; aqui vira "—".
 */
export function metaDaRetomada(r: Retomada | null | undefined): string {
  if (!r) return 'até a falha';
  if (r.amrap === true) return 'AMRAP';
  const f = faixa({ repsMin: r.repsMin ?? null, repsMax: r.repsMax ?? null });
  return f ? `${f} ${r.repsMin === 1 && r.repsMax === 1 ? 'rep' : 'reps'}` : '—';
}

/** A carga da etapa só conta quando é percentual; "da série" equivale a não ter carga própria. */
const cargaPropria = (c: CargaDaEtapa | null | undefined): CargaDaEtapa | null => (c?.modo === 'PERCENTUAL_WS' ? c : null);

/** "90% da WS" (carga própria da etapa) ou `null` (a carga da série). */
export function textoDaCargaDaEtapa(c: CargaDaEtapa | null | undefined, ws: string | null | undefined): string | null {
  const propria = cargaPropria(c);
  if (!propria || propria.percentual == null) return null;
  return `${propria.percentual}%${ws ? ` da ${ws}` : ''}`;
}

/**
 * Carga sugerida de uma etapa: a da série quando a etapa não tem carga própria; com percentual, o percentual da
 * referência externa da série (a congelada na primeira etapa ou, antes dela, a de agora), arredondado pelo passo.
 * Nunca percentual sobre percentual: a referência é a mesma para todas as etapas.
 */
export function sugestaoDaEtapa(prevista: Pick<EtapaPrevista, 'carga'>, sugestaoDaSerie: number | null, referencia: number | null, passo: number): number | null {
  const propria = cargaPropria(prevista.carga);
  if (!propria) return sugestaoDaSerie;
  if (referencia == null || propria.percentual == null) return null;
  return arredondar((referencia * propria.percentual) / 100, passo);
}

/** Etapas previstas da série; `null` = a série se registra inteira (sem Cluster com blocos válidos nem Rest-pause). */
export function etapasDaSerie(s: Pick<Serie, 'tecnica' | 'cardio' | 'repsMin' | 'repsMax' | 'amrap'>): EtapaPrevista[] | null {
  const t = s.tecnica;
  if (!t || s.cardio) return null;
  if (t.tipo === 'CLUSTER') {
    if (!blocosValidos(t.blocos)) return null;
    return t.blocos!.map((reps, i) => ({
      posicao: i + 1,
      rotulo: `Bloco ${i + 1}`,
      meta: `${reps} ${reps === 1 ? 'rep' : 'reps'}`,
      repsExatas: reps,
      carga: cargaPropria(t.cargasDosBlocos?.[i]),
    }));
  }
  if (t.tipo === 'REST_PAUSE') {
    const pausas = t.pausas != null && t.pausas > 0 ? t.pausas : 1;
    const inicial: EtapaPrevista = {
      posicao: 1,
      rotulo: 'Etapa inicial',
      meta: textoDasRepeticoesDaSerie(s),
      repsExatas: !s.amrap && s.repsMin != null && s.repsMin === s.repsMax ? s.repsMin : null,
      carga: null,
    };
    const retomadas = Array.from({ length: pausas }, (_, i): EtapaPrevista => {
      const r = t.retomadas?.[i] ?? null;
      return {
        posicao: i + 2,
        rotulo: pausas === 1 ? 'Rest-pause' : `Rest-pause ${i + 1}`,
        meta: metaDaRetomada(r),
        repsExatas: r && r.amrap !== true && r.repsMin != null && r.repsMin === r.repsMax ? r.repsMin : null,
        carga: cargaPropria(r?.carga),
      };
    });
    return [inicial, ...retomadas];
  }
  return null;
}

/** Quantas etapas a série tem (`null` = registro da série inteira). */
export const quantidadeDeEtapas = (s: Pick<Serie, 'tecnica' | 'cardio' | 'repsMin' | 'repsMax' | 'amrap'>): number | null => etapasDaSerie(s)?.length ?? null;

/** A lista com a etapa trocada (ou acrescentada) pela posição, em ordem. */
export function comEtapa(etapas: readonly EtapaRegistrada[] | null | undefined, etapa: EtapaRegistrada): EtapaRegistrada[] {
  return [...(etapas ?? []).filter((e) => e.posicao !== etapa.posicao), etapa].sort((a, b) => a.posicao - b.posicao);
}

/** A lista sem a etapa da posição (volta a ficar pendente). */
export function semEtapa(etapas: readonly EtapaRegistrada[] | null | undefined, posicao: number): EtapaRegistrada[] {
  return (etapas ?? []).filter((e) => e.posicao !== posicao);
}

/** Primeira posição ainda pendente (nem feita nem marcada como não realizada); `null` quando todas têm situação. */
export function proximaPendente(etapas: readonly EtapaRegistrada[] | null | undefined, quantas: number): number | null {
  const com = new Set((etapas ?? []).map((e) => e.posicao));
  for (let p = 1; p <= quantas; p++) if (!com.has(p)) return p;
  return null;
}

/** Todas as etapas têm situação (feita ou não realizada): a série pode ser concluída. */
export const todasComSituacao = (etapas: readonly EtapaRegistrada[] | null | undefined, quantas: number): boolean => proximaPendente(etapas, quantas) === null;

/** O selo do cabeçalho da série com etapas: "Não feita" só quando TODAS as etapas previstas foram marcadas como não realizadas. */
export function seloDaSerieComEtapas(feita: boolean, etapas: readonly EtapaRegistrada[], quantas: number): 'FEITA' | 'NAO_FEITA' | null {
  if (feita) return 'FEITA';
  return etapas.length > 0 && etapas.every((e) => e.situacao === 'NAO_REALIZADA') && todasComSituacao(etapas, quantas) ? 'NAO_FEITA' : null;
}

/**
 * Total da série: a soma das repetições das etapas feitas, só quando nenhuma está pendente e toda feita tem repetições;
 * senão `null` (parcial). Igual ao `SincronizacaoService.totalDasEtapas`.
 */
export function totalDasEtapas(etapas: readonly EtapaRegistrada[] | null | undefined, quantas: number): number | null {
  const lista = etapas ?? [];
  const feitas = lista.filter((e) => e.situacao === 'FEITA');
  if (lista.length !== quantas || !feitas.length || feitas.some((e) => e.repeticoes == null)) return null;
  const total = feitas.reduce((soma, e) => soma + (e.repeticoes ?? 0), 0);
  return total > 500 ? null : total;
}

/** Repetições já informadas nas etapas feitas (para o "parcial"); `null` sem nenhuma. */
export function repeticoesInformadas(etapas: readonly EtapaRegistrada[] | null | undefined): number | null {
  const com = (etapas ?? []).filter((e) => e.situacao === 'FEITA' && e.repeticoes != null);
  return com.length ? com.reduce((soma, e) => soma + (e.repeticoes ?? 0), 0) : null;
}

/** Carga comum das etapas feitas; com cargas diferentes (ou alguma sem carga), `null` = "carga variável". */
export function cargaComum(etapas: readonly EtapaRegistrada[] | null | undefined): number | null {
  const cargas = (etapas ?? []).filter((e) => e.situacao === 'FEITA').map((e) => e.carga);
  if (!cargas.length || cargas.some((c) => c == null)) return null;
  return cargas.every((c) => c === cargas[0]) ? cargas[0] : null;
}

/**
 * Rodapé do cartão único da série com etapas (Frente G, D12): "Feito até agora: 8 de 10 reps" (com o total previsto quando
 * toda etapa pede um número exato, como os blocos do Cluster) ou "Feito até agora: 8 reps" (faixa, AMRAP, até a falha).
 * Soma só as repetições informadas nas etapas feitas; nunca inventa o que falta. Concluída, "Feito: …". Etapa marcada como
 * não feita e etapa feita sem repetições aparecem escritas, para a soma não parecer o total.
 */
export function feitoAteAgora(
  etapas: readonly EtapaRegistrada[] | null | undefined,
  previstas: readonly Pick<EtapaPrevista, 'repsExatas'>[],
  rotulo: 'blocos' | 'etapas',
  concluida = false,
): string {
  const lista = etapas ?? [];
  const feitas = lista.filter((e) => e.situacao === 'FEITA');
  const soma = feitas.reduce((total, e) => total + (e.repeticoes ?? 0), 0);
  const previsto = previstas.length && previstas.every((p) => p.repsExatas != null) ? previstas.reduce((t, p) => t + (p.repsExatas ?? 0), 0) : null;
  const bloco = rotulo === 'blocos';
  const contar = (n: number, final: string) => `${n} ${bloco ? (n === 1 ? 'bloco' : 'blocos') : (n === 1 ? 'etapa' : 'etapas')} ${final}`;
  const naoFeitas = lista.length - feitas.length;
  const semReps = feitas.filter((e) => e.repeticoes == null).length;
  const extras = [
    ...(naoFeitas ? [contar(naoFeitas, bloco ? (naoFeitas === 1 ? 'não feito' : 'não feitos') : (naoFeitas === 1 ? 'não feita' : 'não feitas'))] : []),
    ...(semReps ? [contar(semReps, 'sem repetições')] : []),
  ];
  const reps = previsto != null ? `${soma} de ${previsto} reps` : `${soma} ${soma === 1 ? 'rep' : 'reps'}`;
  return [`${concluida ? 'Feito' : 'Feito até agora'}: ${reps}`, ...extras].join(' · ');
}

/** "Bloco N" e "Rest-pause" são masculinos ("o bloco", "Rest-pause feito"); "Etapa inicial" é feminino. */
export const rotuloMasculino = (rotulo: string): boolean => rotulo.startsWith('Bloco') || rotulo.startsWith('Rest-pause');

/**
 * O que falta para concluir: "Falta o bloco 3 para concluir.", "Falta o rest-pause para concluir.", "Faltam 2 blocos para
 * concluir."; `null` quando toda etapa já tem situação (feita ou não feita).
 */
export function faltaParaConcluir(etapas: readonly EtapaRegistrada[] | null | undefined, previstas: readonly Pick<EtapaPrevista, 'posicao' | 'rotulo'>[]): string | null {
  const com = new Set((etapas ?? []).map((e) => e.posicao));
  const pendentes = previstas.filter((p) => !com.has(p.posicao));
  if (!pendentes.length) return null;
  const bloco = pendentes[0].rotulo.startsWith('Bloco');
  if (pendentes.length > 1) return `Faltam ${pendentes.length} ${bloco ? 'blocos' : 'etapas'} para concluir.`;
  return `Falta ${rotuloMasculino(pendentes[0].rotulo) ? 'o' : 'a'} ${pendentes[0].rotulo.toLowerCase()} para concluir.`;
}

export interface Volume {
  /** kg × reps somados etapa por etapa (ou da série inteira). */
  valor: number;
  /** Faltou carga ou repetição em alguma parte feita: o valor é só um subtotal. */
  completo: boolean;
}

/**
 * Volume de carga registrado de uma série: carga × repetições de cada etapa feita (ou da série inteira, sem etapas).
 * Exercício sem carga não tem volume (`null`, nunca zero); nada informado também é `null`.
 */
export function volumeDaSerie(s: { carga: number | null; repeticoes: number | null; concluida: boolean; etapas?: readonly EtapaRegistrada[] | null }, semCarga: boolean): Volume | null {
  if (semCarga) return null;
  if (s.etapas) {
    const feitas = s.etapas.filter((e) => e.situacao === 'FEITA');
    const medidas = feitas.filter((e) => e.carga != null && e.repeticoes != null);
    if (!medidas.length) return null;
    return { valor: medidas.reduce((soma, e) => soma + e.carga! * e.repeticoes!, 0), completo: medidas.length === feitas.length };
  }
  if (!s.concluida || s.carga == null || s.repeticoes == null) return null;
  return { valor: s.carga * s.repeticoes, completo: true };
}

/** Soma de volumes (de várias séries), sem dupla contagem: subtotal se alguma parte ficou sem número. */
export function somarVolumes(volumes: readonly (Volume | null)[], partes: number): Volume | null {
  const presentes = volumes.filter((v): v is Volume => v != null);
  if (!presentes.length) return null;
  return {
    valor: Math.round(presentes.reduce((soma, v) => soma + v.valor, 0) * 100) / 100,
    completo: presentes.length === partes && presentes.every((v) => v.completo),
  };
}

// ---- Ações do aluno numa série com etapas ----

export interface RegistroDeEtapas {
  etapas: EtapaRegistrada[];
  concluida: boolean;
  referenciaCarga: number | null;
  referenciaOrigem: OrigemDaReferencia | null;
}

/** O que as ações leem do registro guardado (o do aparelho tem `etapas` nulo quando a série ainda não tem detalhe). */
export interface RegistroAtual {
  etapas?: readonly EtapaRegistrada[] | null;
  concluida?: boolean;
  referenciaCarga?: number | null;
  referenciaOrigem?: OrigemDaReferencia | null;
  /** O peso de cada ponto (perfil de resistência), um só para a série. */
  montagem?: MontagemDoAparelho | null;
}

export type AcaoNaEtapa =
  // Com `cargaExtra` válida, a carga da etapa é a soma dela (o `carga` da ação é ignorado).
  // `montagem`: a divisão sugerida que veio junto com a carga; só entra se o aluno ainda não montou a dele.
  | { tipo: 'FEITA'; posicao: number; repeticoes: number | null; carga: number | null; cargaExtra?: CargaExtra | null; montagem?: MontagemDoAparelho | null }
  // O peso de cada ponto, montado uma vez. `seguemASerie`: as posições sem carga própria, as que usam essa montagem.
  | { tipo: 'MONTAR'; montagem: MontagemDoAparelho | null; seguemASerie: readonly number[] }
  // `cargaExtra` nulo tira a composição; ausente, ela fica enquanto a carga não mudar.
  | { tipo: 'EDITAR'; posicao: number; repeticoes?: number | null; carga?: number | null; cargaExtra?: CargaExtra | null }
  | { tipo: 'NAO_REALIZADA'; posicao: number }
  | { tipo: 'DESFAZER'; posicao: number }
  | { tipo: 'CONCLUIR' }
  | { tipo: 'REABRIR' };

/** O que vai para o registro da série: a lista inteira, o total e a carga comum calculados como no servidor. */
export interface GravacaoDeEtapas extends RegistroDeEtapas {
  carga: number | null;
  repeticoes: number | null;
  /** Ausente = a série não tem montagem. */
  montagem?: MontagemDoAparelho;
}

/**
 * A montagem por ponto de uma série com etapas: as anilhas valem enquanto há etapa por fazer ou alguma etapa feita tem o total
 * delas; sem nenhuma que use, ficam só a máquina e os ajustes (o servidor recusaria). Espelho de `RegrasDeMontagem.etapasConferem`.
 */
export function montagemDasEtapas(montagem: MontagemDoAparelho | null | undefined, etapas: readonly EtapaRegistrada[], quantas: number): MontagemDoAparelho | null {
  if (!montagem) return null;
  return todasComSituacao(etapas, quantas) ? montagemUsada(montagem, etapas) : montagem;
}

/**
 * "O peso por ponto vale só para as etapas com 200 kg": só quando alguma etapa (feita ou digitada) tem outra carga.
 * `cargas`: a de cada etapa; vazia não conta.
 */
export function avisoDoPesoPorPonto(montagem: MontagemDoAparelho | null | undefined, cargas: readonly (number | null | undefined)[], blocos: boolean, unidade: UnidadeDeCarga = 'kg'): string | null {
  const total = montagem ? totalDaMontagem(montagem) : null;
  if (total === null || cargas.every((c) => c == null || c === total)) return null;
  return `O peso por ponto vale só para ${blocos ? 'os blocos' : 'as etapas'} com ${textoDaCarga(total, unidade)}. ${blocos ? 'Nos outros' : 'Nas outras'} fica só o total.`;
}

/**
 * O último registro que este cartão montou, com a execução (`versaoId|serieUid|data`) a que pertence: o salvamento é
 * assíncrono e a prop pode chegar atrasada.
 */
export interface UltimoLocalDeEtapas {
  execucao: string;
  gravacao: GravacaoDeEtapas;
}

/**
 * De qual registro sai a próxima ação. Enquanto a prop ainda não é igual ao último que o cartão montou para a mesma
 * execução, vale o local (no aparelho o registro local sempre ganha na mesma série e dia): a ação nova não nasce do dado
 * velho e não apaga o que acabou de ser marcado, desfeito ou digitado. Prop igual ao local, outra execução (outra data,
 * série ou versão) ou nada montado ainda: vale a prop. `alcancou` diz se o local pode ser esquecido.
 */
export function baseDaProximaAcao(
  registro: RegistroAtual | null | undefined,
  ultimo: UltimoLocalDeEtapas | null,
  execucao: string,
): { base: RegistroAtual | null | undefined; alcancou: boolean } {
  if (!ultimo || ultimo.execucao !== execucao) return { base: registro, alcancou: true };
  if (mesmoRegistro(registro, ultimo.gravacao)) return { base: registro, alcancou: true };
  return { base: ultimo.gravacao, alcancou: false };
}

/** Mesmas etapas (posição, situação, repetições, carga e composição), mesma conclusão e mesma referência congelada. */
function mesmoRegistro(registro: RegistroAtual | null | undefined, local: GravacaoDeEtapas): boolean {
  if (!registro) return false;
  if (!!registro.concluida !== local.concluida) return false;
  if ((registro.referenciaCarga ?? null) !== local.referenciaCarga || (registro.referenciaOrigem ?? null) !== local.referenciaOrigem) return false;
  // `lerMontagem` dos dois lados: o que volta do aparelho pode trazer as chaves em outra ordem.
  if (JSON.stringify(lerMontagem(registro.montagem)) !== JSON.stringify(lerMontagem(local.montagem))) return false;
  const deles = [...(registro.etapas ?? [])].sort((a, b) => a.posicao - b.posicao);
  const nossas = [...local.etapas].sort((a, b) => a.posicao - b.posicao);
  if (deles.length !== nossas.length) return false;
  return deles.every((e, i) => {
    const n = nossas[i];
    return e.posicao === n.posicao && e.situacao === n.situacao && (e.repeticoes ?? null) === (n.repeticoes ?? null) && (e.carga ?? null) === (n.carga ?? null)
      && JSON.stringify(e.cargaExtra ?? null) === JSON.stringify(n.cargaExtra ?? null);
  });
}

function cargaDaAcao(carga: number | null, extra: CargaExtra | null | undefined): Pick<EtapaRegistrada, 'carga' | 'cargaExtra'> {
  const soma = somaDaCargaExtra(extra);
  return soma == null ? { carga } : { carga: soma, cargaExtra: extra };
}

/**
 * Aplica uma ação do aluno. A referência da carga é congelada na primeira etapa feita (a que vale na hora) e não muda
 * depois. Concluir exige todas as etapas com situação; desfazer uma etapa reabre a série; editar números não muda a
 * situação. Nada é inventado: repetição vazia continua vazia, a meta não é copiada para o realizado.
 */
export function aplicarAcao(
  atual: RegistroAtual | null | undefined,
  acao: AcaoNaEtapa,
  quantas: number,
  referenciaAgora: { valor: number; origem: OrigemDaReferencia } | null,
): GravacaoDeEtapas | null {
  let etapas = [...(atual?.etapas ?? [])];
  let concluida = !!atual?.concluida;
  let referenciaCarga = atual?.referenciaCarga ?? null;
  let referenciaOrigem = atual?.referenciaOrigem ?? null;
  let montagem = atual?.montagem ?? null;
  switch (acao.tipo) {
    case 'MONTAR': {
      // Com etapa por fazer, o montado vale dali em diante: o que já foi feito não muda (o aluno pode só estar baixando a
      // carga). Sem nenhuma por fazer é correção do feito: as que usavam o peso de antes (sem montagem antes, o da última
      // feita, que a folha mostrou) acompanham.
      const usam = (e: EtapaRegistrada) => e.situacao === 'FEITA' && acao.seguemASerie.includes(e.posicao) && !e.cargaExtra;
      const antes = (montagem && totalDaMontagem(montagem)) ?? etapas.filter((e) => usam(e) && e.carga != null).at(-1)?.carga;
      const novo = acao.montagem && totalDaMontagem(acao.montagem);
      if (novo != null && antes != null && todasComSituacao(etapas, quantas)) etapas = etapas.map((e) => (usam(e) && e.carga === antes ? { ...e, carga: novo } : e));
      montagem = acao.montagem;
      break;
    }
    case 'FEITA':
      if (acao.montagem && !(montagem && temAnilhas(montagem))) montagem = acao.montagem;
      etapas = comEtapa(etapas, { posicao: acao.posicao, repeticoes: acao.repeticoes, situacao: 'FEITA', ...cargaDaAcao(acao.carga, acao.cargaExtra) });
      if (referenciaCarga == null && referenciaAgora) {
        referenciaCarga = referenciaAgora.valor;
        referenciaOrigem = referenciaAgora.origem;
      }
      break;
    case 'EDITAR': {
      const existente = etapas.find((e) => e.posicao === acao.posicao);
      if (!existente || existente.situacao !== 'FEITA') return null;
      const { cargaExtra: antes, ...resto } = existente;
      const carga = acao.carga !== undefined ? acao.carga : existente.carga;
      const extra = acao.cargaExtra !== undefined ? acao.cargaExtra : carga === existente.carga ? antes : null;
      etapas = comEtapa(etapas, {
        ...resto,
        repeticoes: acao.repeticoes !== undefined ? acao.repeticoes : existente.repeticoes,
        ...cargaDaAcao(carga, extra),
      });
      break;
    }
    case 'NAO_REALIZADA':
      etapas = comEtapa(etapas, { posicao: acao.posicao, repeticoes: null, carga: null, situacao: 'NAO_REALIZADA' });
      break;
    case 'DESFAZER':
      etapas = semEtapa(etapas, acao.posicao);
      concluida = false;
      break;
    case 'CONCLUIR':
      if (!todasComSituacao(etapas, quantas)) return null;
      concluida = true;
      break;
    case 'REABRIR':
      concluida = false;
      break;
  }
  if (!etapas.length) {
    // Sem nenhuma etapa a referência deixa de valer: a próxima primeira etapa congela a de então.
    referenciaCarga = null;
    referenciaOrigem = null;
  }
  const fica = montagemDasEtapas(montagem, etapas, quantas);
  return { etapas, concluida, referenciaCarga, referenciaOrigem, carga: cargaComum(etapas), repeticoes: totalDasEtapas(etapas, quantas), ...(fica && { montagem: fica }) };
}

/**
 * A ação liga a pausa entre etapas? Só ao marcar como feita uma etapa que não é a última e que ainda não está feita no
 * registro (depois da última vale o descanso da série, ao concluir). Editar ou repetir o registro já feito não liga;
 * desfazer e marcar de novo liga outra vez, porque o registro volta a não ter a etapa.
 */
export function ligaPausaInterna(atual: RegistroAtual | null | undefined, acao: AcaoNaEtapa, quantas: number): boolean {
  if (acao.tipo !== 'FEITA' || acao.posicao >= quantas) return false;
  return !(atual?.etapas ?? []).some((e) => e.posicao === acao.posicao && e.situacao === 'FEITA');
}

/**
 * Identifica a pausa nascida de uma etapa: `execucao` = versão do plano, série e data (`versaoId|serieUid|data`), então
 * outra versão, série, dia ou posição nunca cancela esta pausa.
 */
export function origemDaPausa(execucao: string, posicao: number): string {
  return `etapa:${execucao}|${posicao}`;
}

/**
 * O que a ação do aluno faz com o cronômetro: marcar (de novo, depois de desfazer) uma etapa que não é a última inicia a
 * pausa; desfazer cancela a pausa dessa etapa; o resto (editar, "não fiz", concluir, reabrir, repetir o mesmo registro)
 * não mexe nele. Desfazer nunca inicia pausa.
 */
export type PausaDaAcao = { iniciar: number } | { cancelar: number } | null;
export function pausaDaAcao(atual: RegistroAtual | null | undefined, acao: AcaoNaEtapa, quantas: number): PausaDaAcao {
  if (acao.tipo === 'DESFAZER') return { cancelar: acao.posicao };
  return ligaPausaInterna(atual, acao, quantas) && acao.tipo === 'FEITA' ? { iniciar: acao.posicao } : null;
}

/** "Referência: WS registrada antes, 42 kg" ou "Referência: base do dia, 40 kg"; `null` sem referência congelada. */
export function textoDaReferenciaCongelada(valor: number | null | undefined, origem: OrigemDaReferencia | null | undefined, unidade: UnidadeDeCarga = 'kg'): string | null {
  if (valor == null || !origem) return null;
  return `Referência: ${origem === 'WS_ANTERIOR' ? 'WS registrada antes' : 'base do dia'}, ${textoDaCarga(valor, unidade)}`;
}
