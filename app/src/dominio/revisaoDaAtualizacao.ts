import type { FaixaDeLargura } from '../tema/tokens';

/**
 * Medidas da revisão da atualização pelo treinador (bloco D, 2.2 de `docs/planos/orientacoes-de-design-26-11.md`). A faixa é
 * a da `Tela` (a área ao lado do menu); quem decide lado a lado ou empilhado continua sendo `arranjoPrincipalComApoio` (952 de área: ~1224 de janela com o menu
 * aberto, ~1056 com ele recolhido; abaixo, uma coluna só).
 */

/**
 * Coluna do feedback: 360 até a `normal`, 400 na `larga` e 440 na `ultralarga`. A composição ocupa a área toda (07/12, "sem
 * faixa vazia"): a principal flexível, sem teto. As três colunas (Respostas · Prescrição · Feedback) vêm do "Ver ao lado" (11/12).
 */
export function apoioDaRevisao(faixa: FaixaDeLargura): number {
  if (faixa === 'ultralarga') return 440;
  return faixa === 'larga' ? 400 : 360;
}

export type AbaDaRevisao = 'respostas' | 'evolucao' | 'prescricao';

/**
 * Janela a partir da qual a "Prescrição no envio" pode ficar ao lado das Respostas ("Ver ao lado", 11/12). Exceção à 4.10
 * (medir a área, não a janela): o pedido fixa a largura da tela; com o menu aberto, 1600 de janela dá ~1328 de área, onde
 * Respostas e prescrição ficam com ~450 cada ao lado do feedback.
 */
export const JANELA_PARA_VER_AO_LADO = 1600;

/** "Ver ao lado" só com a composição lado a lado (feedback à direita) e a janela de 1600 ou mais; abaixo disso, só a aba. */
export const verAoLadoDisponivel = (larguraDaJanela: number, ladoALado: boolean): boolean =>
  ladoALado && larguraDaJanela >= JANELA_PARA_VER_AO_LADO;

/**
 * Abas da revisão pela URL (`?aba=evolucao`, `?aba=prescricao`): Evolução só se a pessoa vê algum cartão dela; "Prescrição no
 * envio" só se ela vê algum tipo do prescrito e a prescrição não está ao lado das Respostas (aí a aba some e o endereço dela
 * abre as Respostas, com a prescrição ao lado). Qualquer outro valor (ou sem a aba) abre as Respostas.
 */
export function abaDaRevisao(valor: string | string[] | undefined, o: { evolucao: boolean; prescricao: boolean; aoLado: boolean }): { ativa: AbaDaRevisao; abas: AbaDaRevisao[] } {
  const abas: AbaDaRevisao[] = ['respostas'];
  if (o.evolucao) abas.push('evolucao');
  if (o.prescricao && !o.aoLado) abas.push('prescricao');
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  return { ativa: abas.find((a) => a !== 'respostas' && a === bruto) ?? 'respostas', abas };
}
