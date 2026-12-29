import type { Configuracao, ExercicioPlano, PainelAluno, Serie, Sessao } from '../api/tipos';
import type { DadosRegistro } from '../offline/repositorioLocal';
import { ehSerieDeTrabalho } from './cargas';
import { gravacaoDaPreenchida } from './marcarSerie';
import { papelDe } from './metodologia';
import { cargaIlegivel } from './modoDeCarga';
import { referenciaDaChave, type ContextoDoRascunho, type RascunhoDaSerie, type RascunhosDeSerie, type ReferenciaDaSerie, type ValoresDoRascunho } from './rascunhoDaSerie';
import { todasAsSessoes } from './semanasDoTreino';
import { serieDePreparacao } from './totaisDoTreino';

/**
 * "Digitou, salvou" (28/12): quando o que o aluno preencheu (`dominio/rascunhoDaSerie`) já vale como série feita, e o
 * registro que ele vira. Só entra o que o ALUNO digitou: a sugestão apagada no campo não existe no rascunho, então nunca é
 * salva, e nenhuma repetição é inventada. Regra pura: quem grava é o `AlunoProvider`, pelo mesmo `registrar` do ✓.
 */

/** Os limites do servidor (`SincronizacaoService`): fora deles o registro seria recusado depois de sair da tela. */
export const CARGA_MAXIMA_KG = 2000;
export const REPETICOES_MAXIMAS = 500;
/** Digitado há menos disto ainda é o treino de agora, mesmo depois da meia-noite; além, o aluno revisa antes de salvar. */
export const DIGITADO_AGORA_MS = 3 * 60 * 60 * 1000;

/**
 * - `COMPLETA`: carga e repetições (sem campo de peso, aquecimento e feeder: só as repetições); salva sozinha.
 * - `SO_PESO`: muita gente deixa os pesos prontos antes de fazer; espera o ✓ ou a pergunta do fim.
 * - `SEM_PESO`: repetições num exercício com carga; também espera.
 * - `REPETIDA`: completa pelo "Repetir", sem o aluno digitar nada; também espera.
 * - `INVALIDA`: texto que não é número ou valor que o servidor recusa.
 * - `NADA`: vazia, só com o aparelho escolhido, ou peso ajustado num aquecimento (anotar é opcional).
 */
export type SituacaoDaPreenchida = 'COMPLETA' | 'SO_PESO' | 'SEM_PESO' | 'REPETIDA' | 'INVALIDA' | 'NADA';

/** O erro do campo com valor que o servidor recusaria; `null` = dentro do limite. */
export function erroDeLimite(carga: number | null, repeticoes: number | null): string | null {
  if ((carga ?? 0) > CARGA_MAXIMA_KG) return `A carga passa do limite de ${CARGA_MAXIMA_KG} kg.`;
  return (repeticoes ?? 0) > REPETICOES_MAXIMAS ? `Use até ${REPETICOES_MAXIMAS} repetições.` : null;
}

export function foraDoLimite(r: Pick<RascunhoDaSerie, 'carga' | 'repeticoes' | 'placas'>): boolean {
  return erroDeLimite(r.carga, r.repeticoes) !== null || (r.placas != null && r.carga === null);
}

export function situacaoDaPreenchida(r: ValoresDoRascunho): SituacaoDaPreenchida {
  // O número guardado é o último válido, não o que está escrito na caixa: nada disso se salva sozinho.
  if (r.invalido || foraDoLimite(r)) return 'INVALIDA';
  if (r.etapas?.length) {
    if (r.gravacao) return 'COMPLETA';
    const valem = r.etapas.filter((e) => !e.desfeita);
    if (valem.some((e) => e.invalido)) return 'INVALIDA';
    if (valem.some((e) => (e.repeticoes ?? 0) > 0)) return 'SEM_PESO';
    return valem.some((e) => e.carga != null) ? 'SO_PESO' : 'NADA';
  }
  const semCarga = !!r.contexto?.semCarga;
  const temPeso = !semCarga && r.carga !== null;
  if ((r.repeticoes ?? 0) > 0) return !(semCarga || temPeso || r.contexto?.preparacao) ? 'SEM_PESO' : r.repetido ? 'REPETIDA' : 'COMPLETA';
  return temPeso && !r.contexto?.preparacao ? 'SO_PESO' : 'NADA';
}

/** O que o Salvar e a revisão podem gravar com a confirmação do aluno: tem algum número dele, dentro do limite. */
const podeSalvar = (r: RascunhoDaSerie) => {
  const { invalido: _, ...semMarca } = r;
  return !foraDoLimite(r) && situacaoDaPreenchida(semMarca) !== 'NADA' && (!r.etapas?.length || !!r.gravacao);
};

/** O registro que o rascunho vira. `placasDe` é a escolha de agora do exercício. `null` = falta o contexto ou não há número. */
export function registroDaPreenchida(chave: string, r: RascunhoDaSerie, placasDe: (exercicioId: string | null) => { emPlacas: boolean; pesoDaPlacaKg: number | null }): DadosRegistro | null {
  const ref = referenciaDaChave(chave);
  const c = r.contexto;
  if (!ref || !c || !podeSalvar(r)) return null;
  const base = { ...ref, sessaoUid: c.sessaoUid, trabalho: c.trabalho, observacao: null };
  if (r.gravacao) return { ...base, ...r.gravacao };
  const { emPlacas, pesoDaPlacaKg } = placasDe(ref.exercicioId);
  const g = c.semCarga ? { carga: null, cargaExtra: null, placas: null, pesoDaPlacaKg: null } : gravacaoDaPreenchida(r.carga, r.placas, emPlacas, pesoDaPlacaKg, r.cargaExtra ?? null);
  return {
    ...base, ...g, repeticoes: (r.repeticoes ?? 0) > 0 ? r.repeticoes : null, concluida: true,
    etapas: null, referenciaCarga: null, referenciaOrigem: null, montagem: r.montagem ?? null,
  };
}

/** O digitado é do treino de agora (hoje, ou mexido há pouco num treino que passou da meia-noite)? */
export const ehDeAgora = (ref: Pick<ReferenciaDaSerie, 'data'>, r: Pick<RascunhoDaSerie, 'em'>, hoje: string, agora: Date): boolean =>
  ref.data === hoje || Math.abs(agora.getTime() - Date.parse(r.em)) < DIGITADO_AGORA_MS;

/** Uma série digitada, como a revisão a mostra e o provedor a salva. */
export interface SerieDigitada {
  chave: string;
  rascunho: RascunhoDaSerie;
  situacao: SituacaoDaPreenchida;
}

/**
 * As digitadas que valem alguma coisa (sem o `NADA`), pela ordem do exercício e da série. `feita`: a série já tem registro
 * concluído (deste ou de outro aparelho); aí o digitado foi superado e não conta.
 */
export function digitadas(mapa: RascunhosDeSerie, feita: (ref: ReferenciaDaSerie) => boolean, quais: (ref: ReferenciaDaSerie, r: RascunhoDaSerie) => boolean = () => true): SerieDigitada[] {
  return Object.entries(mapa).flatMap(([chave, rascunho]) => {
    const ref = referenciaDaChave(chave);
    const situacao = situacaoDaPreenchida(rascunho);
    // Só texto inválido, sem número nenhum: não há o que revisar.
    const semNumero = !rascunho.etapas?.length && rascunho.carga === null && rascunho.repeticoes === null && rascunho.placas == null;
    return ref && situacao !== 'NADA' && !semNumero && quais(ref, rascunho) && !feita(ref) ? [{ chave, rascunho, situacao }] : [];
  });
}

/** Um treino de outro dia com digitado sem salvar (uma versão, sessão e data). */
export interface TreinoSemSalvar {
  planoVersaoId: string;
  sessaoUid: string;
  sessaoNome: string;
  data: string;
  series: SerieDigitada[];
}

/**
 * Os treinos de outro dia com digitado: "Você tem um treino de sábado sem salvar". Tudo sai do próprio rascunho, então vale
 * também para a versão antiga do plano. O mais antigo primeiro.
 */
export function treinosSemSalvar(mapa: RascunhosDeSerie, feita: (ref: ReferenciaDaSerie) => boolean, hoje: string, agora: Date): TreinoSemSalvar[] {
  const treinos = new Map<string, TreinoSemSalvar>();
  for (const s of digitadas(mapa, feita, (ref, r) => !!r.contexto && !ehDeAgora(ref, r, hoje, agora))) {
    const ref = referenciaDaChave(s.chave)!;
    const { sessaoUid, sessaoNome } = s.rascunho.contexto!;
    const k = `${ref.data}|${ref.planoVersaoId}|${sessaoUid}`;
    const t = treinos.get(k) ?? { planoVersaoId: ref.planoVersaoId, sessaoUid, sessaoNome, data: ref.data, series: [] };
    t.series.push(s);
    treinos.set(k, t);
  }
  return [...treinos.values()].sort((a, b) => a.data.localeCompare(b.data));
}

/** Situação da série na tela do exercício (28/12): salva, aguardando internet ou o que falta. `null` = nada a dizer. */
export function textoDaSituacao({ registro, rascunho, pronta, repsSugeridas, online }: {
  registro: { concluida: boolean; situacao: string } | null | undefined;
  rascunho: ValoresDoRascunho | null;
  /** O ✓ está habilitado (a sugestão completa o que falta). */
  pronta: boolean;
  /** Há repetição sugerida na tela: o ✓ a grava, então o aviso não pode dizer que ele salva sem repetições. */
  repsSugeridas: boolean;
  online: boolean;
}): string | null {
  if (registro?.concluida) return registro.situacao === 'FALHOU' ? null : registro.situacao === 'ENVIADO' ? 'Salva' : online ? 'Salva, enviando' : 'Salva, aguardando internet';
  if (!rascunho) return null;
  const s = situacaoDaPreenchida(rascunho);
  if (s === 'SO_PESO' && !repsSugeridas) return 'Faltam as repetições. Se não quiser anotar, toque no ✓';
  if (s === 'SO_PESO' || s === 'REPETIDA') return 'Falta tocar no ✓';
  if (s === 'SEM_PESO') return pronta ? 'Falta o peso ou tocar no ✓' : 'Falta o peso';
  return s === 'INVALIDA' ? 'Confira o número' : null;
}

/** O que o rascunho guarda da série para valer sem o plano (`ContextoDoRascunho`). `exercicio` é o do dia. */
export function contextoDaSerie(sessao: Pick<Sessao, 'uid' | 'nome'>, exercicio: ExercicioPlano, serie: Serie, metodologia: Configuracao | null | undefined): ContextoDoRascunho {
  return {
    sessaoUid: sessao.uid, sessaoNome: sessao.nome, exercicioNome: exercicio.nome, numero: exercicio.series.findIndex((s) => s.uid === serie.uid) + 1,
    semCarga: exercicio.unidade === 'nenhuma' || cargaIlegivel(serie.carga), preparacao: serieDePreparacao(papelDe(metodologia ?? undefined, serie.tipo)), trabalho: ehSerieDeTrabalho(serie),
  };
}

/** Completa, pelo plano da mesma versão, os rascunhos de antes de 28/12 (sem contexto). */
export function comContextoDoPlano(mapa: RascunhosDeSerie, treino: PainelAluno['treino'] | null): RascunhosDeSerie {
  if (!treino || Object.values(mapa).every((r) => r.contexto)) return mapa;
  return Object.fromEntries(Object.entries(mapa).map(([chave, r]) => {
    const ref = referenciaDaChave(chave);
    if (r.contexto || ref?.planoVersaoId !== treino.versaoId) return [chave, r];
    for (const sessao of todasAsSessoes(treino.conteudo)) {
      const exercicio = sessao.exercicios?.find((e) => e.uid === ref.exercicioUid);
      const serie = exercicio?.series.find((s) => s.uid === ref.serieUid);
      if (exercicio && serie) return [chave, { ...r, contexto: contextoDaSerie(sessao, exercicio, serie, treino.conteudo.metodologia?.configuracao) }];
    }
    return [chave, r];
  }));
}

/** As chaves dos rascunhos de um treino (versão, sessão e dia). */
export const chavesDoTreino = (mapa: RascunhosDeSerie, treino: { planoVersaoId: string; sessaoUid: string; data: string }): string[] =>
  Object.keys(mapa).filter((chave) => {
    const ref = referenciaDaChave(chave);
    return ref?.planoVersaoId === treino.planoVersaoId && ref.data === treino.data && mapa[chave]!.contexto?.sessaoUid === treino.sessaoUid;
  });

/** "Série 1 salva", "4 séries salvas"; só etapas de uma série ainda aberta: "Etapas da série 2 salvas". */
export function textoDasSalvas(salvas: readonly (Pick<SerieDigitada, 'chave' | 'rascunho'> & { registro: { concluida: boolean } })[]): string {
  if (salvas.length > 1) return `${salvas.length} séries salvas`;
  const numero = salvas[0]!.rascunho.contexto?.numero;
  return salvas[0]!.registro.concluida ? `Série${numero ? ` ${numero}` : ''} salva` : `Etapas da série${numero ? ` ${numero}` : ''} salvas`;
}
