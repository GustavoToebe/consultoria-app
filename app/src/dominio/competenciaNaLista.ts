import type { CobrancaResponse } from '../api/financeiroTipos';
import { seloDoTipoDaCobranca, temDescricaoPropria } from './financeiro';
import { SEM_DADO } from './formatos';
import { rotuloDoMesNumerico } from './mesDaCompetencia';

/**
 * A Competência da lista e da folha da cobrança (30/11): o mês "MM/AAAA"; a avulsa e a parcela do acordo, que não têm
 * competência (CHECK das V087, V094 e V098: só AVULSA e RENEGOCIACAO podem vir sem ela): a avulsa diz "Avulsa" no lugar do
 * "—"; a parcela do acordo fica com "—" (decisão de 30/11: só o selo "Acordo" diz que é acordo, sem repetir na coluna); a
 * entrada, a parcela e o saldo do contrato fechado (as mesmas, com contratação) dizem "Contrato". `numerico` diz se o texto é o mês (fonte mono) ou uma palavra.
 */
export function competenciaNaLista(c: Pick<CobrancaResponse, 'competencia' | 'tipo' | 'contratacaoId' | 'parcialDeId'>): { texto: string; numerico: boolean } {
  // A linha paga de um pagamento parcial é AVULSA com contratação, mas não é de contrato: o mês vai na descrição.
  if (c.parcialDeId) return { texto: 'Parcial', numerico: false };
  if (c.competencia && !temDescricaoPropria(c.tipo)) return { texto: rotuloDoMesNumerico(c.competencia), numerico: true };
  if (c.tipo === 'RENEGOCIACAO' && !c.contratacaoId) return { texto: SEM_DADO, numerico: false };
  if (temDescricaoPropria(c.tipo)) return { texto: seloDoTipoDaCobranca(c.tipo, c.contratacaoId)?.rotulo ?? 'Contrato', numerico: false };
  return { texto: SEM_DADO, numerico: false };
}
