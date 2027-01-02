import type { ExercicioPlano, ItemParaLigar, NomeLigado, NomeSemLigacao, ResultadoDaLigacao } from '../api/tipos';
import { plural } from './formatos';
import { chaveDeNome } from './importarTreinoDeTexto';
import type { SugestaoDaLigacao } from './sugestaoDaLigacao';

/**
 * Tela "Exercícios sem ligação" (item 52): o que entra em cada cartão, o pedido que sai e o que se conta do resultado.
 * Nada vem marcado e só a sugestão segura vira escolha pronta.
 */

/** Teto da API por chamada (`LigacaoDtos.MAXIMO_DE_ITENS`). */
export const ITENS_POR_PEDIDO = 200;

/** Para onde o nome vai: a sugestão segura ou o que a pessoa escolheu na biblioteca. */
export interface EscolhaDaLigacao {
  origem: SugestaoDaLigacao['origem'] | 'manual';
  id: string;
  nome: string;
  nota: number;
}

export interface LinhaDaLigacao extends NomeSemLigacao {
  chave: string;
  sugestao: EscolhaDaLigacao | null;
}

export type FiltroDaLigacao = 'TODOS' | 'COM' | 'SEM';

/** O nome como a API o mandou: `chaveDeNome` juntaria dois nomes que só mudam na pontuação. */
export const chaveDaLigacao = (n: { nome: string; cardio: boolean }): string => `${n.cardio ? 'c' : 'm'}:${n.nome}`;

export const linhasDaLigacao = (
  nomes: readonly NomeSemLigacao[], sugerir: (nome: string, cardio: boolean) => SugestaoDaLigacao | null,
): LinhaDaLigacao[] => nomes.map((n) => {
  const s = sugerir(n.nome, n.cardio);
  return { ...n, chave: chaveDaLigacao(n), sugestao: s?.segura ? { origem: s.origem, id: s.id, nome: s.nome, nota: s.nota } : null };
});

const combina = (busca: string, ...textos: readonly (string | undefined)[]) => {
  const termo = chaveDeNome(busca);
  return !termo || textos.some((t) => t !== undefined && chaveDeNome(t).includes(termo));
};

export const filtrarLinhas = (linhas: readonly LinhaDaLigacao[], busca: string, filtro: FiltroDaLigacao): LinhaDaLigacao[] =>
  linhas.filter((l) => (filtro === 'TODOS' || (filtro === 'COM') === (l.sugestao !== null)) && combina(busca, l.nome, l.sugestao?.nome));

export const filtrarLigados = (ligados: readonly NomeLigado[], busca: string): NomeLigado[] =>
  ligados.filter((l) => combina(busca, l.nome, l.exercicioNome));

/** Quem nenhum aluno treina fica à parte: é arrumação do modelo, não conserto do treino de alguém. */
export const separarLinhas = (linhas: readonly LinhaDaLigacao[]) => ({
  comSugestao: linhas.filter((l) => l.alunos > 0 && l.sugestao),
  semSugestao: linhas.filter((l) => l.alunos > 0 && !l.sugestao),
  soEmModelos: linhas.filter((l) => l.alunos === 0),
});

/** "3 alunos · 1 modelo". Os alunos são por nome: somar linhas contaria o mesmo aluno duas vezes. */
export const ondeEsta = ({ alunos, modelos }: { alunos: number; modelos: number }): string =>
  [alunos ? plural(alunos, 'aluno', 'alunos') : '', modelos ? plural(modelos, 'modelo', 'modelos') : ''].filter(Boolean).join(' · ');

export function porqueDaEscolha(e: EscolhaDaLigacao): string {
  if (e.origem === 'manual') return 'Escolhido por você';
  if (e.origem === 'dicionario') return 'Do Dicionário';
  const parecido = `Nome parecido · ${Math.round(e.nota * 100)}%`;
  return e.origem === 'catalogo' ? `Do catálogo padrão · ${parecido}` : parecido;
}

export const itemParaLigar = (n: { nome: string; cardio: boolean }, e: EscolhaDaLigacao): ItemParaLigar =>
  ({ nome: n.nome, cardio: n.cardio, ...(e.origem === 'catalogo' ? { catalogoId: e.id } : { exercicioId: e.id }) });

/**
 * Dois nomes ou mais que passam a ser o mesmo exercício, contando os que já estão ligados a ele. Compara pelo nome do
 * exercício: o do catálogo que já existe na biblioteca vira o mesmo, com outro id.
 */
export function nomesNoMesmoExercicio(
  marcados: readonly { nome: string; cardio: boolean; escolha: EscolhaDaLigacao }[], ligados: readonly NomeLigado[],
): { exercicio: string; nomes: string[] }[] {
  const alvos = new Map<string, { exercicio: string; nomes: Map<string, string> }>();
  const chave = (cardio: boolean, exercicio: string) => `${cardio}:${chaveDeNome(exercicio)}`;
  for (const m of marcados) {
    const k = chave(m.cardio, m.escolha.nome);
    const alvo = alvos.get(k) ?? { exercicio: m.escolha.nome, nomes: new Map<string, string>() };
    alvo.nomes.set(chaveDeNome(m.nome), m.nome);
    alvos.set(k, alvo);
  }
  for (const l of ligados) {
    const nomes = alvos.get(chave(l.cardio, l.exercicioNome))?.nomes;
    if (nomes && !nomes.has(chaveDeNome(l.nome))) nomes.set(chaveDeNome(l.nome), l.nome);
  }
  return [...alvos.values()].filter((a) => a.nomes.size > 1).map((a) => ({ exercicio: a.exercicio, nomes: [...a.nomes.values()] }));
}

/** Uma chamada por vez. Se uma falhar, as anteriores já valeram: devolve o que foi feito junto do erro. */
export async function enviarEmLotes<T, R>(itens: readonly T[], enviar: (lote: T[]) => Promise<R[]>): Promise<{ feitos: R[]; erro: unknown }> {
  const feitos: R[] = [];
  try {
    for (let i = 0; i < itens.length; i += ITENS_POR_PEDIDO) feitos.push(...await enviar(itens.slice(i, i + ITENS_POR_PEDIDO)));
  } catch (erro) {
    return { feitos, erro };
  }
  return { feitos, erro: null };
}

const MOTIVOS: Record<NonNullable<ResultadoDaLigacao['motivo']>, string> = {
  EXERCICIO_NAO_ENCONTRADO: 'o exercício saiu da biblioteca. Escolha outro.',
  TIPO_DIFERENTE: 'cardio só se liga a cardio, e musculação a musculação. Escolha outro.',
  NADA_A_LIGAR: 'já não está sem ligação. Alguém ligou antes ou o nome saiu dos treinos.',
};

export interface ResumoDaLigacao {
  ligados: ResultadoDaLigacao[];
  titulo: string;
  /** Uma frase por nome que não foi, com o que fazer; vazio = foi tudo. */
  falhas: string[];
}

export function resumoDaLigacao(feitos: readonly ResultadoDaLigacao[], pedidos: number): ResumoDaLigacao {
  const ligados = feitos.filter((r) => r.ligado);
  const fora = pedidos - ligados.length;
  const semResposta = pedidos - feitos.length;
  return {
    ligados,
    titulo: !fora ? plural(ligados.length, 'exercício ligado.', 'exercícios ligados.')
      : ligados.length ? `${plural(ligados.length, 'ligado', 'ligados')}, ${fora} não`
        : pedidos === 1 ? 'O exercício não foi ligado' : 'Nenhum exercício foi ligado',
    falhas: [
      ...feitos.filter((r) => !r.ligado).map((r) => `“${r.nome}”: ${r.motivo ? MOTIVOS[r.motivo] : 'não foi ligado. Tente de novo.'}`),
      ...(semResposta ? [`${plural(semResposta, 'nome ficou', 'nomes ficaram')} sem resposta do servidor. Confira a lista e ligue de novo.`] : []),
    ],
  };
}

/** "“Supino c/ barra”, “Remada” e mais 2": até dois nomes por extenso. */
export function nomesCitados(nomes: readonly string[]): string {
  const citados = nomes.slice(0, 2).map((n) => `“${n}”`);
  return nomes.length > 2 ? `${citados.join(', ')} e mais ${nomes.length - 2}` : citados.join(' e ');
}

/** O aviso do editor e do "Trazer pronto": quem entra sem a ligação e o que o aluno perde. Não impede nada. */
export function avisoSemLigacao(exercicios: readonly Pick<ExercicioPlano, 'nome'>[]): { titulo: string; texto: string } | null {
  if (!exercicios.length) return null;
  const um = exercicios.length === 1;
  return {
    titulo: um ? '1 exercício ainda sem ligação' : `${exercicios.length} exercícios ainda sem ligação`,
    texto: `${nomesCitados(exercicios.map((e) => e.nome.trim()))} ${um ? 'fica' : 'ficam'} sem “Trocar exercício”, sem recorde e sem gráfico.`,
  };
}
