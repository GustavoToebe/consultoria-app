/** Os textos de "marcar vários e adicionar de uma vez" (`treinador/EscolhaDeVarios`), os mesmos para alimento, suplemento e ergogênico. */
export type NomesDoItem = readonly [singular: string, plural: string];

/** O rodapé: "Nenhum marcado" ou "3 marcados: Arroz, Feijão, Ovo" (a marca continua ao trocar a busca, então os nomes ficam à vista). */
export const textoDosMarcados = (nomes: readonly string[]): string =>
  (nomes.length === 0 ? 'Nenhum marcado' : `${nomes.length} ${nomes.length === 1 ? 'marcado' : 'marcados'}: ${nomes.join(', ')}`);

/** Os marcados mais o que veio de "Criar alimento", sem entrar duas vezes (o item manual, sem id, sempre entra). */
export const juntarSemRepetir = <T extends { id: string }>(marcados: readonly T[], extra: readonly T[]): T[] =>
  [...marcados, ...extra.filter((e) => !e.id || !marcados.some((m) => m.id === e.id))];

/** O botão: "Adicionar alimento" (nenhum ou um) e "Adicionar 3 alimentos". */
export const rotuloDoAdicionarVarios = (quantos: number, [um, varios]: NomesDoItem): string =>
  (quantos > 1 ? `Adicionar ${quantos} ${varios}` : `Adicionar ${um}`);
