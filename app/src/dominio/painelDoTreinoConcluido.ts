import type { ComparacaoDoTreino, SerieFeita, SessaoConcluidaDoServidor, UltimaCarga } from '../api/tipos';
import { dataEmBrasilia } from './agendaPresencial';
import { textoDoRegistro } from './cargaEmPlacas';
import { ROTULO_DO_RESULTADO } from './conclusaoNaTela';
import { dataRelativa, dataSemAnoCorrente } from './datasRelativas';
import { textoDaSerieFeita, textoDoInicio, type ExercicioDoTreino } from './treinoConcluidoNaFicha';
import type { UnidadeDeCarga } from './unidadeDeCarga';

/**
 * "Treinos concluídos" da ficha e o painel "Ver treino" (22/12): os textos e a escolha do que aparece. Pura (sem rede nem relógio).
 * Se o aluno fala de dor quem decide é o servidor (`DorNaNota`, a lista das "Notas para ver"): aqui não há segunda lista de palavras.
 */

type Sessao = SessaoConcluidaDoServidor;

/** O aluno fala de dor no comentário ou na nota de um exercício: selo "Dor" e fora do "Marcar todos". */
export const falaDeDor = (s: Pick<Sessao, 'comentarioComDor' | 'notaComDor'>): boolean => !!s.comentarioComDor || !!s.notaComDor;

/** "Fiz tudo" (verde) ou "Em parte · 3 de 21 séries" (âmbar suave; sem o previsto, só "Em parte"); sem resultado, nulo. */
export function seloDoResultado(s: Pick<Sessao, 'resultado' | 'seriesFeitas' | 'seriesPrevistas'>): { texto: string; tipo: 'sucesso' | 'atencao' } | null {
  if (s.resultado === 'COMPLETA') return { texto: ROTULO_DO_RESULTADO.COMPLETA, tipo: 'sucesso' };
  if (s.resultado !== 'PARCIAL') return null;
  const contagem = s.seriesFeitas != null && s.seriesPrevistas ? ` · ${s.seriesFeitas} de ${s.seriesPrevistas} ${s.seriesPrevistas === 1 ? 'série' : 'séries'}` : '';
  return { texto: `Em parte${contagem}`, tipo: 'atencao' };
}

/** "ontem, 21/12 · 21:03"; passada uma semana a data já é a própria ("05/12 · 21:03"); sem início, só o dia. */
export function quandoFoi(s: Pick<Sessao, 'data' | 'inicioEm'>, hoje: string): string {
  const relativa = dataRelativa(s.data, hoje);
  const data = dataSemAnoCorrente(s.data, hoje);
  return [relativa === data ? data : `${relativa}, ${data}`, textoDoInicio(s)].filter(Boolean).join(' · ');
}

/** "Visto por Saraiva · hoje"; sem o nome (quem viu saiu da equipe), "Visto · hoje". */
export const rotuloDoVisto = (nome: string | null | undefined, vistoEm: string, hoje: string): string =>
  `${nome ? `Visto por ${nome}` : 'Visto'} · ${dataRelativa(dataEmBrasilia(vistoEm), hoje)}`;

/** Os treinos sem "Visto" e, deles, os que o "Marcar todos" leva: os que falam de dor só saem um por um. */
export function treinosParaVer<S extends Sessao>(lista: readonly S[]): { paraVer: S[]; marcaveis: S[] } {
  const paraVer = lista.filter((s) => !s.vistoEm);
  return { paraVer, marcaveis: paraVer.filter((s) => !falaDeDor(s)) };
}

/** O aviso depois de marcar todos: "3 treinos marcados como vistos. 1 com dor continua para ver." */
export function textoDosMarcados(marcados: number, comDor: number): string {
  const feito = marcados === 0 ? 'Nenhum treino marcado.' : marcados === 1 ? '1 treino marcado como visto.' : `${marcados} treinos marcados como vistos.`;
  return comDor ? `${feito} ${comDor === 1 ? '1 com dor continua' : `${comDor} com dor continuam`} para ver.` : feito;
}

export interface GrupoDeSeries { chave: string; /** "Working 3×"; uma só, "Working". */ tipo: string; /** "35 kg × 12". */ valor: string }

/** Séries iguais seguidas (mesmo tipo, carga e repetições) viram uma linha; a diferente abre outra, na ordem em que foram feitas. */
export function gruposDeSeries(series: readonly SerieFeita[], unidade: UnidadeDeCarga): GrupoDeSeries[] {
  const grupos: { chave: string; tipo: string; valor: string; vezes: number }[] = [];
  for (const s of series) {
    // `textoDaSerieFeita` começa sempre pelo tipo: o resto é o valor.
    const tipo = s.tipo?.trim() || 'Série';
    const valor = textoDaSerieFeita(s, unidade).slice(tipo.length + 1);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.tipo === tipo && ultimo.valor === valor) ultimo.vezes++;
    else grupos.push({ chave: `${grupos.length}`, tipo, valor, vezes: 1 });
  }
  return grupos.map(({ vezes, ...g }) => ({ ...g, tipo: vezes > 1 ? `${g.tipo} ${vezes}×` : g.tipo }));
}

/** "antes: 32,5 kg × 12" (a última carga de trabalho do mesmo exercício); sem carga anterior, nulo. */
export function textoDoAnterior(a: UltimaCarga | undefined, unidade: UnidadeDeCarga): string | null {
  if (a?.carga == null) return null;
  return `antes: ${textoDoRegistro(a, unidade, 'treinador')}${a.repeticoes != null ? ` × ${a.repeticoes}` : ''}`;
}

export interface ExercicioDoPainel extends ExercicioDoTreino {
  /** O que o aluno fez no lugar ("Elevação na máquina"); nulo = fez o do plano. */
  trocouPor: string | null;
  /** Por que não há série: "Não fez" ou "Sem registro"; nulo = tem série. */
  semSerie: string | null;
  anterior?: UltimaCarga;
  recorde: boolean;
}

export const NAO_FEZ = 'Não fez';
export const SEM_REGISTRO = 'Sem registro';

/**
 * Os exercícios do painel: todos os do plano, na ordem dele, com as séries marcadas, a nota, a troca, a carga anterior e o recorde. "Não
 * fez" só quando o aluno disse que fez em parte e o exercício pede marcação; senão a falta de série é "Sem registro" (o app não
 * contradiz o "Fiz tudo"). O que foi registrado e não está na versão entra no fim. Sem o plano, só os registrados.
 */
export function exerciciosDoPainel(
  registrados: readonly ExercicioDoTreino[], comparacao: ComparacaoDoTreino | undefined, resultado: Sessao['resultado'],
): ExercicioDoPainel[] {
  const montar = (e: ExercicioDoTreino, trocouPor: string | null, pedeRegistro: boolean): ExercicioDoPainel => {
    const series = e.series.filter((s) => s.concluida);
    return {
      ...e, series, trocouPor,
      semSerie: series.length ? null : pedeRegistro && resultado === 'PARCIAL' ? NAO_FEZ : SEM_REGISTRO,
      anterior: comparacao?.anteriores[e.chave],
      recorde: !!comparacao?.recordes.includes(e.chave),
    };
  };
  const plano = comparacao?.plano ?? [];
  const doPlano = plano.map((p) => {
    const r = registrados.find((e) => e.chave === p.exercicioUid);
    const trocou = !!r?.feito && !!p.exercicioId && r.exercicioId !== p.exercicioId && r.series.some((s) => s.concluida);
    return montar({ chave: p.exercicioUid, exercicioId: r?.exercicioId ?? p.exercicioId, nome: p.nome, series: r?.series ?? [], nota: r?.nota ?? null }, trocou ? r!.feito! : null, p.pedeRegistro);
  });
  const uids = new Set(plano.map((p) => p.exercicioUid));
  return [...doPlano, ...registrados.filter((e) => !uids.has(e.chave)).map((e) => montar(e, null, true))];
}
