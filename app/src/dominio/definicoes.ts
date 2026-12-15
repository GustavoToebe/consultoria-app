/**
 * Definição de uma métrica (o termo e o texto que explica o número), a mesma no glossário e no (i) do cartão: uma fonte
 * só por bloco (`docs/planos/glossario-de-metricas-15-12.md`).
 */
export interface Definicao {
  termo: string;
  explicacao: string;
}

/**
 * A primeira frase e o resto ("ver mais" do glossário): corta no primeiro ". ". `resto` nulo quando há uma frase só.
 * `primeira + ' ' + resto` é sempre o texto original (nenhuma palavra some).
 */
export function dividirDefinicao(texto: string): { primeira: string; resto: string | null } {
  const corte = texto.indexOf('. ');
  if (corte < 0) return { primeira: texto, resto: null };
  return { primeira: texto.slice(0, corte + 1), resto: texto.slice(corte + 2) };
}

/** A definição pelo termo; termo que não existe na lista é erro de programação (a lista e o cartão andam juntos). */
export function definicaoDe(lista: readonly Definicao[], termo: string): string {
  const d = lista.find((x) => x.termo === termo);
  if (!d) throw new Error(`Definição sem termo: ${termo}`);
  return d.explicacao;
}
