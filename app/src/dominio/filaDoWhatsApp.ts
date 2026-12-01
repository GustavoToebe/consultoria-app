import type { LembretesDaCobranca } from '../api/financeiroTipos';
import { botaoDoWhatsApp } from './lembretesDeCobranca';

/**
 * "Enviar lembrete pelo WhatsApp" em lote (30/11): a fila abre UM WhatsApp por vez, na ordem da lista, sempre com a mensagem
 * que `GET /cobrancas/{id}/lembretes` devolve (o app nunca escreve o texto). Cada cobrança vira um passo: o link `wa.me`
 * pronto ou o motivo de pular (sem telefone, aluno inativo, cobrança que já não está em aberto, aluno anonimizado).
 * Nada é registrado como enviado: quem envia é o treinador, no WhatsApp. Funções puras.
 */
export type PassoDaFila = { link: string } | { motivo: string };

export const MOTIVO_SEM_MENSAGEM = 'Sem mensagem: a cobrança não está mais em aberto ou o aluno foi anonimizado.';

export function passoDaFila(dados: LembretesDaCobranca): PassoDaFila {
  const botao = botaoDoWhatsApp(dados);
  if (botao?.link) return { link: botao.link };
  return { motivo: botao?.motivo ?? MOTIVO_SEM_MENSAGEM };
}

/** "Abertos: 2 de 5 · Pulados: 1" para o painel de progresso (anunciado). */
export function progressoDaFila(abertos: number, pulados: number, total: number): string {
  return `Abertos: ${abertos} de ${total}${pulados > 0 ? ` · Pulados: ${pulados}` : ''}`;
}
