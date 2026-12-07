import { espaco, LARGURA_MAXIMA, type FaixaDeLargura } from '../tema/tokens';
import type { LarguraConteudo } from './preferencias';

/**
 * Resolve o `maxWidth` do conteúdo da `Tela` e do `TelaDoEditor`.
 * - **No painel do treinador (`noPainel`, regra "sem faixa vazia" de 07/12): nenhum teto declarado vale.** O conteúdo ocupa a
 *   área toda ao lado do menu; só a preferência "Limitada" (de quem a escolheu) põe o teto de `LARGURA_MAXIMA`.
 * Fora do painel (aluno, telas públicas):
 * - Telas declaradas abaixo de `LARGURA_MAXIMA` (formulários curtos de 640, aluno com o contêiner do treinador, sem teto próprio desde 27/11 (`TelaDoAluno`), editor de 1 coluna 1040) mantêm
 *   seu teto próprio em qualquer preferência.
 * - Listas, painéis e editores em 2 colunas (`= LARGURA_MAXIMA` ou sem limite explícito) ficam sem teto (`undefined`)
 *   quando a preferência é `AUTOMATICA`, e mantêm `LARGURA_MAXIMA` (1800 px) quando é `LIMITADA`.
 * - Largura declarada acima de `LARGURA_MAXIMA` é o teto natural do bloco (a soma dos máximos das colunas do editor da
 *   mobilidade, `larguraDoBlocoComPrevia`; o questionário não tem teto próprio desde 07/12): vale ela mesma em `AUTOMATICA` (as colunas crescem até o máximo e o resto vira
 *   margem igual dos dois lados) e `LARGURA_MAXIMA` em `LIMITADA`.
 */
export function larguraMaximaDoConteudo(largura: number | undefined, modo: LarguraConteudo, noPainel = false): number | undefined {
  if (noPainel) return modo === 'LIMITADA' ? LARGURA_MAXIMA : undefined;
  if (largura !== undefined && largura < LARGURA_MAXIMA) return largura;
  if (modo === 'LIMITADA') return LARGURA_MAXIMA;
  return largura !== undefined && largura > LARGURA_MAXIMA ? largura : undefined;
}

/**
 * Respiro lateral da `Tela`: sobe para `48 px` (`espaco(6)`) na faixa `ultralarga` (`>= 2400 px` de área útil),
 * preservando qualquer `folga` maior já pedida pela tela. Nas demais faixas mantém a `folga` original.
 */
export function respiroLateralDaTela(faixa: FaixaDeLargura, folga?: number): number | undefined {
  if (faixa === 'ultralarga') return Math.max(folga ?? espaco(2), espaco(6));
  return folga;
}
