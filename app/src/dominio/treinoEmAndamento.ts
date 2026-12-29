import type { ExercicioPlano, Serie, Sessao } from '../api/tipos';
import type { RegistroLocal } from '../offline/repositorioLocal';

type Registro = Pick<RegistroLocal, 'planoVersaoId' | 'sessaoUid' | 'data' | 'concluida' | 'alteradoEm'>;

/**
 * Marca do "Descartar treino em andamento" (15/12, `docs/planos/descartar-treino-em-andamento-15-12.md`): guardada no mesmo
 * depósito dos inícios (`lerIniciosDoTreino`), com o instante do descarte. O treino só volta a estar em andamento com
 * atividade depois dela (série marcada ou "Começar treino"); as séries do servidor chegam com `alteradoEm` no começo do
 * dia, então a volta da internet não o recria. As séries marcadas continuam registradas.
 */
export const chaveDoDescarteDoTreino = (planoVersaoId: string, sessaoUid: string, data: string) =>
  `descartado|${planoVersaoId}|${sessaoUid}|${data}`;

const descartadoAte = (inicios: Readonly<Record<string, string>> | undefined, versaoId: string, sessaoUid: string, data: string): string | null =>
  inicios?.[chaveDoDescarteDoTreino(versaoId, sessaoUid, data)] ?? null;

/**
 * Faixa "Treino em andamento" do Início do aluno (item 4 do `docs/planos/treino-do-aluno-lacunas-cbum.md`): a sessão do
 * plano em uso com ao menos uma série marcada hoje e ainda não concluída hoje. Desmarcar é o mesmo registro com
 * `concluida = false`, então não conta. Com duas sessões nessas condições vale a da série marcada por último.
 * Sem treino, sem registro ou sessão que saiu do plano = `null` (a faixa não aparece). Só lê o que está no aparelho.
 */
export function treinoEmAndamento({
  versaoId,
  sessoes,
  registros,
  hoje,
  concluidaHoje,
  inicios,
}: {
  versaoId: string | null;
  sessoes: readonly Sessao[];
  registros: readonly Registro[];
  hoje: string;
  /** A sessão (pelo `uid`) já foi concluída hoje nesta versão? */
  concluidaHoje: (sessaoUid: string) => boolean;
  /** Os inícios do aparelho, onde mora a marca do descarte (`chaveDoDescarteDoTreino`). */
  inicios?: Readonly<Record<string, string>>;
}): Sessao | null {
  if (!versaoId) return null;
  let escolhida: { sessao: Sessao; alteradoEm: string } | null = null;
  for (const r of registros) {
    if (!r.concluida || r.data !== hoje || r.planoVersaoId !== versaoId) continue;
    const descarte = descartadoAte(inicios, versaoId, r.sessaoUid, r.data);
    if (descarte && r.alteradoEm <= descarte) continue;
    if (escolhida && r.alteradoEm <= escolhida.alteradoEm) continue;
    const sessao = sessoes.find((s) => s.uid === r.sessaoUid);
    if (!sessao || concluidaHoje(sessao.uid)) continue;
    escolhida = { sessao, alteradoEm: r.alteradoEm };
  }
  return escolhida?.sessao ?? null;
}

/** O treino em andamento da barra (30/11): a sessão, o dia, o início gravado e a última série marcada. */
export interface TreinoIniciado {
  sessao: Sessao;
  data: string;
  /** Instante do "Começar treino" (ou da 1ª série); `null` se só há série marcada sem início (chave ligada no meio). */
  inicio: string | null;
  /** `alteradoEm` da última série marcada desse treino; `null` sem nenhuma. */
  ultimaSerieEm: string | null;
}

/** 90 minutos sem série marcada nem preenchida: o treino foi esquecido aberto ("Ainda treinando?"). */
export const ESQUECIDO_APOS_MS = 90 * 60 * 1000;

const ontem = (iso: string): string => {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(a!, m! - 1, d! - 1)).toISOString().slice(0, 10);
};

/**
 * A barra "Treino em andamento" (pedido de 30/11): um treino começado ("Começar treino" grava o início no aparelho) ou com
 * série marcada, ainda não concluído. Vale o início de hoje ou da véspera (o treino que atravessa a meia-noite) e a série
 * marcada hoje; com mais de um, o da atividade mais recente (início ou última série). Lê só o aparelho (registros e os
 * inícios do SQLite): sobrevive a fechar o app, reiniciar e ficar sem internet. `inicios` é `versao|sessao|data → instante`.
 */
export function treinoIniciado({ versaoId, sessoes, registros, inicios, hoje, concluida }: {
  versaoId: string | null;
  sessoes: readonly Sessao[];
  registros: readonly (Registro & { exercicioUid?: string })[];
  inicios: Readonly<Record<string, string>>;
  hoje: string;
  /** O treino (sessão e dia) já foi concluído nesta versão? */
  concluida: (sessaoUid: string, data: string) => boolean;
}): TreinoIniciado | null {
  if (!versaoId) return null;
  const dias = [hoje, ontem(hoje)];
  const candidatos = new Map<string, { sessaoUid: string; data: string; inicio: string | null; ultimaSerieEm: string | null }>();
  for (const [chave, instante] of Object.entries(inicios)) {
    const [v, s, d] = chave.split('|');
    if (v !== versaoId || !s || !d || !dias.includes(d)) continue;
    candidatos.set(`${s}|${d}`, { sessaoUid: s, data: d, inicio: instante, ultimaSerieEm: null });
  }
  for (const r of registros) {
    if (!r.concluida || r.planoVersaoId !== versaoId) continue;
    const k = `${r.sessaoUid}|${r.data}`;
    const c = candidatos.get(k);
    if (c) {
      if (!c.ultimaSerieEm || r.alteradoEm > c.ultimaSerieEm) c.ultimaSerieEm = r.alteradoEm;
    } else if (dias.includes(r.data)) {
      candidatos.set(k, { sessaoUid: r.sessaoUid, data: r.data, inicio: null, ultimaSerieEm: r.alteradoEm });
    }
  }
  let escolhido: (TreinoIniciado & { atividade: string }) | null = null;
  for (const c of candidatos.values()) {
    const sessao = sessoes.find((s) => s.uid === c.sessaoUid);
    if (!sessao || concluida(c.sessaoUid, c.data)) continue;
    const atividade = [c.inicio, c.ultimaSerieEm].filter((x): x is string => !!x).sort().at(-1) ?? '';
    const descarte = descartadoAte(inicios, versaoId, c.sessaoUid, c.data);
    if (descarte && atividade <= descarte) continue;
    if (escolhido && atividade <= escolhido.atividade) continue;
    escolhido = { sessao, data: c.data, inicio: c.inicio, ultimaSerieEm: c.ultimaSerieEm, atividade };
  }
  return escolhido ? { sessao: escolhido.sessao, data: escolhido.data, inicio: escolhido.inicio, ultimaSerieEm: escolhido.ultimaSerieEm } : null;
}

/** "Ainda treinando?": mais de 90 min desde a última série marcada (ou desde o início, sem série nenhuma). */
export function treinoEsquecido(t: Pick<TreinoIniciado, 'inicio' | 'ultimaSerieEm'>, agora: Date): boolean {
  const referencia = Date.parse(t.ultimaSerieEm ?? t.inicio ?? '');
  return !Number.isNaN(referencia) && agora.getTime() - referencia > ESQUECIDO_APOS_MS;
}

/**
 * Duração do treino esquecido ao concluir: do início até a última série marcada (e não até agora, que daria 9 horas).
 * `null` sem início, sem série ou com o relógio ao contrário; o servidor ainda confere 60 s a 6 h (`validarConclusao`).
 */
export function duracaoAteUltimaSerie(t: Pick<TreinoIniciado, 'inicio' | 'ultimaSerieEm'>): number | null {
  if (!t.inicio || !t.ultimaSerieEm) return null;
  const s = Math.round((Date.parse(t.ultimaSerieEm) - Date.parse(t.inicio)) / 1000);
  return Number.isNaN(s) || s < 0 ? null : s;
}

/** Série que não fica "por fazer" em branco: aquecimento e feeder (`ehSerieSomenteGuia`, dito por quem chama). */
export type SerieOpcional = (serie: Serie, exercicio: ExercicioPlano) => boolean;

/**
 * Para onde a volta ao treino leva quando o app não sabe em que exercício o aluno estava (o Android fechou o app em
 * segundo plano, ou ele recarregou): o exercício da última série marcada, se ainda tem série por fazer; senão o próximo
 * depois dele com série por fazer. Uma série esquecida lá atrás não puxa o aluno de volta ao primeiro exercício (relato
 * de aluno, 08/12). Sem série marcada, o primeiro com série por fazer; tudo feito, o primeiro; sessão sem exercício =
 * `null` (a lista do dia). Aquecimento e feeder em branco (`opcional`) não são "por fazer".
 */
export function exercicioParaVoltar(sessao: Pick<Sessao, 'exercicios'>, feita: (serieUid: string) => boolean, opcional: SerieOpcional = () => false): string | null {
  const exercicios = sessao.exercicios;
  const porFazer = (e: (typeof exercicios)[number]) => e.series.some((s) => !feita(s.uid) && !opcional(s, e));
  const ultimo = exercicios.findLastIndex((e) => e.series.some((s) => feita(s.uid)));
  const alvo = ultimo >= 0 && porFazer(exercicios[ultimo]) ? exercicios[ultimo]
    : exercicios.slice(ultimo + 1).find(porFazer) ?? exercicios.find(porFazer) ?? exercicios[0];
  return alvo?.uid ?? null;
}
