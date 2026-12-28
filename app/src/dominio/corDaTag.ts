import { contraste, misturar, textoSobre, type Cores } from '../tema/tokens';

/**
 * Cor da tag de aluno (lote 30/11, Gustavo: cor livre). A cor é um hex `#RRGGBB` em maiúsculas (a API normaliza e recusa
 * o resto com 422 `TAG_INVALIDA` em `cor`). Aqui: ler e normalizar o hex, a conversão hex ↔ HSV do seletor personalizado,
 * o nome legível da matiz (leitor de tela) e a aparência do chip no tema. Puras.
 */

/** O cinza dos atalhos: cor de quem chega sem hex válido (API mais nova, fixture antiga), nunca transição de formato. */
export const COR_PADRAO_DA_TAG = '#6B7280';

/** Cor livre: `#RRGGBB`. */
export type Hex = `#${string}`;

const HEX = /^#[0-9A-F]{6}$/i;

/** O hex como a tela usa: válido em maiúsculas, senão o cinza padrão. */
export const hexDaTag = (cor: string | null | undefined): Hex => (typeof cor === 'string' && HEX.test(cor) ? cor.toUpperCase() as Hex : COR_PADRAO_DA_TAG);

/** É uma cor livre (`#RRGGBB`), e não a chave de uma cor pronta? */
export const ehHex = (cor: string): cor is Hex => HEX.test(cor);

/** Mesma cor? (sem diferença de caixa; inválido nunca é igual a nada). */
export const mesmaCor = (a: string | null | undefined, b: string | null | undefined): boolean =>
  typeof a === 'string' && typeof b === 'string' && HEX.test(a) && a.toUpperCase() === b.toUpperCase();

/** Mesma escolha? A mesma chave de uma cor pronta ou o mesmo hex. */
export const corIgual = (a: string, b: string): boolean => a === b || mesmaCor(a, b);

/**
 * Cor inicial de algo novo (tag, agenda): a primeira das prontas que ninguém usa; com todas em uso, a menos usada (empate: a
 * primeira na ordem). Cor personalizada não ocupa pronta.
 */
export function primeiraCorLivreDe<T extends string>(prontas: readonly T[], emUso: readonly string[]): T {
  const usos = (cor: T) => emUso.filter((c) => corIgual(c, cor)).length;
  return prontas.reduce((menor, c) => (usos(c) < usos(menor) ? c : menor));
}

/**
 * O que a pessoa digitou no campo HEX, tolerante (Postel): espaços, com ou sem "#", 3 ou 6 dígitos, qualquer caixa.
 * Devolve `#RRGGBB` em maiúsculas ou `null`.
 */
export function lerHex(texto: string): Hex | null {
  const limpo = texto.replace(/\s+/g, '').replace(/^#/, '').toUpperCase();
  if (/^[0-9A-F]{6}$/.test(limpo)) return `#${limpo}`;
  if (/^[0-9A-F]{3}$/.test(limpo)) return `#${limpo.split('').map((c) => c + c).join('')}`;
  return null;
}

export const MENSAGEM_HEX_INVALIDO = 'Use 6 dígitos de 0 a 9 ou de A a F, como #2B6CD0.';

/** Matiz em graus (0 a 360) e saturação e brilho de 0 a 100. */
export interface Hsv { h: number; s: number; v: number }

const prender = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function hexParaHsv(hex: string): Hsv {
  const n = parseInt(hexDaTag(hex).slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => c / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s: max === 0 ? 0 : (d / max) * 100, v: max * 100 };
}

export function hsvParaHex({ h, s, v }: Hsv): Hex {
  const sat = prender(s, 0, 100) / 100;
  const bri = prender(v, 0, 100) / 100;
  const k = (n: number) => (n + prender(h, 0, 360) / 60) % 6;
  const canal = (n: number) => Math.round(255 * (bri - bri * sat * Math.max(0, Math.min(k(n), 4 - k(n), 1))));
  return `#${[5, 3, 1].map((n) => canal(n).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/**
 * O HSV de um hex digitado, mantendo a matiz de antes quando o hex não tem matiz (cinza, preto, branco): sem isso a barra
 * de matiz pularia para o vermelho ao digitar #000000.
 */
export function hsvDoHex(hex: string, anterior: Hsv): Hsv {
  const novo = hexParaHsv(hex);
  return novo.s === 0 || novo.v === 0 ? { ...novo, h: anterior.h } : novo;
}

/** Um passo do teclado: 1 (Shift: 10), preso à faixa. A matiz dá a volta (359 + 1 = 0). */
export function passoDoHsv(hsv: Hsv, eixo: 'h' | 's' | 'v', direcao: 1 | -1, grande: boolean): Hsv {
  const passo = (grande ? 10 : 1) * direcao;
  if (eixo === 'h') return { ...hsv, h: (Math.round(hsv.h) + passo + 360) % 360 };
  return { ...hsv, [eixo]: prender(Math.round(hsv[eixo]) + passo, 0, 100) };
}

/** Nome da faixa de matiz, para o leitor de tela ("Matiz 210 graus, azul"). */
export function nomeDaMatiz(h: number): string {
  const g = ((Math.round(h) % 360) + 360) % 360;
  if (g < 15 || g >= 345) return 'vermelho';
  if (g < 45) return 'laranja';
  if (g < 70) return 'amarelo';
  if (g < 165) return 'verde';
  if (g < 195) return 'ciano';
  if (g < 255) return 'azul';
  if (g < 285) return 'roxo';
  return 'rosa';
}

export const textoDaMatiz = (h: number): string => `Matiz ${Math.round(h) % 360} graus, ${nomeDaMatiz(h)}`;
export const textoDoQuadrado = ({ s, v }: Hsv): string => `Saturação ${Math.round(s)}%, brilho ${Math.round(v)}%`;

/** O desenho do seletor (são as cores do próprio controle, não do tema): a barra de matiz e as duas camadas do quadrado. */
export const DEGRADE_DA_MATIZ = `linear-gradient(to right, ${[0, 60, 120, 180, 240, 300, 360].map((h) => hsvParaHex({ h, s: 100, v: 100 })).join(', ')})`;
export const DEGRADE_DA_SATURACAO = 'linear-gradient(to right, #FFFFFF 0%, #FFFFFF00 100%)';
export const DEGRADE_DO_BRILHO = 'linear-gradient(to top, #000000 0%, #00000000 100%)';
/** O marcador dos controles: anel branco com fio preto por fora, visível sobre qualquer ponto do degradê. */
export const CORES_DO_MARCADOR = { anel: '#FFFFFF', fio: '#000000' } as const;
/** A matiz pura atrás das camadas do quadrado. */
export const corDaMatiz = (h: number): string => hsvParaHex({ h, s: 100, v: 100 });

/** Quanto da superfície entra no fundo do chip: a cor continua dominante e acompanha o tema (mais suave no escuro). */
export const MISTURA_DO_CHIP = 0.15;

export interface AparenciaDoChip {
  fundo: string;
  /** Preto ou branco, o que der mais contraste com o fundo pintado (um dos dois sempre passa de 4,5:1). */
  texto: string;
  /** Contorno de 1 px (preto no tema claro, branco no escuro) quando o fundo fica abaixo de 3:1; `null` = sem contorno. */
  borda: string | null;
}

/**
 * Tudo o que pode estar atrás da pílula: o cartão, a linha (`superficie2`; marcada ou com o mouse, `sobre`), a faixa e o campo.
 * A pílula não sabe onde está: o contorno vale pelo pior caso.
 */
export const superficiesDoChip = (cores: Pick<Cores, 'superficie' | 'superficie2' | 'superficie3' | 'sobre' | 'campo'>): string[] =>
  [cores.superficie, cores.superficie2, cores.superficie3, cores.sobre, cores.campo];

/**
 * A tag pintada sobre o cartão (`superficie` do tema): fundo = a cor misturada um pouco com a superfície; texto = preto ou
 * branco contra esse fundo (o que está pintado atrás dele, nunca a cor crua); borda quando o chip some no cartão ou em
 * alguma das `outras` superfícies em volta (3:1, WCAG 1.4.11).
 */
export function aparenciaDoChip(cor: string | null | undefined, superficie: string, outras: readonly string[] = []): AparenciaDoChip {
  const hex = hexDaTag(cor);
  const fundo = HEX.test(superficie) ? misturar(hex, superficie, MISTURA_DO_CHIP) : hex;
  const texto = textoSobre(fundo);
  const some = HEX.test(superficie) && [superficie, ...outras].some((s) => contraste(fundo, s) < 3);
  return { fundo, texto, borda: some ? textoSobre(superficie) : null };
}
