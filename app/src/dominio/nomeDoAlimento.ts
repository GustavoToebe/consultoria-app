import type { Alimento, ItemDieta } from '../api/tipos';

/** O teto do nome do item da dieta: o `@Size(max = 160)` de `ConteudoDieta.Item.nome` na API (o mesmo do item manual). */
export const NOME_DO_ITEM_MAXIMO = 160;

/**
 * "Alterar nome de exibição" (D2, 14/12): o item da biblioteca pode aparecer para o aluno com outro nome, sem perder o
 * vínculo. O nome da biblioteca é o do alimento do `alimentoId`; nulo no item manual, sem vínculo ou com a biblioteca
 * ainda não carregada (nesse caso não se sabe se o nome mudou: não há indicação nem "Restaurar").
 */
export function nomeDaBiblioteca(item: ItemDieta, alimento: Alimento | undefined): string | null {
  return !item.manual && item.alimentoId && alimento?.id === item.alimentoId ? alimento.nome : null;
}

/** O nome de exibição difere do da biblioteca (sem contar espaços nas pontas). */
export function nomeFoiAlterado(item: ItemDieta, alimento: Alimento | undefined): boolean {
  const original = nomeDaBiblioteca(item, alimento);
  return original !== null && item.nome.trim() !== original.trim();
}

/** Erro do campo: vazio (a publicação recusa "Item sem nome.") ou acima do teto da API. */
export function erroDoNomeDeExibicao(texto: string): string | null {
  const t = texto.trim();
  if (!t) return 'Informe o nome que o aluno vai ver.';
  if (t.length > NOME_DO_ITEM_MAXIMO) return `Use até ${NOME_DO_ITEM_MAXIMO} caracteres.`;
  return null;
}

/**
 * Só o nome muda (aparado): `alimentoId`, quantidade, unidade, fatores e valores ficam como estão, sem recalcular nada.
 * Trocar o alimento (`trocarAlimento`) continua levando o nome do alimento novo.
 */
export function comNomeDeExibicao(item: ItemDieta, texto: string): ItemDieta {
  return { ...item, nome: texto.trim() };
}
