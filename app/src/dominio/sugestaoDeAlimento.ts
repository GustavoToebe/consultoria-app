import type { Alimento, ItemDieta } from '../api/tipos';
import { alimentoCoincideComABusca } from './escolhaDoAlimento';
import { semAcento } from './telas';

/**
 * Item manual conferido na biblioteca (A2 de 21/12, `colar-e-importar-treino-dieta-21-12.md`): ao digitar o nome de um item
 * manual, a dieta oferece os alimentos da biblioteca que combinam, para o treinador ligar o item a um deles ("Usar este
 * alimento"). Mesma busca da folha de alimentos (cada palavra, sem acento nem caixa, no nome ou no grupo); nunca liga
 * sozinho e nunca inventa kcal nem macros: o item só ganha valores se o treinador escolher o alimento.
 */

/** Quantas sugestões a linha mostra: poucas, as que mais parecem o que foi digitado. */
export const SUGESTOES_MAXIMAS = 3;
/** Menos que isto é só ruído ("a", "ar"): não sugere. */
export const LETRAS_MINIMAS_PARA_SUGERIR = 3;

const compacto = (t: string) => semAcento(t).replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Os alimentos da biblioteca que combinam com o nome do item manual, do mais parecido para o menos: nome igual, nome que
 * começa pelo que foi digitado, o resto por nome mais curto (o mais próximo do digitado). Só item manual sem vínculo recebe
 * sugestão; o alimento que o item já usa como substituto também pode aparecer (a regra não o conhece).
 */
export function sugestoesDaBiblioteca(item: Pick<ItemDieta, 'manual' | 'alimentoId' | 'nome'>, biblioteca: readonly Alimento[] | undefined): Alimento[] {
  if (!item.manual || item.alimentoId || !biblioteca?.length) return [];
  const digitado = compacto(item.nome);
  if (digitado.replace(/ /g, '').length < LETRAS_MINIMAS_PARA_SUGERIR) return [];
  const posicao = (a: Alimento) => {
    const nome = compacto(a.nome);
    return nome === digitado ? 0 : nome.startsWith(digitado) ? 1 : 2;
  };
  return biblioteca
    .filter((a) => alimentoCoincideComABusca(a, item.nome))
    .sort((a, b) => posicao(a) - posicao(b) || a.nome.length - b.nome.length || a.nome.localeCompare(b.nome, 'pt-BR'))
    .slice(0, SUGESTOES_MAXIMAS);
}

/** "Parece com um alimento da biblioteca" (um) ou "Parece com alimentos da biblioteca" (vários). */
export const tituloDaSugestao = (n: number) => (n === 1 ? 'Parece com um alimento da biblioteca' : 'Parece com alimentos da biblioteca');
