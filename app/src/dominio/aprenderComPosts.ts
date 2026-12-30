import type { Aprendizado } from '../api/posts';
import { linhasDoTexto, TEXTO_MAXIMO_DO_COMBINADO } from './comoEuTrabalho';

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
  const longa = escritas.findIndex((l) => l.length > LEGENDA_MAXIMA);
  return longa < 0 ? null : `A legenda ${longa + 1} passa de ${LEGENDA_MAXIMA} caracteres.`;
}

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
