import { colunasComPrevia, type ColunasComPrevia, LARGURA_DO_INDICE_DO_EDITOR, larguraDoBlocoComPrevia } from './colunasDoEditor';
import { LIMIAR_DAS_TRES_COLUNAS } from './indiceDoQuestionario';

/**
 * Teto do bloco do editor de mobilidade (plano e modelo; Gustavo, 28/11): a soma dos máximos da linha índice | editor |
 * prévia (2428), a mesma do questionário. Em Automática a área que passa disso vira margem igual dos dois lados.
 */
export const BLOCO_DA_MOBILIDADE = larguraDoBlocoComPrevia();

/**
 * Larguras da linha índice | seção | prévia para a largura medida da linha (web, duas colunas), pela regra dos editores com
 * prévia (`colunasComPrevia`: índice de 260, vãos de 24, seção até 1400, prévia de 440 a 720). A prévia entra no mesmo
 * limiar do questionário (1440 de linha); abaixo, só índice + seção (prévia 0). Sem medida, `null` (vale o palpite da tela).
 */
export function colunasDaMobilidade(linha: number | null): ColunasComPrevia | null {
  if (linha === null) return null;
  return colunasComPrevia(linha, LARGURA_DO_INDICE_DO_EDITOR, linha >= LIMIAR_DAS_TRES_COLUNAS);
}

/**
 * A seção em edição (a do inspetor) e o alvo da prévia: a escolhida, se ainda existe; senão a primeira (a escolhida saiu,
 * o modelo foi trocado); `null` sem seções.
 */
export function secaoEmEdicao<S extends { uid: string }>(secoes: readonly S[], escolhidaUid: string | null): S | null {
  return secoes.find((s) => s.uid === escolhidaUid) ?? secoes[0] ?? null;
}
