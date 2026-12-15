/** Medida de uma peça na célula da coluna (o `onLayout` dela). */
export interface MedidaDaPeca { largura: number; altura: number }

/**
 * Pesos da `ui/Alvenaria` pela altura MEDIDA (Aparência e preferências, 30/11, regra do item 12): com peso = altura + vão,
 * a alvenaria põe cada peça, em ordem, na coluna mais baixa de verdade. Devolve `null` enquanto falta medir alguma peça ou
 * as larguras divergem (no meio de um redimensionamento). A `assinatura` (largura e peças com altura) diz quando refazer:
 * ao abrir, ao mudar a largura e quando uma peça vazia ganha conteúdo (o aviso que carrega depois); a altura nova de uma
 * peça já posta (trocar o tamanho do texto) não troca ninguém de coluna.
 */
export function pesosMedidos(chaves: readonly string[], medidas: Readonly<Record<string, MedidaDaPeca>>, vao: number): { assinatura: string; pesos: Record<string, number> } | null {
  const lidas = chaves.map((c) => medidas[c]);
  if (lidas.length === 0 || lidas.some((m) => m === undefined)) return null;
  const largura = lidas[0]!.largura;
  // Tolerância de 1 px: a web arredonda o `onLayout`.
  if (lidas.some((m) => Math.abs(m!.largura - largura) >= 1)) return null;
  const pesos: Record<string, number> = {};
  // Peça vazia (altura 0) não pesa: não empurra a coluna dela.
  chaves.forEach((c, i) => { pesos[c] = lidas[i]!.altura > 0 ? lidas[i]!.altura + vao : 0; });
  return { assinatura: `${Math.round(largura)}|${chaves.filter((c) => pesos[c] > 0).join(',')}`, pesos };
}

/**
 * Em colunas flex (grade das Novidades, 15/12; antes, Aparência e preferências), a peça de cada coluna que estica até a base da
 * linha: a última com conteúdo (peso > 0). Peça vazia nunca estica: esticada, ganharia altura e mudaria a assinatura da própria distribuição.
 */
export function pecasQueEsticam(coluna: readonly number[], pesos: readonly number[]): ReadonlySet<number> {
  const ultima = new Map<number, number>();
  coluna.forEach((c, i) => { if ((pesos[i] ?? 0) > 0) ultima.set(c, i); });
  return new Set(ultima.values());
}
