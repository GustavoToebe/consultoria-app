import type { PaginaDeTreinosConcluidos, TreinoConcluidoDaLista } from '../api/tipos';
import { dataEmBrasilia, horaEmBrasilia } from './agendaPresencial';
import { dataCurta, plural } from './formatos';
import { SO_OS_MEUS } from './painelDoInicio';
import { nomeComDia } from './semana';
import { temObservacaoDoAluno, textoDaDuracaoDoTreino, tituloDoTreino } from './treinoConcluidoNaFicha';

/**
 * Lista do quadro "Concluídos" do Início (Frente 5, `docs/planos/treinos-concluidos-10-12.md`): endereço com os filtros, a
 * consulta de `GET /treinos-concluidos` e os textos de cada linha. O período é o do cartão (os últimos 7 dias, sem outra
 * opção), então o total sem filtro é o número do cartão. Pura (sem rede nem relógio).
 */

export const TITULO_DOS_CONCLUIDOS = 'Treinos concluídos dos últimos 7 dias';
export const PERIODO_DOS_CONCLUIDOS = 'Últimos 7 dias';
export const SELO_OBSERVACAO = 'Observação';
export const VAZIO_DOS_CONCLUIDOS = 'Nenhum treino concluído nos últimos 7 dias.';
export const VAZIO_COM_FILTROS = 'Nenhum treino concluído com estes filtros nos últimos 7 dias.';

export interface FiltrosDosConcluidos {
  /** Meus/Todos do cartão (sempre explícito no endereço, como a lista de alunos). */
  meus: boolean;
  alunoId: string | null;
  tagId: string | null;
  comRecorde: boolean;
  comObservacao: boolean;
  /** Página da tela, a partir de 1 (a da API começa em 0). */
  pagina: number;
}

type Parametro = string | string[] | undefined;
const um = (v: Parametro) => (Array.isArray(v) ? v[0] : v);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id = (v: Parametro) => {
  const t = um(v)?.trim();
  return t && UUID.test(t) ? t : null;
};

/** Os filtros do endereço; o que vier fora do formato cai no padrão (nunca vai à API). */
export function lerEnderecoDosConcluidos(p: Partial<Record<'meus' | 'aluno' | 'tag' | 'recorde' | 'observacao' | 'pagina', Parametro>>): FiltrosDosConcluidos {
  const n = Number(um(p.pagina));
  return {
    meus: um(p.meus) === 'true',
    alunoId: id(p.aluno),
    tagId: id(p.tag),
    comRecorde: um(p.recorde) === '1',
    comObservacao: um(p.observacao) === '1',
    pagina: Number.isInteger(n) && n >= 1 ? n : 1,
  };
}

/** Algum filtro além do escopo e da página. */
export const filtrando = (f: FiltrosDosConcluidos) => !!(f.alunoId || f.tagId || f.comRecorde || f.comObservacao);

/** A consulta de `GET /treinos-concluidos` (sem o `?`). */
export function consultaDosConcluidos(f: FiltrosDosConcluidos, tamanho: number): string {
  const q = new URLSearchParams({ meus: String(f.meus) });
  if (f.alunoId) q.set('alunoId', f.alunoId);
  if (f.tagId) q.set('tagId', f.tagId);
  if (f.comRecorde) q.set('comRecorde', 'true');
  if (f.comObservacao) q.set('comObservacao', 'true');
  q.set('pagina', String(f.pagina - 1));
  q.set('tamanho', String(tamanho));
  return q.toString();
}

/** Linha de cima: "16 treinos concluídos" ou, filtrando, "3 de 16 treinos concluídos"; com " · Só os meus alunos" em Meus. */
export function resumoDosConcluidos(p: Pick<PaginaDeTreinosConcluidos, 'total' | 'totalDoPeriodo'>, f: FiltrosDosConcluidos): string {
  const texto = filtrando(f) ? `${p.total} de ${plural(p.totalDoPeriodo, 'treino concluído', 'treinos concluídos')}` : plural(p.totalDoPeriodo, 'treino concluído', 'treinos concluídos');
  return [texto, f.meus ? SO_OS_MEUS : null].filter(Boolean).join(' · ');
}

/** "Segunda · Costas": o nome da sessão no plano com o dia fixo dela (sem dia, só o nome; sem a versão, o nome registrado). */
export function sessaoDaLinha(t: Pick<TreinoConcluidoDaLista, 'sessao' | 'sessaoDiaSemana'>): string {
  const nome = t.sessao.sessaoNome?.trim();
  return nome ? nomeComDia({ nome, diaSemana: t.sessaoDiaSemana }) : tituloDoTreino(t.sessao);
}

/**
 * Quando terminou: "10/12 · 08:42" (início + duração, em Brasília). Não há a hora em que o aluno tocou em concluir: sem início
 * ou sem duração, só o dia do treino ("10/12").
 */
export function quandoConcluiu(t: Pick<TreinoConcluidoDaLista, 'sessao'>): { texto: string; hora: string | null } {
  const { inicioEm, duracaoSegundos, data } = t.sessao;
  const inicio = inicioEm ? Date.parse(inicioEm) : NaN;
  if (Number.isNaN(inicio) || duracaoSegundos == null) return { texto: dataCurta(data), hora: null };
  const fim = new Date(inicio + duracaoSegundos * 1000);
  const hora = horaEmBrasilia(fim);
  return { texto: `${dataCurta(dataEmBrasilia(fim))} · ${hora}`, hora };
}

/** "52 min" ou "—". */
export const duracaoDaLinha = (t: Pick<TreinoConcluidoDaLista, 'sessao'>) => textoDaDuracaoDoTreino(t.sessao) ?? '—';

/** "8 de 9 séries"; sem a versão, só as feitas ("8 séries"). */
export function seriesDaLinha(t: Pick<TreinoConcluidoDaLista, 'seriesFeitas' | 'seriesPrevistas'>): string {
  return t.seriesPrevistas == null ? plural(t.seriesFeitas, 'série', 'séries') : `${t.seriesFeitas} de ${plural(t.seriesPrevistas, 'série', 'séries')}`;
}

/** Selo de recorde: "1 recorde", "3 recordes"; nulo sem recorde. */
export const seloDeRecorde = (t: Pick<TreinoConcluidoDaLista, 'recordes'>) =>
  t.recordes.length ? plural(t.recordes.length, 'recorde', 'recordes') : null;

/** Selo "Observação" da linha (D15): a nota que a API marcou (`comObservacao`) ou o comentário geral (`temObservacaoDoAluno`). */
export const temObservacaoNaLinha = (t: Pick<TreinoConcluidoDaLista, 'comObservacao' | 'sessao'>) => t.comObservacao || temObservacaoDoAluno(t.sessao);

/** Nome acessível da linha inteira (o leitor de tela lê tudo de uma vez e sabe que abre o registro). */
export function faladoDaLinha(t: TreinoConcluidoDaLista): string {
  const quando = quandoConcluiu(t);
  const duracao = textoDaDuracaoDoTreino(t.sessao);
  const partes = [
    t.aluno.nome,
    sessaoDaLinha(t),
    `concluído em ${quando.texto.replace(' · ', ' às ')}`,
    duracao ? `duração ${duracao}` : null,
    seriesDaLinha(t),
    seloDeRecorde(t),
    temObservacaoNaLinha(t) ? 'com observação' : null,
  ];
  return `${partes.filter(Boolean).join(', ')}. Abrir o registro`;
}

/** Séries completas (verde, ✓) ou não (âmbar); sem a versão (sem o previsto), nula: o texto fica neutro (11/12). */
export function situacaoDasSeries(t: Pick<TreinoConcluidoDaLista, 'seriesFeitas' | 'seriesPrevistas'>): 'completas' | 'incompletas' | null {
  if (t.seriesPrevistas == null) return null;
  return t.seriesFeitas >= t.seriesPrevistas ? 'completas' : 'incompletas';
}

/** A situação do resultado no chip do registro: "Fiz tudo" verde, "Fiz em parte" âmbar; sem resultado, nula (o chip some). */
export function tomDoResultado(resultado: TreinoConcluidoDaLista['sessao']['resultado']): 'sucesso' | 'atencao' | null {
  return resultado === 'COMPLETA' ? 'sucesso' : resultado === 'PARCIAL' ? 'atencao' : null;
}

/**
 * A barrinha do esforço (0 a 10) em 10 segmentos, do verde ao vermelho: os segmentos até o esforço vêm na cor da posição
 * (1 a 4 verde, 5 a 7 âmbar, 8 a 10 vermelho) e os outros apagados (`null`). Esforço fora de 0 a 10 ou ausente: nula (só "—").
 */
export function segmentosDoEsforco(esforco: number | null | undefined): ('sucesso' | 'atencao' | 'perigo' | null)[] | null {
  if (typeof esforco !== 'number' || !Number.isInteger(esforco) || esforco < 0 || esforco > 10) return null;
  return Array.from({ length: 10 }, (_, i) => (i >= esforco ? null : i < 4 ? 'sucesso' : i < 7 ? 'atencao' : 'perigo'));
}

/** Chip do topo do registro: "1 nota do aluno", "2 notas do aluno"; sem nota, nulo. */
export const textoDasNotasDoAluno = (n: number) => (n > 0 ? `${n} ${n === 1 ? 'nota' : 'notas'} do aluno` : null);

/** Identidade da linha (a sessão sem `id` ainda não subiu: aluno, dia e sessão do plano). */
export const chaveDaLinha = (t: Pick<TreinoConcluidoDaLista, 'aluno' | 'sessao'>) => t.sessao.id ?? `${t.aluno.id}:${t.sessao.data}:${t.sessao.sessaoUid}`;

/** O número do quadro "Séries" do registro aberto (o rótulo já diz "Séries"): "18 de 18"; sem o previsto, só as feitas. */
export const seriesDoQuadro = (t: Pick<TreinoConcluidoDaLista, 'seriesFeitas' | 'seriesPrevistas'>) =>
  t.seriesPrevistas == null ? String(t.seriesFeitas) : `${t.seriesFeitas} de ${t.seriesPrevistas}`;
