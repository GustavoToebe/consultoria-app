/**
 * Modo "Selecionar" das abas Exercícios, Alimentos e Outros da Biblioteca: marcar vários e tirar da biblioteca de uma vez
 * (`POST /exercicios|alimentos|ergogenicos/inativar-em-lote`). Regras puras: limite, marcação e textos.
 */

/** Teto de ids por chamada, o mesmo da API (lote acima disso é recusado). O app nunca deixa marcar mais que isto. */
export const LIMITE_DA_SELECAO = 200;

export type AbaDaSelecao = 'exercicios' | 'alimentos' | 'outros';

/** Marca ou desmarca um id; marcar além do limite não muda nada. */
export function alternarMarcado(marcados: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const novo = new Set(marcados);
  if (novo.has(id)) novo.delete(id);
  else if (novo.size < LIMITE_DA_SELECAO) novo.add(id);
  else return marcados;
  return novo;
}

/** "Selecionar todos": os ids na ordem da tela, sem repetir, até o limite (os primeiros ficam). */
export function marcarTodos(ids: readonly string[]): ReadonlySet<string> {
  const novo = new Set<string>();
  for (const id of ids) {
    if (novo.size >= LIMITE_DA_SELECAO) break;
    novo.add(id);
  }
  return novo;
}

/**
 * Tudo o que dá para marcar no filtro já está marcado. Mudar busca ou filtro limpa a marcação, então todo marcado é do
 * filtro atual: basta comparar a quantidade com o total do filtro (ou com o limite, se o filtro passa dele).
 */
export function tudoMarcado(quantos: number, totalDoFiltro: number): boolean {
  return totalDoFiltro > 0 && quantos >= Math.min(totalDoFiltro, LIMITE_DA_SELECAO);
}

export const noLimite = (quantos: number): boolean => quantos >= LIMITE_DA_SELECAO;

/** A contagem da barra; no limite, diz que não dá para marcar mais. */
export function textoDaBarra(quantos: number): string {
  if (quantos === 0) return 'Nenhum item marcado.';
  const contagem = `${quantos} ${quantos === 1 ? 'item marcado' : 'itens marcados'}`;
  return noLimite(quantos) ? `${contagem}. Limite de ${LIMITE_DA_SELECAO} por vez.` : contagem;
}

export const rotuloDoSelecionarTodos = (totalDoFiltro: number): string => `Selecionar todos (${totalDoFiltro})`;
export const rotuloDoTirar = (quantos: number): string => `Tirar da biblioteca (${quantos})`;

export function tituloDaConfirmacao(quantos: number): string {
  return quantos === 1 ? 'Tirar 1 item da biblioteca?' : `Tirar ${quantos} itens da biblioteca?`;
}

/** O que acontece com os planos e as dietas, por aba (Outros não tem catálogo). */
export function mensagemDaConfirmacao(aba: AbaDaSelecao, quantos: number): string {
  const um = quantos === 1;
  if (aba === 'exercicios') {
    return um
      ? 'Os planos que já usam este item continuam com ele. Ele deixa de aparecer para novos planos e volta a ficar disponível em Copiar do catálogo pronto.'
      : 'Os planos que já usam estes itens continuam com eles. Eles deixam de aparecer para novos planos e voltam a ficar disponíveis em Copiar do catálogo pronto.';
  }
  if (aba === 'alimentos') {
    return um
      ? 'As dietas que já usam este alimento continuam com os valores gravados. Ele deixa de aparecer para novas dietas e volta a ficar disponível em Copiar do catálogo pronto.'
      : 'As dietas que já usam estes alimentos continuam com os valores gravados. Eles deixam de aparecer para novas dietas e voltam a ficar disponíveis em Copiar do catálogo pronto.';
  }
  return um
    ? 'As dietas que já usam este item continuam com o que foi gravado nelas. Ele deixa de aparecer na biblioteca.'
    : 'As dietas que já usam estes itens continuam com o que foi gravado nelas. Eles deixam de aparecer na biblioteca.';
}

export function textoDoSucesso(quantos: number): string {
  return quantos === 1 ? '1 item saiu da biblioteca.' : `${quantos} itens saíram da biblioteca.`;
}

/**
 * Página de Exercícios depois de tirar `tirados` do filtro: a mesma, se ainda existe; senão a última que sobrou (um lote
 * pode esvaziar várias páginas).
 */
export function paginaDepoisDeTirar(pagina: number, total: number, tirados: number, tamanho: number): number {
  const paginas = Math.max(1, Math.ceil(Math.max(0, total - tirados) / tamanho));
  return Math.min(pagina, paginas - 1);
}
