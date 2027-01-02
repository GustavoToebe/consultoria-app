// Migração de fichas (E3 3A): o que trazer, o que falta em cada ficha, ligação da anamnese e onde a revisão parou.
// Regra pura: nada aqui completa carga, repetição ou resposta que o documento não trouxe.
import type {
  AvaliacaoLida,
  DecisaoImportacao,
  DuvidaImportacao,
  GrupoImportavel,
  MapeamentoDaAnamnese,
  ParteDaImportacao,
  PerguntaDaAnamnese,
  RevisaoSalva,
} from '../servicos/importacaoAssistida';
import { MEDIDAS } from './avaliacaoFisica';
import { plural } from './formatos';
import { semAcento } from './telas';

export const PARTES: readonly { valor: ParteDaImportacao; rotulo: string }[] = [
  { valor: 'TREINO', rotulo: 'Treinos' },
  { valor: 'DIETA', rotulo: 'Dietas' },
  { valor: 'AVALIACOES', rotulo: 'Peso e avaliações' },
];

export const TODAS_AS_PARTES: ParteDaImportacao[] = PARTES.map((p) => p.valor);

/** O "O que trazer" da entrada. `alunos` = a ficha inteira. */
export type Trazer = 'alunos' | 'treinos' | 'avaliacoes';

export function partesIniciais(trazer: string | null | undefined): ParteDaImportacao[] {
  if (trazer === 'treinos') return ['TREINO'];
  if (trazer === 'avaliacoes') return ['AVALIACOES'];
  return [...TODAS_AS_PARTES];
}

/** O grupo só com o que vai ser gravado: o que se vê na conferência é o que entra. */
export function comPartes(g: GrupoImportavel, partes: readonly ParteDaImportacao[]): GrupoImportavel {
  const avaliacoes = partes.includes('AVALIACOES');
  return {
    ...g,
    treino: partes.includes('TREINO') ? g.treino : null,
    dieta: partes.includes('DIETA') ? g.dieta : null,
    pesos: avaliacoes ? g.pesos : [],
    avaliacoes: avaliacoes ? g.avaliacoes : [],
  };
}

const nomeDoExercicio = (e: any): string => String(e?.nome ?? '').trim();

/** "Supino, Remada e mais 2". */
const lista = (nomes: string[]): string => {
  const unicos = [...new Set(nomes)];
  const vistos = unicos.slice(0, 3).join(', ');
  return unicos.length > 3 ? `${vistos} e mais ${unicos.length - 3}` : vistos;
};

export interface SemLigacaoNaGravacao { titulo: string; texto: string; podeLigarAgora: boolean }

/**
 * Antes de gravar: os exercícios dos alunos marcados que entram sem ligação com a biblioteca, um por nome. Conta pelo treino
 * lido, não pelas dúvidas: "manter como está" resolve o termo e continua sem ligação. `podeLigarAgora` = algum deles tem termo
 * na etapa 3; o que não tem só se liga depois, na Biblioteca.
 */
export function semLigacaoNaGravacao(
  grupos: readonly GrupoImportavel[], marcados: ReadonlySet<string>, duvidas: readonly DuvidaImportacao[], decisoes: readonly DecisaoImportacao[] = [],
): SemLigacaoNaGravacao | null {
  const ligadas = new Set(decisoes.filter((d) => d.ativa && d.referenciaId).flatMap((d) => d.ocorrenciaIds));
  const soltos: any[] = grupos.filter((g) => marcados.has(g.id))
    .flatMap((g) => (g.treino?.sessoes ?? []).flatMap((s: any) => s?.exercicios ?? []))
    .filter((e: any) => !e?.exercicioId && !ligadas.has(e?.uid) && nomeDoExercicio(e));
  const quantos = new Set(soltos.map((e) => semAcento(nomeDoExercicio(e)))).size;
  if (!quantos) return null;
  const comTermo = new Set(duvidas.filter((d) => d.tipo.startsWith('EXERCICIO')).flatMap((d) => d.ocorrenciaIds ?? []));
  const podeLigarAgora = soltos.some((e) => comTermo.has(e.uid));
  return {
    titulo: quantos === 1 ? '1 exercício vai entrar sem ligação' : `${quantos} exercícios vão entrar sem ligação`,
    texto: `O aluno fica sem “Trocar exercício”, recorde e gráfico ${quantos === 1 ? 'nele' : 'neles'}. ${podeLigarAgora ? 'Ligue agora ou depois' : 'Ligue depois'}, em Biblioteca › Exercícios.`,
    podeLigarAgora,
  };
}

/**
 * O que o treinador precisa saber antes de gravar: exercício sem correspondência na biblioteca (dúvida ainda sem
 * resposta com vínculo) e série que o documento deixou sem informação. Só aponta; nunca preenche.
 */
export function sinaisDoGrupo(g: GrupoImportavel, duvidas: readonly DuvidaImportacao[], decisoes: readonly DecisaoImportacao[] = []): string[] {
  const exercicios: any[] = (g.treino?.sessoes ?? []).flatMap((s: any) => s?.exercicios ?? []);
  if (!exercicios.length) return [];
  const ligadas = new Set(decisoes.filter((d) => d.ativa && d.referenciaId).flatMap((d) => d.ocorrenciaIds));
  const soltas = new Set(
    duvidas.filter((d) => d.tipo.startsWith('EXERCICIO')).flatMap((d) => d.ocorrenciaIds ?? []).filter((id) => !ligadas.has(id))
  );
  const semPar = exercicios.filter((e) => !e?.exercicioId && soltas.has(e?.uid)).map(nomeDoExercicio);
  const semSerie = exercicios.filter((e) => !e?.series?.length).map(nomeDoExercicio);
  // Cardio e isometria não têm repetição por natureza.
  const semReps = exercicios
    .filter((e) => !e?.isometriaSegundos && (e?.series ?? []).some((s: any) => !s?.amrap && !s?.cardio && s?.repsMin == null && s?.repsMax == null))
    .map(nomeDoExercicio);
  return [
    ...(semPar.length ? [`Sem correspondência na biblioteca: ${lista(semPar)}.`] : []),
    ...(semSerie.length ? [`Sem séries no documento: ${lista(semSerie)}.`] : []),
    ...(semReps.length ? [`Série sem repetições no documento: ${lista(semReps)}.`] : []),
  ];
}

const data = (iso: string | null | undefined): string => (iso ? iso.split('-').reverse().join('/') : 'sem data');

/** Uma linha por data: "02/03/2026: Cintura 80 cm · Quadril 98 cm". */
export function linhaDaAvaliacao(a: AvaliacaoLida): string {
  const medidas = MEDIDAS.filter((m) => a.medidas?.[m.campo] != null).map((m) => `${m.rotulo} ${String(a.medidas[m.campo]).replace('.', ',')} cm`);
  return `${data(a.data)}: ${medidas.length ? medidas.join(' · ') : '—'}${a.observacao ? ` · ${a.observacao}` : ''}`;
}

/** As linhas em volta do trecho no texto de origem, com a que casa marcada; sem casar, o começo do texto. */
export function linhasEmVolta(texto: string, trecho: string, volta = 3): { linhas: string[]; marcada: number } {
  const linhas = texto.split(/\r?\n/);
  const alvo = semAcento(trecho.trim()).toLowerCase();
  const achou = alvo ? linhas.findIndex((l) => semAcento(l).toLowerCase().includes(alvo)) : -1;
  if (achou < 0) return { linhas: linhas.slice(0, volta * 2 + 1), marcada: -1 };
  const inicio = Math.max(0, achou - volta);
  return { linhas: linhas.slice(inicio, achou + volta + 1), marcada: achou - inicio };
}

/** As perguntas escritas nos documentos das fichas que vão ser gravadas, sem repetir. */
export function perguntasDosDocumentos(grupos: readonly GrupoImportavel[]): string[] {
  return [...new Set(grupos.flatMap((g) => (g.anamnese ?? []).map((r) => r.pergunta)))];
}

const simples = (t: string): string => semAcento(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Sugestão só quando o enunciado é o mesmo (sem caixa, acento e pontuação); o treinador confirma. */
export function sugestaoDeLigacao(documento: readonly string[], perguntas: readonly PerguntaDaAnamnese[]): Record<string, string> {
  const usadas = new Set<string>();
  const ligacao: Record<string, string> = {};
  for (const texto of documento) {
    const par = perguntas.find((p) => !usadas.has(p.id) && simples(p.rotulo) === simples(texto));
    if (par) {
      usadas.add(par.id);
      ligacao[texto] = par.id;
    }
  }
  return ligacao;
}

/** O que vai na confirmação: só com o questionário e a ligação conferidos pelo treinador e alguma pergunta ligada. */
export function mapeamentoParaGravar(
  questionarioId: string | null,
  ligacao: Record<string, string>,
  documento: readonly string[],
  conferida: boolean
): MapeamentoDaAnamnese | null {
  const perguntas = Object.fromEntries(documento.filter((t) => ligacao[t]).map((t) => [t, ligacao[t]]));
  return conferida && questionarioId && Object.keys(perguntas).length ? { questionarioId, perguntas } : null;
}

export interface RevisaoRestaurada {
  conferidos: Set<string>;
  selecionados: Set<string> | null;
  partes: ParteDaImportacao[] | null;
  anamnese: MapeamentoDaAnamnese | null;
}

/** Onde o treinador parou, só com o que ainda existe na sessão. */
export function restaurarRevisao(salva: RevisaoSalva | null | undefined, grupos: readonly GrupoImportavel[]): RevisaoRestaurada {
  const existe = new Set(grupos.map((g) => g.id));
  const vivos = (ids: string[] | null | undefined) => (ids ?? []).filter((id) => existe.has(id));
  return {
    conferidos: new Set(vivos(salva?.conferidos)),
    selecionados: salva?.selecionados ? new Set(vivos(salva.selecionados)) : null,
    partes: salva?.partes ? [...salva.partes] : null,
    anamnese: salva?.anamnese ?? null,
  };
}

/** Quem ganhou página (leitura nova ou junção) precisa ser conferido de novo. */
export function gruposQueGanharamPagina(antes: readonly GrupoImportavel[], depois: readonly GrupoImportavel[]): string[] {
  const paginas = new Map(antes.map((g) => [g.id, g.paginas?.length ?? 0]));
  return depois.filter((g) => (g.paginas?.length ?? 0) > (paginas.get(g.id) ?? Infinity)).map((g) => g.id);
}

export function revisaoParaSalvar(
  conferidos: ReadonlySet<string>,
  selecionados: ReadonlySet<string> | null,
  partes: readonly ParteDaImportacao[],
  anamnese: MapeamentoDaAnamnese | null
): RevisaoSalva {
  return { conferidos: [...conferidos].sort(), selecionados: selecionados ? [...selecionados].sort() : null, partes: [...partes], anamnese };
}

/** "3 páginas" do cartão do aluno. */
export const paginasDoGrupo = (g: GrupoImportavel): string | null => ((g.paginas?.length ?? 0) > 1 ? plural(g.paginas!.length, 'página', 'páginas') : null);
