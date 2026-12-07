import type { FaixaDeLargura } from '../tema/tokens';

/**
 * Medidas da revisão da atualização pelo treinador (bloco D, 2.2 de `docs/planos/orientacoes-de-design-26-11.md`). A faixa é
 * a da `Tela` (a área ao lado do menu); quem decide lado a lado ou empilhado continua sendo `arranjoPrincipalComApoio` (952).
 */

/**
 * Apoio de 360 até a `normal`, 400 na `larga` e 440 na `ultralarga`. Passado à peça porque ela mediria a própria área, que
 * não é a da faixa da `Tela`. A composição ocupa a área toda (07/12, "sem faixa vazia"): a principal flexível, sem teto.
 * shortcut: as três colunas da `ultralarga` (Respostas · Prescrito · Feedback) são proposta ainda não confirmada pelo Gustavo;
 * enquanto isso, o apoio de 440 com o feedback em cima.
 */
export function apoioDaRevisao(faixa: FaixaDeLargura): number {
  if (faixa === 'ultralarga') return 440;
  return faixa === 'larga' ? 400 : 360;
}

export type AbaDaRevisao = 'respostas' | 'evolucao';

/** `?aba=evolucao` abre a Evolução, se a pessoa vê algum cartão dela; qualquer outro valor (ou sem a aba) abre as Respostas. */
export function abaDaRevisao(valor: string | string[] | undefined, temEvolucao: boolean): { ativa: AbaDaRevisao; abas: AbaDaRevisao[] } {
  const abas: AbaDaRevisao[] = temEvolucao ? ['respostas', 'evolucao'] : ['respostas'];
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  return { ativa: temEvolucao && bruto === 'evolucao' ? 'evolucao' : 'respostas', abas };
}
