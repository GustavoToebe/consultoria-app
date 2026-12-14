import { requisicao } from './cliente';

/**
 * `GET /painel/contadores-menu` (`PainelService.ContadoresDoMenu`): só números, sem nome nem id. Cada um vem `null` (nunca
 * zero) sem a permissão da tela dele: `atualizacoesParaRevisar` com PAINEL_VER + ATUALIZACAO_LER + ALUNO_SENSIVEL_LER e
 * `inscricoesNovas` com INSCRICAO_LER.
 */
export interface ContadoresDoMenu {
  atualizacoesParaRevisar: number | null;
  inscricoesNovas: number | null;
}

export const contadoresDoMenu = () => requisicao<ContadoresDoMenu>('/painel/contadores-menu');
