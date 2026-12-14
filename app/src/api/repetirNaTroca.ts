/**
 * Repetir na troca de versão da API (deploy com migration: a API fica cerca de 1 min fora). O cliente repete sozinho,
 * com espera crescente, por até 2 min, quando a API não atendeu; a faixa "Estamos atualizando" aparece depois de 3 s.
 *
 * O que repete:
 * - 502 ou 503 SEM corpo JSON (a resposta é do proxy: a API não atendeu), qualquer método;
 * - falha de rede sem resposta (status 0) em GET, PUT, DELETE e no pedido com chave de idempotência (`pedidoId` ou a
 *   fila offline, com o id do aparelho em cada registro). O `fetch` não distingue conexão recusada de reset ou de
 *   prazo esgotado: toda falha de rede conta como ambígua (a API pode ter gravado antes de cair).
 * O que não repete: POST/PATCH sem chave em falha de rede, 504, qualquer resposta com JSON da API (inclui os 503 com
 * código, como `RETORNO_INDISPONIVEL`) e todo 4xx.
 */

export const PRAZO_DA_TROCA_MS = 120_000;
export const FAIXA_DEPOIS_MS = 3_000;

const ESPERAS_MS = [1_000, 2_000, 4_000, 8_000];

/** Espera antes da próxima tentativa, depois de `n` tentativas que falharam (1, 2, 4, 8 s e depois 8 s). */
export function esperaDaTentativa(n: number): number {
  return ESPERAS_MS[Math.min(Math.max(n, 1), ESPERAS_MS.length) - 1];
}

export interface Falha {
  metodo: string;
  /** 0 = sem resposta (falha de rede ou prazo esgotado). */
  status: number;
  temCorpoJson: boolean;
  temChaveDeIdempotencia: boolean;
  /** Tentativas feitas até aqui (a que acabou de falhar inclusive). */
  tentativas: number;
  /** Tempo desde a primeira tentativa. */
  decorridoMs: number;
}

export function devoRepetir(f: Falha): boolean {
  if (f.decorridoMs >= PRAZO_DA_TROCA_MS) return false;
  if ((f.status === 502 || f.status === 503) && !f.temCorpoJson) return true;
  if (f.status !== 0) return false;
  return f.metodo === 'GET' || f.metodo === 'PUT' || f.metodo === 'DELETE' || f.temChaveDeIdempotencia;
}

/** O corpo traz chave que a API usa para não duplicar: `pedidoId` (cobrança avulsa, renegociação) ou a fila offline. */
export function temChaveDeIdempotencia(corpo: unknown): boolean {
  if (typeof corpo !== 'object' || corpo === null) return false;
  const c = corpo as { pedidoId?: unknown; registros?: unknown };
  if (typeof c.pedidoId === 'string' && c.pedidoId !== '') return true;
  return Array.isArray(c.registros) && c.registros.length > 0
    && c.registros.every((r) => typeof r === 'object' && r !== null && typeof (r as { id?: unknown }).id === 'string');
}

// Quantos pedidos estão repetindo há 3 s ou mais: a faixa aparece enquanto houver algum.
let repetindo = 0;
const ouvintes = new Set<() => void>();

function avisar() {
  for (const ouvinte of ouvintes) ouvinte();
}

/** Um pedido passou dos 3 s repetindo; a função devolvida o tira (uma vez só). */
export function entrarNaTroca(): () => void {
  repetindo += 1;
  if (repetindo === 1) avisar();
  let saiu = false;
  return () => {
    if (saiu) return;
    saiu = true;
    repetindo -= 1;
    if (repetindo === 0) avisar();
  };
}

export function emTroca(): boolean {
  return repetindo > 0;
}

export function inscreverNaTroca(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => ouvintes.delete(ouvinte);
}
