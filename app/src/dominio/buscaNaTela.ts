/** Busca do Ctrl+F do app de computador: sem acento e sem maiúscula, com as posições valendo no texto original. */

/** Caractere a caractere, para o resultado ter o mesmo comprimento do original. */
export function simplificar(texto: string): string {
  let saida = '';
  for (let i = 0; i < texto.length; i += 1) saida += texto.charAt(i).normalize('NFD').charAt(0).toLowerCase().charAt(0);
  return saida;
}

/** Onde o termo começa no texto, sem sobrepor. */
export function posicoesDoTermo(texto: string, termo: string): number[] {
  const alvo = simplificar(termo);
  if (!alvo.trim()) return [];
  const onde: number[] = [];
  const base = simplificar(texto);
  for (let i = base.indexOf(alvo); i >= 0; i = base.indexOf(alvo, i + alvo.length)) onde.push(i);
  return onde;
}

/** Anda pelos resultados dando a volta; sem resultado fica no 0. */
export function proximoResultado(atual: number, total: number, passo: 1 | -1): number {
  return total ? (atual + passo + total) % total : 0;
}
