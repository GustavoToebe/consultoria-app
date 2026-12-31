/** Letreiro do Neo-tribal e do Death metal: cada letra é um caminho de SVG (`letras.json`), sem fonte. Regra pura; o desenho é de `aluno/cartao/estilos`. */
export interface Letra { e: number; l: number; d: string }
export type Alfabeto = Record<'limpa' | 'bandaEsq' | 'bandaDir', Record<string, Letra>>;
export interface LetraPosta { d: string; x: number; y: number; escalaX: number; escalaY: number }
export interface Medida { cx: number; y: number; largura: number; altura: number; arco?: number; estica?: number; vao?: number }

/** O pé do L passa por baixo da letra seguinte: sem isto, "VOLTOU" se lê "VOL TOU". */
const L_SEM_O_PE = 0.58;

const casas = (v: number) => Math.round(v * 100) / 100;

/** `y` é o alto das letras. `arco` faz as das pontas crescerem; `estica` é o quanto a letra pode alargar. Caractere sem desenho é pulado. */
export function comporLetreiro(alfabeto: Alfabeto, texto: string, serie: 'limpa' | 'banda', m: Medida): LetraPosta[] {
  const { cx, y, largura, altura, arco = 0, estica = 1, vao = 0.045 } = m;
  const letras = [...texto.trim().toLocaleUpperCase('pt-BR')].filter((c) => c === ' ' || alfabeto.limpa[c]);
  if (!letras.length) return [];
  const larguras = letras.map((c, i) => (c === ' ' ? 0.26 : c === 'L' && i < letras.length - 1 ? L_SEM_O_PE : alfabeto.limpa[c]!.l / 100));
  const total = larguras.reduce((a, b) => a + b, 0) + vao * (letras.length - 1);
  const u = Math.min(largura / total, altura * estica);
  const meia = (u * total) / 2;
  let x = cx - meia;
  return letras.flatMap((c, i) => {
    const w = larguras[i]! * u;
    const inicio = x;
    x += w + vao * u;
    if (c === ' ') return [];
    const meio = inicio + w / 2;
    const r = Math.abs(meio - cx) / meia;
    const g = alfabeto[serie === 'limpa' ? 'limpa' : meio < cx ? 'bandaEsq' : 'bandaDir'][c] ?? alfabeto.limpa[c]!;
    const sx = u / 100;
    return [{ d: g.d, x: casas(inicio - g.e * sx), y: casas(y - altura * arco * r * 0.55), escalaX: sx, escalaY: (altura * (1 + arco * r)) / 100 }];
  });
}

/** Uma linha se couber em `maximo` letras; senão duas, o mais iguais possível. `maximo` 0 = sempre duas, se houver duas palavras. */
export function linhasDoTitulo(titulo: string, maximo = 12): string[] {
  const p = titulo.trim().split(/\s+/);
  const inteiro = p.join(' ');
  if (inteiro.length <= maximo || p.length === 1) return [inteiro];
  const opcoes = p.slice(1).map((_, i) => [p.slice(0, i + 1).join(' '), p.slice(i + 1).join(' ')]);
  return opcoes.reduce((a, b) => (Math.abs(b[0]!.length - b[1]!.length) < Math.abs(a[0]!.length - a[1]!.length) ? b : a));
}
