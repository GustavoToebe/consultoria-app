import type { EtapaDaLeitura } from '../api/leituras';

/**
 * Regras da leitura única vista pelos editores (o "Trazer pronto") e pelo exame: o intervalo entre perguntas, o texto de
 * espera e a recusa com mensagem própria. Falar com a API é do `servicos/leitura`.
 */

export const INTERVALO_DA_LEITURA_MS = 1_500;

/** Recusa com texto próprio para a pessoa (o `textoDoErro` da tela esconde o texto de `Error` comum e mostraria só "Algo deu errado"). */
export class RecusaDaLeitura extends Error {
  override name = 'RecusaDaLeitura';
}
/** Pelo `name`, não por `instanceof`: subclasse de `Error` perde o protótipo em alguns alvos do Babel. */
export const ehRecusaDaLeitura = (e: unknown): e is Error => e instanceof Error && e.name === 'RecusaDaLeitura';

const ETAPAS: Record<EtapaDaLeitura, string> = { TEXTO: 'Abrindo o arquivo', IA: 'Lendo com a IA', CODIGO: 'Lendo' };

/** "Lendo com a IA · 1:05": a etapa que o servidor informa (nula = na fila) e o tempo de espera. */
export function textoDaEspera(etapa: EtapaDaLeitura | null, segundos: number): string {
  return `${etapa ? ETAPAS[etapa] : 'Na fila'} · ${Math.floor(segundos / 60)}:${String(Math.floor(segundos % 60)).padStart(2, '0')}`;
}
