import type { PendenciaDeCobranca } from '../api/financeiroTipos';
import { primeiroNome } from './inicioDoAluno';

/**
 * Pendências de cobrança do Próximo passo do Início (`GET /financeiro/pendencias-de-cobranca`, plano `docs/planos/inadimplencia.md`,
 * passos 1 e 3). Um aluno por vez, como as outras pendências: o mais atrasado. O texto nunca leva valor em dinheiro.
 */

/** A pendência que o Próximo passo mostra: a de maior atraso (a API já ordena; aqui não se depende disso). */
export function pendenciaMaisAtrasada(itens: readonly PendenciaDeCobranca[] | null | undefined): PendenciaDeCobranca | null {
  if (!itens?.length) return null;
  return itens.reduce((maior, p) => (p.diasDeAtraso > maior.diasDeAtraso ? p : maior));
}

const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

/**
 * `SEM_PAGAMENTO_APOS_LEMBRETE`: a régua de e-mail acabou e o aluno não pagou, então a próxima ação é o WhatsApp.
 * `ATRASO`: passou do limite de dias da consultoria; a ação é abrir a ficha (Plano contratado, com as cobranças).
 */
export function textoDaPendenciaDeCobranca(p: PendenciaDeCobranca): { texto: string; acao: string } {
  const nome = primeiroNome(p.alunoNome);
  if (p.tipo === 'SEM_PAGAMENTO_APOS_LEMBRETE') {
    return { texto: `Cobrar ${nome ?? 'o aluno'} pelo WhatsApp (venceu há ${dias(p.diasDeAtraso)}).`, acao: 'Abrir WhatsApp' };
  }
  return { texto: `${nome ?? 'Um aluno'} está com o pagamento atrasado há ${dias(p.diasDeAtraso)}.`, acao: 'Ver ficha' };
}

/** A ficha do aluno na aba onde mora o Plano contratado (as cobranças dele). */
export const fichaDaCobranca = (p: PendenciaDeCobranca) => `/treinador/alunos/${encodeURIComponent(p.alunoId)}?aba=ficha`;

/** O clique achou a cobrança já fora de aberto (paga, cancelada ou renegociada entre a busca e o toque). */
export const TEXTO_COBRANCA_JA_RESOLVIDA = 'Essa cobrança não está mais em aberto. As pendências foram atualizadas.';
export const TEXTO_FALHA_LEMBRETES = 'Não foi possível preparar a mensagem. Tente de novo.';
export const TEXTO_FALHA_WHATSAPP = 'Não foi possível abrir o WhatsApp.';
