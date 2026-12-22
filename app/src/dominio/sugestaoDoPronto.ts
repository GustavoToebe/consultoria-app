import { chaveDeNome } from './importarTreinoDeTexto';

/**
 * Sugestão da biblioteca para um termo sem vínculo do "Trazer pronto", com a nota de confiança (0 a 1). Espelha a régua da
 * importação assistida (`ConfiancaDaSugestao.java`): a partir de `NOTA_SUGESTAO_SEGURA` (0,8) a tela oferece a sugestão;
 * abaixo, diz "Sem sugestão segura" e a escolha fica com a pessoa. Nunca liga sozinha.
 */

/** Preparo ou forma, que não mudam o alimento: só desempatam. */
const PREPARO = new Set(['cozido', 'cozida', 'cru', 'crua', 'grelhado', 'grelhada', 'assado', 'assada', 'frito', 'frita', 'refogado', 'refogada', 'picado', 'picada',
  'ralado', 'ralada', 'fatiado', 'fatiada', 'fatia', 'po', 'caseiro', 'caseira', 'pronto', 'pronta', 'fresco', 'fresca', 'tipo', 'unidade', 'porcao']);
/** Aparelho e palavras que acompanham quase todo exercício: não dizem qual é, só desempatam. */
const APARELHO = new Set(['maquina', 'aparelho', 'polia', 'cabo', 'corda', 'halter', 'haltere', 'barra', 'smith', 'banco', 'livre', 'peso', 'exercicio']);
/** Dois aparelhos diferentes escritos dos dois lados nunca são a mesma coisa ("na polia" × "com halteres"). */
const BRIGAM = ['maquina', 'polia', 'halter', 'haltere', 'barra', 'smith'];
const LIGACAO = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'sem', 'e', 'em', 'no', 'na', 'a', 'o', 'ao']);

export type TipoDaBiblioteca = 'EXERCICIO' | 'ALIMENTO';

const palavrasDe = (nome: string): Set<string> => new Set(chaveDeNome(nome.replace(/\([^)]*(?:\)|$)/g, ' ')).split(' ')
  .map((p) => (p.length > 3 ? p.replace(/s$/, '') : p)).filter((p) => p && !LIGACAO.has(p)));
const sem = (palavras: ReadonlySet<string>, fora: ReadonlySet<string>) => [...palavras].filter((p) => !fora.has(p));

function notaEntre(termo: ReadonlySet<string>, candidato: ReadonlySet<string>, tipo: TipoDaBiblioteca): number {
  const neutras = tipo === 'ALIMENTO' ? PREPARO : APARELHO;
  const doTermo = sem(termo, neutras);
  const doCandidato = sem(candidato, neutras);
  if (!doTermo.length || !doCandidato.length) return 0;
  const cobertas = doTermo.filter((p) => candidato.has(p)).length;
  if (cobertas < doTermo.length) return (0.5 * cobertas) / doTermo.length;
  if (tipo === 'ALIMENTO') return segura(doTermo.length / Math.max(doTermo.length, doCandidato.length));
  const aparelhos = (p: ReadonlySet<string>) => BRIGAM.filter((a) => p.has(a));
  const briga = aparelhos(termo).length > 0 && aparelhos(candidato).length > 0 && !aparelhos(termo).some((a) => candidato.has(a));
  // shortcut: sem a tabela de movimentos do servidor, variante que o texto não diz ("curvada") já não é segura; trocar por uma rota de casamento se faltar sugestão.
  if (doCandidato.length > doTermo.length || briga) return 0.6;
  return segura([...termo].filter((p) => candidato.has(p)).length / new Set([...termo, ...candidato]).size);
}
const segura = (parecido: number) => Math.round((0.8 + 0.2 * parecido) * 100) / 100;

/** 0 a 1: quanto o nome da biblioteca (`candidato`) é o que o texto quer dizer (`termo`). */
export const notaDoNome = (termo: string, candidato: string, tipo: TipoDaBiblioteca) => notaEntre(palavrasDe(termo), palavrasDe(candidato), tipo);

export interface Sugestao<T> { item: T; nota: number }

/** Os nomes da biblioteca já em palavras e o que cada termo achou, por lista: a conferência pergunta de novo a cada toque. */
const preparadas = new WeakMap<object, { nomes: { item: { nome: string }; palavras: Set<string> }[]; achadas: Map<string, unknown> }>();

/** O nome mais parecido e a nota dele; nenhum com palavra em comum = `null`. Empate fica com o nome mais curto. */
export function sugerir<T extends { nome: string }>(termo: string, biblioteca: readonly T[], tipo: TipoDaBiblioteca): Sugestao<T> | null {
  let lista = preparadas.get(biblioteca);
  if (!lista) preparadas.set(biblioteca, (lista = { nomes: biblioteca.map((item) => ({ item, palavras: palavrasDe(item.nome) })), achadas: new Map() }));
  if (lista.achadas.has(termo)) return lista.achadas.get(termo) as Sugestao<T> | null;
  const doTermo = palavrasDe(termo);
  let melhor: Sugestao<T> | null = null;
  for (const { item: nome, palavras } of lista.nomes) {
    const item = nome as T;
    const nota = notaEntre(doTermo, palavras, tipo);
    if (nota > 0 && (!melhor || nota > melhor.nota || (nota === melhor.nota && item.nome.length < melhor.item.nome.length))) melhor = { item, nota };
  }
  lista.achadas.set(termo, melhor);
  return melhor;
}

/** O que procurar na TACO por este termo: as palavras que dizem o alimento, sem o preparo ("arroz branco cozido" → "arroz branco"). */
export function buscaDoAlimento(termo: string): string {
  const doTermo = palavrasDe(termo);
  return (sem(doTermo, PREPARO).join(' ') || [...doTermo].join(' ')).trim();
}
