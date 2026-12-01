/**
 * O botão principal da divisão (tela do dia e treino da divisão na web larga), decisão do Gustavo de 01/12: com o treino de
 * HOJE concluído (qualquer resultado, "Fiz tudo" ou "Fiz em parte") o principal é "Ver resumo" e o antigo "Começar treino"
 * desce a secundário, "Treinar de novo" (só quando ainda há exercício por fazer: com tudo marcado não havia "Começar");
 * começado e não concluído (ou reaberto) é "Continuar"; sem nada começado, "Começar treino". Conclusão de outro dia não
 * muda o principal. Sem exercício por fazer e sem conclusão de hoje, não há principal (como antes).
 */
export type AcaoPrincipalDaDivisao = 'COMECAR' | 'CONTINUAR' | 'VER_RESUMO';

export interface EstadoDaDivisao {
  /** Dia da divisão na tela e o "hoje" do aparelho. */
  data: string;
  hoje: string;
  /** Há conclusão gravada e valendo para esta divisão nesta data (`sessaoConcluidaDe(...)?.concluida`). */
  concluida: boolean;
  /** O treino já começou: série marcada, ou "Começar treino" tocado neste dia (o treino em andamento é este). */
  comecado: boolean;
  /** Ainda há exercício com série por fazer. */
  temPendente: boolean;
}

export function acaoPrincipalDaDivisao(e: EstadoDaDivisao): { principal: AcaoPrincipalDaDivisao | null; treinarDeNovo: boolean } {
  if (e.concluida && e.data === e.hoje) return { principal: 'VER_RESUMO', treinarDeNovo: e.temPendente };
  if (!e.temPendente) return { principal: null, treinarDeNovo: false };
  return { principal: e.comecado ? 'CONTINUAR' : 'COMECAR', treinarDeNovo: false };
}
