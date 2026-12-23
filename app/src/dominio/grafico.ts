/**
 * Fração de 0 a 1 do ponto no eixo horizontal. Com data ISO em todos os pontos, o espaço acompanha o intervalo
 * (datas iguais ficam no mesmo lugar). Sem data em algum ponto, volta à posição na lista. Um ponto só fica no meio:
 * quem desenha continua exigindo dois para a linha.
 */
export function fracaoNoEixo(pontos: readonly { data?: string }[], indice: number): number {
  const n = pontos.length;
  if (n <= 1) return 0.5;
  if (pontos.some((p) => !p.data)) return indice / (n - 1);
  const tempos = pontos.map((p) => Date.parse(`${p.data}T00:00:00Z`));
  const min = Math.min(...tempos);
  const max = Math.max(...tempos);
  if (max === min) return 0;
  return (tempos[indice] - min) / (max - min);
}

/** Escolhe 3 a 5 marcas redondas dentro de [min, max] para o eixo vertical. */
export function marcasDoEixo(min: number, max: number): number[] {
  const faixa = max - min;
  if (faixa <= 0) return [min];
  const passoBruto = faixa / 3;
  const potencia = 10 ** Math.floor(Math.log10(passoBruto));
  const passo = [1, 2, 5, 10].map((m) => m * potencia).find((p) => p >= passoBruto) ?? passoBruto;
  const marcas: number[] = [];
  for (let v = Math.ceil(min / passo) * passo; v <= max + 1e-9; v += passo) marcas.push(Math.round(v * 100) / 100);
  return marcas;
}

/**
 * Escala com pontas redondas e um passo de folga em cada lado (35 kg em todos os dias vira 30 a 40, não 34,5 a 35,5). O passo
 * é o menor 1, 2 ou 5 × 10ⁿ que cobre metade da variação e 10% do maior valor, nunca menor que 1; o eixo não passa de zero
 * para baixo.
 */
export function escalaRedonda(valores: readonly number[]): { min: number; max: number; passo: number } {
  const menor = Math.min(...valores);
  const maior = Math.max(...valores);
  const bruto = Math.max((maior - menor) / 2, maior * 0.1, 1);
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 5, 10].map((m) => m * potencia).find((p) => p >= bruto - 1e-9) ?? bruto;
  const piso = Math.floor(menor / passo) * passo;
  const teto = Math.ceil(maior / passo) * passo;
  return { min: Math.max(0, piso === menor ? piso - passo : piso), max: teto === maior ? teto + passo : teto, passo };
}

/** Uma marca a cada passo, do mínimo ao máximo (a `escalaRedonda`). */
export const marcasDoPasso = (min: number, max: number, passo: number): number[] =>
  Array.from({ length: Math.floor((max - min) / passo + 1e-9) + 1 }, (_, i) => Math.round((min + i * passo) * 100) / 100);

/** Marcas de barras que começam no zero: pelo menos três, em passo de relógio (0, 30, 60, 90 min) ou redondo. */
export function marcasDeMinutos(maior: number): number[] {
  const passo = [5, 10, 15, 30, 60, 120].find((p) => Math.ceil(maior / p) <= 4) ?? Math.ceil(maior / 4 / 60) * 60;
  const quantas = Math.max(2, Math.ceil(maior / passo));
  return Array.from({ length: quantas + 1 }, (_, i) => i * passo);
}

/**
 * Quais rótulos escritos em cima dos pontos cabem sem se tocar: o último e o primeiro têm preferência, depois da esquerda para a
 * direita. `largura` é a do texto; o rótulo não sai de [`min`, `max`]. Com `y` (a base do texto) e `marcas` (a base de cada 🏆), o
 * texto que encostaria numa marca também sai. Devolve o centro de cada um que cabe e `null` no resto.
 */
export function rotulosQueCabem(
  pontos: readonly { x: number; largura: number; y?: number }[], min: number, max: number, vao = 6, marcas: readonly { x: number; y: number }[] = [], fonte = 11,
): (number | null)[] {
  const n = pontos.length;
  const centros = pontos.map((p) => Math.max(min + p.largura / 2, Math.min(p.x, max - p.largura / 2)));
  const cabe: (number | null)[] = pontos.map(() => null);
  for (const i of [...new Set([n - 1, 0, ...pontos.keys()])]) {
    if (i < 0) continue;
    const livre = pontos.every((p, j) => cabe[j] === null || Math.abs(centros[i] - centros[j]) >= (p.largura + pontos[i].largura) / 2 + vao);
    const tocaMarca = marcas.some((m) => Math.abs(m.x - centros[i]) < (pontos[i].largura + fonte * 1.4) / 2 + 2 && Math.abs(m.y - (pontos[i].y ?? -Infinity)) < fonte + 2);
    if (livre && !tocaMarca) cabe[i] = centros[i];
  }
  return cabe;
}

/** Marcas do eixo de uma escala fixa: as duas pontas e as marcas redondas que não ficam coladas nelas. */
export function marcasDaEscala(min: number, max: number): number[] {
  const folga = (max - min) * 0.2;
  const meio = marcasDoEixo(min, max).filter((m) => m - min >= folga && max - m >= folga);
  return [min, ...meio, max];
}

export interface PontoXY {
  x: number;
  y: number;
}

const xy = (a: PontoXY) => `${Math.round(a.x * 100) / 100},${Math.round(a.y * 100) / 100}`;

/** Caminho SVG de segmentos retos entre os pontos medidos (a curva sugere um caminho que ninguém mediu). */
export function caminhoReto(pontos: PontoXY[]): string {
  return pontos.map((a, i) => `${i === 0 ? 'M' : 'L'}${xy(a)}`).join('');
}

/**
 * Caminho SVG de uma curva suave que passa por todos os pontos (cúbica monótona, Fritsch–Butland): não passa
 * dos valores registrados nem cria subidas e descidas que o peso não teve. `x` não pode diminuir;
 * trechos com o mesmo x (datas iguais) viram reta, para não dividir por zero.
 */
export function caminhoSuave(pontos: PontoXY[]): string {
  const n = pontos.length;
  if (n === 0) return '';
  const p = xy;
  if (n === 1) return `M${p(pontos[0])}`;
  if (n === 2) return `M${p(pontos[0])}L${p(pontos[1])}`;
  const h = pontos.slice(1).map((a, i) => a.x - pontos[i].x);
  if (h.some((v) => v === 0)) return `M${p(pontos[0])}${pontos.slice(1).map((a) => `L${p(a)}`).join('')}`;
  const m = pontos.slice(1).map((a, i) => (a.y - pontos[i].y) / h[i]);
  const t = pontos.map((_, i) => {
    if (i === 0) return m[0];
    if (i === n - 1) return m[n - 2];
    if (m[i - 1] * m[i] <= 0) return 0;
    return (3 * (h[i - 1] + h[i])) / ((2 * h[i] + h[i - 1]) / m[i - 1] + (h[i] + 2 * h[i - 1]) / m[i]);
  });
  let d = `M${p(pontos[0])}`;
  for (let i = 0; i < n - 1; i++) {
    const a = pontos[i];
    const b = pontos[i + 1];
    const c1 = { x: a.x + h[i] / 3, y: a.y + (t[i] * h[i]) / 3 };
    const c2 = { x: b.x - h[i] / 3, y: b.y - (t[i + 1] * h[i]) / 3 };
    d += `C${p(c1)} ${p(c2)} ${p(b)}`;
  }
  return d;
}
