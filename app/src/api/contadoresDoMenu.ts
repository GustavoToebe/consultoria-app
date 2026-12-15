import { requisicao } from './cliente';

/**
 * `GET /painel/contadores-menu` (`PainelService.ContadoresDoMenu`): só números, sem nome nem id. Cada um vem `null` (nunca
 * zero) sem a permissão da tela dele: `atualizacoesParaRevisar` com PAINEL_VER + ATUALIZACAO_LER + ALUNO_SENSIVEL_LER e
 * `inscricoesNovas` com INSCRICAO_LER; `semRegistro` (14/12) com PAINEL_VER + REGISTRO_LER + ALUNO_LER, a mesma regra do cartão
 * "Sem registro" no escopo (`meus`) e nos dias (`dias`, a preferência `diasSemRegistro`) que o app manda.
 */
export interface ContadoresDoMenu {
  atualizacoesParaRevisar: number | null;
  inscricoesNovas: number | null;
  semRegistro?: number | null;
}

export const contadoresDoMenu = (meus = false, dias = 7) => requisicao<ContadoresDoMenu>(`/painel/contadores-menu?meus=${meus}&dias=${dias}`);
