import type { Configuracao, ConteudoTreino, ExercicioPlano, Serie, Sessao } from '../api/tipos';
import { DIAS_SEMANA, TIPOS_SESSAO } from './editorTreino';
import { diaDaSemanaIso, somarDias } from './formatos';
import { papelDe } from './metodologia';

/** Sessão marcada para o dia da semana (1 = segunda). Sem sessão naquele dia → `null`. */
export function sessaoDoDia(conteudo: ConteudoTreino, dia: number): Sessao | null {
  return conteudo.sessoes.find((s) => s.diaSemana === dia) ?? null;
}

/** Sessões na ordem da semana; as sem dia fixo (acessórios) vão no fim. */
export function sessoesDaSemana(conteudo: ConteudoTreino): Sessao[] {
  return [...conteudo.sessoes].sort((a, b) => (a.diaSemana ?? 99) - (b.diaSemana ?? 99));
}

export function rotuloDoDia(s: Sessao): string {
  if (s.diaSemana) return DIAS_SEMANA[s.diaSemana - 1];
  if (s.frequenciaSemanal) return `${s.frequenciaSemanal}x na semana`;
  return 'Sem dia fixo';
}

export function rotuloDoTipo(s: Sessao): string {
  return TIPOS_SESSAO.find((t) => t.valor === s.tipo)?.rotulo ?? s.tipo;
}

/**
 * A série entra na contagem "x de y séries" (D6, 02/11)? Só as de papel TRABALHO e POS_TRABALHO; aquecimento, preparação
 * e "outro" ficam de fora. O papel é do TIPO da série na metodologia (`Serie.tipo` é o código). Sem metodologia, sem tipo
 * (cardio) ou com tipo que a metodologia não conhece não há papel para excluir: a série conta, para o contador nunca
 * esconder uma série que ninguém sabe classificar.
 */
export function serieContaNaContagem(serie: Pick<Serie, 'tipo'>, metodologia?: Configuracao | null): boolean {
  const papel = papelDe(metodologia, serie.tipo);
  return papel === null || papel === 'TRABALHO' || papel === 'POS_TRABALHO';
}

/** As séries do exercício que entram na contagem (ver `serieContaNaContagem`). */
export function seriesDaContagem<S extends Pick<Serie, 'tipo'>>(e: { series: readonly S[] }, metodologia?: Configuracao | null): S[] {
  return e.series.filter((s) => serieContaNaContagem(s, metodologia));
}

/** Quantas séries de um exercício entram na contagem. */
export function totalDoExercicio(e: Pick<ExercicioPlano, 'series'>, metodologia?: Configuracao | null): number {
  return seriesDaContagem(e, metodologia).length;
}

/**
 * "x de y séries" de um exercício: a ÚNICA conta da contagem (D6). A tela do exercício, a faixa do treino, a lista do dia e
 * o "Bom trabalho" (`contagemDeSeries`) saem dela. `feita` diz se a série (pelo `uid`) está concluída na data da tela.
 */
export function contagemDoExercicio(
  e: Pick<ExercicioPlano, 'series'>,
  feita: (serieUid: string) => boolean,
  metodologia?: Configuracao | null,
): { total: number; feitas: number } {
  const contadas = seriesDaContagem(e, metodologia);
  return { total: contadas.length, feitas: contadas.filter((s) => feita(s.uid)).length };
}

/** O primeiro exercício por fazer: para onde vão o "Começar treino" do Início e o "Começar/Continuar" da lista do dia. */
export const primeiroPorFazer = <E extends Pick<ExercicioPlano, 'series'>>(exercicios: readonly E[], feita: (serieUid: string) => boolean, metodologia?: Configuracao | null): E | undefined =>
  exercicios.find((e) => !exercicioConcluido(e, feita, metodologia));

/** O exercício está concluído pela contagem da D6 (a mesma do título e da faixa). */
export function exercicioConcluido(
  e: Pick<ExercicioPlano, 'series'>,
  feita: (serieUid: string) => boolean,
  metodologia?: Configuracao | null,
): boolean {
  const { total, feitas } = contagemDoExercicio(e, feita, metodologia);
  if (total > 0) return feitas >= total;
  // So aquecimento (nada entra na contagem): concluido quando todas as series foram marcadas.
  return e.series.filter((s) => feita(s.uid)).length >= e.series.length;
}

/**
 * Total de séries da sessão para "3 de 18 séries feitas": só as de trabalho e pós-trabalho quando a metodologia é
 * informada (D6); sem ela, todas.
 */
export function totalDeSeries(s: Sessao, metodologia?: Configuracao | null): number {
  return s.exercicios.reduce((n, e) => n + totalDoExercicio(e, metodologia), 0);
}

/** Quantos dias para trás e para frente a API aceita registro (igual a `SincronizacaoService.DIAS_PARA_TRAS`). */
export const DIAS_PARA_TRAS = 60;

/**
 * O aluno pode registrar nesta data? De hoje até 60 dias para trás. Data futura não (hotfix de 17/12): a conclusão a recusa,
 * então o registro também. A API ainda aceita até +60 dias (cliente antigo); este é o limite do app.
 */
export function podeRegistrarEm(data: string, hoje: string): boolean {
  return data <= hoje && data >= somarDias(hoje, -DIAS_PARA_TRAS);
}

/**
 * Datas em que a sessão cai dentro do período do plano (chips "05/10 · 12/10 · 19/10"). Sem período,
 * duas semanas para cada lado de hoje. Com muitas datas, mostra uma janela de `max` em volta de hoje.
 */
export function datasDaSessao(s: Sessao, inicio: string | null, fim: string | null, hoje: string, max = 6): string[] {
  if (!s.diaSemana) return [];
  const de = inicio ?? somarDias(hoje, -7 - 6);
  const ate = fim ?? somarDias(hoje, 7 + 6);
  if (de > ate) return [];
  const primeira = somarDias(de, (s.diaSemana - diaDaSemanaIso(de) + 7) % 7);
  const datas: string[] = [];
  for (let d = primeira; d <= ate; d = somarDias(d, 7)) datas.push(d);
  if (datas.length <= max) return datas;
  const passadas = datas.filter((d) => d < hoje).length;
  const comeco = Math.min(Math.max(passadas - (max - 2), 0), datas.length - max);
  return datas.slice(comeco, comeco + max);
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** "Quarta · Pernas"; se o nome já começa com o dia ("Quarta - Pernas"), fica como está. Sem dia fixo, só o nome. */
export function nomeComDia(s: Pick<Sessao, 'nome' | 'diaSemana'>, separador = ' · '): string {
  if (!s.diaSemana) return s.nome;
  const dia = DIAS_SEMANA[s.diaSemana - 1];
  return semAcento(s.nome).startsWith(semAcento(dia)) ? s.nome : `${dia}${separador}${s.nome}`;
}
