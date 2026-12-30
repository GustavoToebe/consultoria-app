import type { Aprendizado } from '../api/posts';
import type { ComoEuTrabalho } from '../api/tipos';
import { combinadosDaSecao, linhasDoTexto, TEXTO_MAXIMO_DO_COMBINADO } from './comoEuTrabalho';
import { inteiroComMilhar } from './formatos';

/**
 * "Ensinar com os seus posts" (parte 8 de `docs/planos/posts-materiais-e-estilos.md`). A IA devolve quatro listas; o que a pessoa
 * confirma vira a seção `POSTS` do "Como eu trabalho", uma linha por item, com o rótulo que diz de que grupo é. Os rótulos e os
 * limites espelham `api/.../posts/AprendizadoService`.
 */
export const MINIMO_DE_POSTS = 5;
export const MAXIMO_DE_POSTS = 20;
export const LEGENDA_MAXIMA = 2200;
/**
 * O teto de cada print já convertido no aparelho (`prepararFoto`, `bytesMaximo`): o proxy corta o envio em 6 MiB, divididos
 * entre os prints, e um print sozinho não passa de 900 KB.
 */
export const bytesPorPrint = (prints: number): number => Math.min(900 * 1024, Math.floor((5.5 * 1024 * 1024) / Math.max(1, prints)));

export type GrupoDoAprendizado = 'jeitoDeFalar' | 'assuntos' | 'formatos' | 'evitar';
export type GruposDoAprendizado = Pick<Aprendizado, GrupoDoAprendizado>;

export const GRUPOS_DO_APRENDIZADO: ReadonlyArray<{ grupo: GrupoDoAprendizado; titulo: string; rotulo: string }> = [
  { grupo: 'jeitoDeFalar', titulo: 'Jeito de falar', rotulo: 'Jeito: ' },
  { grupo: 'assuntos', titulo: 'Assuntos que mais aparecem', rotulo: 'Assunto frequente: ' },
  { grupo: 'formatos', titulo: 'Formato que mais usa', rotulo: 'Formato mais usado: ' },
  { grupo: 'evitar', titulo: 'O que evitar', rotulo: 'Evitar: ' },
];

/** Quantos caracteres cabem num item do grupo (a linha guardada leva o rótulo). */
export const caberNoItem = (grupo: GrupoDoAprendizado): number =>
  TEXTO_MAXIMO_DO_COMBINADO - GRUPOS_DO_APRENDIZADO.find((g) => g.grupo === grupo)!.rotulo.length;

export const legendasEscritas = (legendas: readonly string[]): string[] => legendas.map((l) => l.trim()).filter(Boolean);
export const caracteresDasLegendas = (legendas: readonly string[]): number => legendasEscritas(legendas).reduce((n, l) => n + l.length, 0);

/** Por que ainda não dá para ler; nulo = dá. */
export function erroDoEnvio(legendas: readonly string[], prints: number): string | null {
  const escritas = legendasEscritas(legendas);
  const total = escritas.length + prints;
  if (total < MINIMO_DE_POSTS) return `Envie pelo menos ${MINIMO_DE_POSTS} posts (há ${total}).`;
  if (total > MAXIMO_DE_POSTS) return `Envie no máximo ${MAXIMO_DE_POSTS} posts (há ${total}).`;
  // O número é o do campo na tela, que conta também os vazios.
  const longa = legendas.findIndex((l) => l.trim().length > LEGENDA_MAXIMA);
  return longa < 0 ? null : `A legenda ${longa + 1} passa de ${LEGENDA_MAXIMA} caracteres.`;
}

/** O erro embaixo do campo: quem cola tudo de uma vez descobre ali que é uma legenda por campo. */
export const erroDaLegenda = (legenda: string): string | null =>
  (legenda.trim().length > LEGENDA_MAXIMA ? `Tem ${inteiroComMilhar(legenda.trim().length)} caracteres e cabem ${inteiroComMilhar(LEGENDA_MAXIMA)}. Cole uma legenda por campo.` : null);

/** Sempre um campo vazio no fim, enquanto cabe mais um post. */
export const comCampoLivre = (legendas: readonly string[], prints: number): string[] =>
  (!legendas.length || (legendas.at(-1)!.trim() && legendasEscritas(legendas).length + prints < MAXIMO_DE_POSTS) ? [...legendas, ''] : [...legendas]);

/** Uma leitura traz até 14 linhas: 4 de jeito, 5 assuntos, 2 formatos e 3 a evitar. */
export const LINHAS_DA_LEITURA = 14;
/** Quantas linhas a seção dos posts pode ter, dentro do teto do "Como eu trabalho": ler de novo troca as que ela já tem. */
export const linhasQueCabem = (m: Pick<ComoEuTrabalho, 'secoes' | 'total' | 'maximo'>): number =>
  Math.max(0, m.maximo - m.total + combinadosDaSecao(m.secoes.find((s) => s.secao === 'POSTS') ?? { texto: '' }));

/** O texto da seção `POSTS`; item vazio some. Vazio = apagar. */
export function textoDaSecaoDosPosts(grupos: GruposDoAprendizado): string {
  return GRUPOS_DO_APRENDIZADO.flatMap(({ grupo, rotulo }) =>
    grupos[grupo].map((item) => item.replace(/\s+/g, ' ').trim()).filter(Boolean).map((item) => rotulo + item)).join('\n');
}

/** O caminho de volta, para editar o que já vale. Linha escrita sem rótulo (no "Como eu trabalho") conta como jeito de falar. */
export function gruposDaSecaoDosPosts(texto: string): GruposDoAprendizado {
  const grupos: GruposDoAprendizado = { jeitoDeFalar: [], assuntos: [], formatos: [], evitar: [] };
  for (const linha of linhasDoTexto(texto)) {
    const achado = GRUPOS_DO_APRENDIZADO.find((g) => linha.startsWith(g.rotulo));
    grupos[achado?.grupo ?? 'jeitoDeFalar'].push(achado ? linha.slice(achado.rotulo.length) : linha);
  }
  return grupos;
}

/** Onde está a linha que a API recusou ("Linha 3: …"), pelo texto que foi enviado; nulo quando o erro não é de uma linha. */
export function itemDoErro(mensagem: string, enviado: string, grupos: GruposDoAprendizado): { grupo: GrupoDoAprendizado; indice: number } | null {
  const linha = linhasDoTexto(enviado)[Number(/^Linha (\d+)/.exec(mensagem)?.[1]) - 1];
  if (!linha) return null;
  for (const { grupo, rotulo } of GRUPOS_DO_APRENDIZADO) {
    const indice = grupos[grupo].findIndex((item) => rotulo + item.replace(/\s+/g, ' ').trim() === linha);
    if (indice >= 0) return { grupo, indice };
  }
  return null;
}
