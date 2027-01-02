import type { PropostaDoPlano } from '../api/leituras';
import type { Configuracao, Sessao } from '../api/tipos';
import { comModalidade, comUidsNovos, LIMITE_SERIES, normalizarTreino } from './editorTreino';
import { chaveDeNome, descreverSeries, type ExercicioDaBibliotecaParaTexto, lerTreinoDeTexto, type LeituraDoTexto } from './importarTreinoDeTexto';
import type { Dicionario } from './dicionarioDoColar';
import { nomeDaCombinacao } from './metodologia';
import { todasAsSessoes } from './semanasDoTreino';
import type { GrupoDaConferencia } from './trazerPronto';

/** Treino lido (texto ou arquivo) na conferência do "Trazer pronto": nada disto está no plano ainda. */
export interface TreinoLido {
  sessoes: Sessao[];
  /** O nome de cada exercício (pelo uid) como veio no texto. */
  termos: Record<string, string>;
  avisos: string[];
  ignoradas: string[];
  /** Exercícios que a pessoa mandou ignorar. */
  ignorados: string[];
  /** Exercícios que a pessoa escreveu para usar só neste treino, fora da biblioteca de propósito. */
  soAqui: string[];
  /** A IA leu (a origem mostrada em cada item). */
  comIa?: boolean;
}

export function treinoDoTexto(l: LeituraDoTexto, unica: boolean): TreinoLido {
  return soUmDia({
    sessoes: l.sessoes, avisos: l.avisos, ignoradas: l.ignoradas, ignorados: [], soAqui: [],
    termos: Object.fromEntries(l.divisoes.flatMap((d) => d.itens.map((i) => [i.plano.uid, i.digitado]))),
  }, unica);
}

/** O do arquivo: a API já ligou o que achou; o resto tenta o dicionário e o nome (`achar`), como no texto. */
export function treinoDoArquivoLido(sessoes: Sessao[], avisos: string[], unica: boolean, achar: (nome: string, cardio: boolean) => ExercicioDaBibliotecaParaTexto | null): TreinoLido {
  const comExercicio = sessoes.filter((s) => s.exercicios.length > 0);
  const lido = soUmDia({
    sessoes: comExercicio, avisos, ignoradas: [], ignorados: [], soAqui: [],
    termos: Object.fromEntries(comExercicio.flatMap((s) => s.exercicios.map((e) => [e.uid, e.nome]))),
  }, unica);
  return mudarExercicios(lido, (e) => {
    const ex = e.exercicioId ? null : achar(e.nome, e.modalidade === 'CARDIO');
    return ex ? comExercicioDaBiblioteca(e, ex) : e;
  });
}

function soUmDia(l: TreinoLido, unica: boolean): TreinoLido {
  const sobram = unica ? l.sessoes.length - 1 : 0;
  if (sobram <= 0) return l;
  const aviso = `Dia de treino tem uma sessão só: ${sobram === 1 ? 'a outra sessão ficou' : `as outras ${sobram} sessões ficaram`} de fora.`;
  return { ...l, sessoes: l.sessoes.slice(0, 1), avisos: [aviso, ...l.avisos] };
}

export const FORA_DA_BIBLIOTECA = 'Fora da biblioteca';

export const conferirTreino = (l: TreinoLido, config: Configuracao): GrupoDaConferencia[] => l.sessoes.map((s) => ({
  uid: s.uid,
  titulo: s.nome,
  itens: s.exercicios.map((e) => {
    // O conjugado vem escrito em cada exercício dele ("Superset · 3×8"): a conferência não desenha o grupo.
    // Com o par ignorado o grupo se desfaz (`sessoesConferidas`), então o nome não aparece.
    const juntos = s.exercicios.filter((o) => o.grupoUid === e.grupoUid && !l.ignorados.includes(o.uid)).length;
    const grupo = juntos > 1 ? s.grupos.find((g) => g.uid === e.grupoUid) : undefined;
    return {
      uid: e.uid,
      nome: e.nome,
      termo: l.termos[e.uid] ?? e.nome,
      detalhe: [grupo ? nomeDaCombinacao(config, grupo.tecnica) : null, e.series.length ? descreverSeries(e.series, config) : null, e.observacao].filter(Boolean).join(' · ') || null,
      vinculado: !!e.exercicioId,
      duvidas: [...(e.exercicioId || l.soAqui.includes(e.uid) ? [] : [FORA_DA_BIBLIOTECA]), ...(e.series.length ? [] : ['Sem séries'])],
    };
  }),
}));

const mudarExercicios = (l: TreinoLido, fn: (e: Sessao['exercicios'][number]) => Sessao['exercicios'][number]): TreinoLido =>
  ({ ...l, sessoes: l.sessoes.map((s) => ({ ...s, exercicios: s.exercicios.map(fn) })) });

const comExercicioDaBiblioteca = (e: Sessao['exercicios'][number], ex: ExercicioDaBibliotecaParaTexto) =>
  comModalidade({ ...e, exercicioId: ex.id, nome: ex.nome, videoUrl: ex.videoUrl }, ex.modalidade);

/** Liga ao exercício da biblioteca todas as ocorrências do mesmo nome no texto (as já ligadas a outro não mudam, salvo a `uid`). */
export function ligarExercicio(l: TreinoLido, uid: string, ex: ExercicioDaBibliotecaParaTexto): TreinoLido {
  const chave = chaveDeNome(l.termos[uid] ?? '');
  return mudarExercicios(l, (e) => (e.uid === uid || (!e.exercicioId && chave && chaveDeNome(l.termos[e.uid] ?? '') === chave)
    ? comExercicioDaBiblioteca(e, ex) : e));
}

/** O exercício escrito na conferência para usar só neste treino, sem ligar à biblioteca. */
export const usarSoAqui = (l: TreinoLido, uid: string, ex: Pick<ExercicioDaBibliotecaParaTexto, 'nome'> & Partial<Pick<ExercicioDaBibliotecaParaTexto, 'videoUrl' | 'modalidade'>>): TreinoLido => ({
  ...mudarExercicios(l, (e) => (e.uid === uid ? comModalidade({ ...e, exercicioId: null, nome: ex.nome, videoUrl: ex.videoUrl ?? null }, ex.modalidade ?? e.modalidade) : e)),
  soAqui: [...l.soAqui, uid],
});

/** "3x8 a 10 - WS" (ou "20 min" no cardio) lido como no texto colado; `null` quando não dá para entender. */
export function seriesDoTexto(texto: string, config: Configuracao, cardio: boolean) {
  const t = texto.replace(/\s*[\r\n]+\s*/g, '\n').trim();
  if (!t) return null;
  const lido = lerTreinoDeTexto(cardio ? `Cardio ${t}` : `Exercício conferido\n${t}`, config, []);
  const series = lido.sessoes[0]?.exercicios[0]?.series ?? [];
  return lido.resumo.exercicios === 1 && series.length > 0 && series.length <= LIMITE_SERIES ? series : null;
}

export const trocarSeries = (l: TreinoLido, uid: string, series: Sessao['exercicios'][number]['series']): TreinoLido =>
  mudarExercicios(l, (e) => (e.uid === uid ? { ...e, series } : e));

/** As sessões que entram no editor: sem os ignorados, sem sessão vazia e sem grupo (bi-set...) que ficou com um exercício só. */
export function sessoesConferidas(l: TreinoLido): Sessao[] {
  const fora = new Set(l.ignorados);
  return l.sessoes.map((s) => {
    const exercicios = s.exercicios.filter((e) => !fora.has(e.uid));
    if (exercicios.length === s.exercicios.length) return s;
    const inteiros = new Set(s.grupos.filter((g) => exercicios.filter((e) => e.grupoUid === g.uid).length > 1).map((g) => g.uid));
    return { ...s, grupos: s.grupos.filter((g) => inteiros.has(g.uid)), exercicios: exercicios.map((e) => (e.grupoUid && !inteiros.has(e.grupoUid) ? { ...e, grupoUid: null } : e)) };
  }).filter((s) => s.exercicios.length > 0);
}

/** A proposta da leitura única: o que o servidor leu (IA ou formato conhecido) ou, sem isso, o texto dela pelo leitor do app. */
export function treinoDaProposta(p: PropostaDoPlano, { config, biblioteca, dicionario, unica, achar }: {
  config: Configuracao;
  biblioteca: readonly ExercicioDaBibliotecaParaTexto[];
  dicionario: Dicionario<ExercicioDaBibliotecaParaTexto>;
  unica: boolean;
  achar: (nome: string, cardio: boolean) => ExercicioDaBibliotecaParaTexto | null;
}): TreinoLido {
  const lido = p.treino
    ? treinoDoArquivoLido(todasAsSessoes(comUidsNovos(normalizarTreino(p.treino))), p.avisos, unica, achar)
    : treinoDoTexto(lerTreinoDeTexto(p.texto ?? '', config, biblioteca, dicionario), unica);
  return { ...lido, avisos: p.treino ? lido.avisos : [...p.avisos, ...lido.avisos], comIa: p.lidoComIa };
}
