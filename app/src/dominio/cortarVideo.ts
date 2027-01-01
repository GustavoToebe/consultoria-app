/**
 * Cortar o vídeo antes de anexar ao treino: o aluno escolhe da galeria um vídeo com mais de 30 s e a folha pede um
 * trecho de até 30 s (arrastando início e fim, ou ±1 s). O vídeo do exercício usa a mesma regra com o limite dele
 * (`maximoMs`). Só a regra pura da janela, em milissegundos inteiros; a tela e o corte em si moram fora de `dominio/`.
 * Entrada ruim (fração, negativo, NaN, fora da duração) nunca gera janela inválida: é arredondada (NaN vale 0) e presa nos
 * limites.
 */
import { VIDEO_SEGUNDOS_MAXIMOS } from './midiaDoTreino';

export interface JanelaDeCorte {
  inicioMs: number;
  fimMs: number;
}

export const JANELA_MAXIMA_MS = VIDEO_SEGUNDOS_MAXIMOS * 1000;
export const JANELA_MINIMA_MS = 1000;
export const PASSO_DO_AJUSTE_MS = 1000;

const inteiro = (n: number): number => (Number.isFinite(n) ? Math.round(n) : 0);
const preso = (v: number, min: number, max: number): number => Math.min(Math.max(v, min), max);

/** Mesma comparação do `problemaDaMidia`: só passa de 30 s (30 s exatos cabe; sem duração, não dá para cortar). */
export const precisaCortar = (duracaoSegundos: number | null | undefined): boolean =>
  duracaoSegundos != null && duracaoSegundos > VIDEO_SEGUNDOS_MAXIMOS;

/** Duração limpa, a janela mínima (que num vídeo curto não passa da duração) e a janela já válida. */
function normalizar(j: JanelaDeCorte, duracaoMs: number, maximoMs: number) {
  const duracao = Math.max(0, inteiro(duracaoMs));
  const minimo = Math.min(JANELA_MINIMA_MS, duracao);
  const fimMs = preso(inteiro(j.fimMs), minimo, duracao);
  const inicioMs = preso(inteiro(j.inicioMs), Math.max(0, fimMs - maximoMs), Math.max(0, fimMs - minimo));
  return { duracao, minimo, inicioMs, fimMs };
}

export function janelaInicial(duracaoMs: number, maximoMs = JANELA_MAXIMA_MS): JanelaDeCorte {
  return { inicioMs: 0, fimMs: Math.min(Math.max(0, inteiro(duracaoMs)), maximoMs) };
}

/** O fim não muda; o início fica entre `fim - máximo` (ou 0) e `fim - 1 s`. */
export function moverInicio(j: JanelaDeCorte, inicioMs: number, duracaoMs: number, maximoMs = JANELA_MAXIMA_MS): JanelaDeCorte {
  const n = normalizar({ inicioMs, fimMs: j.fimMs }, duracaoMs, maximoMs);
  return { inicioMs: n.inicioMs, fimMs: n.fimMs };
}

/** O início não muda; o fim fica entre `início + 1 s` e `início + máximo` (ou a duração, o que vier antes). */
export function moverFim(j: JanelaDeCorte, fimMs: number, duracaoMs: number, maximoMs = JANELA_MAXIMA_MS): JanelaDeCorte {
  const n = normalizar(j, duracaoMs, maximoMs);
  const maximo = Math.min(n.duracao, n.inicioMs + maximoMs);
  return { inicioMs: n.inicioMs, fimMs: preso(inteiro(fimMs), Math.min(n.inicioMs + n.minimo, maximo), maximo) };
}

/** Move os dois mantendo o tamanho, preso em [0, duração]. */
export function deslocar(j: JanelaDeCorte, deltaMs: number, duracaoMs: number, maximoMs = JANELA_MAXIMA_MS): JanelaDeCorte {
  const n = normalizar(j, duracaoMs, maximoMs);
  const tamanho = n.fimMs - n.inicioMs;
  const inicioMs = preso(n.inicioMs + inteiro(deltaMs), 0, n.duracao - tamanho);
  return { inicioMs, fimMs: inicioMs + tamanho };
}

export const duracaoDaJanelaMs = (j: JanelaDeCorte): number => j.fimMs - j.inicioMs;

/** "0:12", "1:05", "10:03": segundos arredondados para baixo; negativo ou NaN vira "0:00". */
export function textoDoTempo(ms: number): string {
  const s = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** "0:12 – 0:42" (travessão com espaços). */
export const textoDaJanela = (j: JanelaDeCorte): string => `${textoDoTempo(j.inicioMs)} – ${textoDoTempo(j.fimMs)}`;
