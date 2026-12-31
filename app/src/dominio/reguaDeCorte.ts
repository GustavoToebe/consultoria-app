/**
 * Régua da folha "Cortar o vídeo" (`aluno/salvar/FolhaDeCorte`): conversão pixel ↔ milissegundo, o empurrão do
 * limite (30 s, ou o `maximoMs` de quem chama) e os textos falados. A régua mede em pixels a partir do começo da trilha
 * útil; o arraste anda de 100 em 100 ms.
 */
import {
  deslocar, JANELA_MAXIMA_MS, moverFim, moverInicio, textoDoTempo, type JanelaDeCorte,
} from './cortarVideo';

export const PASSO_DO_ARRASTE_MS = 100;

// `+ 0` tira o -0 do arredondamento de valores negativos pequenos.
const noPasso = (ms: number): number => Math.round(ms / PASSO_DO_ARRASTE_MS) * PASSO_DO_ARRASTE_MS + 0;
const valida = (larguraPx: number, duracaoMs: number): boolean => larguraPx > 0 && duracaoMs > 0;

/** Ponto da trilha → tempo no passo de 100 ms, preso em [0, duração]. Trilha ou duração zerada dá 0. */
export function msDoPixel(x: number, larguraPx: number, duracaoMs: number): number {
  if (!valida(larguraPx, duracaoMs)) return 0;
  return Math.min(duracaoMs, Math.max(0, noPasso((x / larguraPx) * duracaoMs)));
}

/** Tempo → ponto da trilha, preso em [0, largura]. */
export function pixelDoMs(ms: number, larguraPx: number, duracaoMs: number): number {
  if (!valida(larguraPx, duracaoMs)) return 0;
  return Math.min(larguraPx, Math.max(0, (ms / duracaoMs) * larguraPx));
}

/** Quanto o dedo andou (pode ser negativo) → milissegundos no passo de 100, sem prender: quem prende é a janela. */
export function msDoDeslocamento(dx: number, larguraPx: number, duracaoMs: number): number {
  if (!valida(larguraPx, duracaoMs)) return 0;
  return noPasso((dx / larguraPx) * duracaoMs);
}

/**
 * Leva o início a `inicioMs`; se o trecho passaria do máximo, o fim vem junto (o trecho anda cheio). Sem isso, na janela
 * inicial cheia, "Início −1 s" e arrastar o início para trás não fariam nada.
 */
export function ajustarInicio(j: JanelaDeCorte, inicioMs: number, duracaoMs: number, maximoMs = JANELA_MAXIMA_MS): JanelaDeCorte {
  if (j.fimMs - inicioMs <= maximoMs) return moverInicio(j, inicioMs, duracaoMs, maximoMs);
  const cheia = moverInicio(j, j.fimMs - maximoMs, duracaoMs, maximoMs);
  return deslocar(cheia, inicioMs - cheia.inicioMs, duracaoMs, maximoMs);
}

/** Leva o fim a `fimMs`; se o trecho passaria do máximo, o início vem junto. */
export function ajustarFim(j: JanelaDeCorte, fimMs: number, duracaoMs: number, maximoMs = JANELA_MAXIMA_MS): JanelaDeCorte {
  if (fimMs - j.inicioMs <= maximoMs) return moverFim(j, fimMs, duracaoMs, maximoMs);
  const cheia = moverFim(j, j.inicioMs + maximoMs, duracaoMs, maximoMs);
  return deslocar(cheia, fimMs - cheia.fimMs, duracaoMs, maximoMs);
}

export type ParteDaRegua = 'inicio' | 'fim' | 'trecho';
/** Até quantos pixels para dentro do trecho o toque ainda pega a alça. */
export const TOQUE_NA_ALCA_PX = 16;

/**
 * O que o toque arrasta, pela posição na trilha (px a partir do começo dela): fora do trecho, a alça daquele lado (as
 * alças ficam por fora); dentro, a até 16 px de uma ponta, a alça dela (no trecho estreito, a da metade tocada); no meio,
 * o trecho todo.
 */
export function parteDoToque(px: number, xInicio: number, xFim: number): ParteDaRegua {
  if (px < xInicio) return 'inicio';
  if (px > xFim) return 'fim';
  const meio = (xInicio + xFim) / 2;
  if (px <= meio && px - xInicio <= TOQUE_NA_ALCA_PX) return 'inicio';
  if (px > meio && xFim - px <= TOQUE_NA_ALCA_PX) return 'fim';
  return 'trecho';
}

export const mesmaJanela = (a: JanelaDeCorte, b: JanelaDeCorte): boolean => a.inicioMs === b.inicioMs && a.fimMs === b.fimMs;

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** "12 segundos", "1 minuto e 5 segundos": segundos para baixo, como o `textoDoTempo`, para a fala bater com a tela. */
export function tempoFalado(ms: number): string {
  const s = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const minutos = Math.floor(s / 60);
  const segundos = s % 60;
  if (!minutos) return plural(segundos, 'segundo', 'segundos');
  const m = plural(minutos, 'minuto', 'minutos');
  return segundos ? `${m} e ${plural(segundos, 'segundo', 'segundos')}` : m;
}

export const rotuloDoInicio = (ms: number): string => `Início do trecho: ${tempoFalado(ms)}`;
export const rotuloDoFim = (ms: number): string => `Fim do trecho: ${tempoFalado(ms)}`;

/** Duração do trecho em décimos, com vírgula e sem ",0": 30000 → "30", 29700 → "29,7". */
const segundosDoTrecho = (j: JanelaDeCorte): string => String(Math.round((j.fimMs - j.inicioMs) / 100) / 10).replace('.', ',');

/** "30 s", "29,7 s". */
export const textoDaDuracaoDoTrecho = (j: JanelaDeCorte): string => `${segundosDoTrecho(j)} s`;

/** "Trecho de 30 segundos, de 0:12 a 0:42". */
export function resumoFaladoDoTrecho(j: JanelaDeCorte): string {
  const s = segundosDoTrecho(j);
  return `Trecho de ${s} ${s === '1' ? 'segundo' : 'segundos'}, de ${textoDoTempo(j.inicioMs)} a ${textoDoTempo(j.fimMs)}`;
}
