import { oferecerAvisoNoCelular } from '../../dominio/pushDoAluno';

/**
 * Quem registra o token do push da equipe (C7, R8, R9): celular e push ligado na plataforma (`GET /eu`), e quem recebe algum
 * aviso: os pontos de atenção (regras ligadas, `ATUALIZACAO_LER` + `ALUNO_SENSIVEL_LER`) ou os de interessado (`INSCRICAO_LER`).
 * A web nunca registra. Regra pura.
 */
export function recebePushDaEquipe(p: {
  os: string; pushHabilitado: boolean; regrasAtencaoHabilitada: boolean; podeVer: boolean; atendeInteressados?: boolean;
}): boolean {
  return oferecerAvisoNoCelular(p.os, p.pushHabilitado) && ((p.regrasAtencaoHabilitada && p.podeVer) || p.atendeInteressados === true);
}
