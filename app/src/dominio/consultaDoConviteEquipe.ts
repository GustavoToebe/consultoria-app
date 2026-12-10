import { ErroApi, codigoApi } from '@plataforma/web';

import {
  segundosDoRetryAfter, TAMANHO_DO_CODIGO, TEXTO_CODIGO_INVALIDO, TEXTO_MUITAS_TENTATIVAS_DO_CODIGO, textoDeTentarDeNovo, textoDoErroDoOtp,
  VALIDADE_DO_CODIGO_EM_MINUTOS,
} from './otpAluno';

/** Aviso do convite de equipe quando a marca da consultoria não carregou por falha (rede, servidor ou limite). */
export const AVISO_CONSULTA_DO_CONVITE = 'Não deu para carregar os dados da consultoria agora. Você ainda pode aceitar o convite.';

/**
 * A consulta da marca (`POST /publico/convites-equipe/consultar`) falhou por algo que pode passar (sem conexão, servidor
 * fora, tempo esgotado ou limite de tentativas)? Aí a tela avisa e oferece "Tentar de novo". Convite inválido, vencido ou
 * já aceito (404) e as outras recusas do pedido não avisam: a tela segue sem a marca, como antes (passo 15 da auditoria
 * do treinador, Gustavo 03/11). Aceitar continua liberado nos dois casos.
 */
export function consultaDoConviteFalhou(erro: unknown): boolean {
  if (!(erro instanceof ErroApi)) return true;
  return erro.status === 0 || erro.status === 408 || erro.status === 429 || erro.status >= 500;
}

// ---- Código de 6 dígitos do aceite (o link sozinho não aceita) ----

/** O aceite pede o código do e-mail? Só o convite da Central diz que não; sem a consulta (falhou), a tela oferece o código. */
export const pedeCodigoDoEmail = (consulta: { exigeCodigo: boolean } | null): boolean => consulta?.exigeCodigo !== false;

/** Texto acima do código: para onde ele vai (o e-mail vem mascarado da API) e, depois de enviado, quanto tempo vale. */
export function textoDoCodigoDoEmail(emailMascarado: string | null, enviado: boolean): string {
  const destino = emailMascarado ?? 'o e-mail convidado';
  return enviado
    ? `Enviamos um código de ${TAMANHO_DO_CODIGO} dígitos para ${destino}. Ele vale por ${VALIDADE_DO_CODIGO_EM_MINUTOS} minutos.`
    : `Para confirmar que o e-mail é seu, enviamos um código de ${TAMANHO_DO_CODIGO} dígitos para ${destino}.`;
}

export const TEXTO_ENVIO_DO_CODIGO_INDISPONIVEL = 'O envio do código por e-mail não está disponível agora. Tente de novo mais tarde.';
/** 429 `CODIGO_LIMITE_DIARIO`: o e-mail convidado errou o código demais hoje; nem convite novo libera antes de 24 h. */
export const TEXTO_LIMITE_DIARIO_DO_CODIGO = 'Muitas tentativas hoje. Tente amanhã ou peça um novo convite.';
export const TEXTO_PECA_O_CODIGO = `Toque em Enviar código e digite os ${TAMANHO_DO_CODIGO} dígitos que chegarem no e-mail.`;

/**
 * Por que o envio do código não saiu. 429 (o reenvio antes de 60 s, 5 pedidos na hora ou o limite por IP) traz os segundos do
 * `Retry-After`, para a tela contar até poder pedir outro; o 429 do teto do dia (`CODIGO_LIMITE_DIARIO`) só avisa, sem contagem de
 * horas; 503 é o envio de e-mail fora; o resto (convite inválido, sem conexão) é o texto da API.
 */
export function erroDoEnvioDoCodigo(erro: unknown, retryAfter: string | null): { texto: string; segundos: number | null } {
  if (codigoApi(erro) === 'CODIGO_INDISPONIVEL') return { texto: TEXTO_ENVIO_DO_CODIGO_INDISPONIVEL, segundos: null };
  if (codigoApi(erro) === 'CODIGO_LIMITE_DIARIO') return { texto: TEXTO_LIMITE_DIARIO_DO_CODIGO, segundos: null };
  if (erro instanceof ErroApi && erro.status === 429) {
    const segundos = segundosDoRetryAfter(retryAfter);
    return { texto: segundos === null ? TEXTO_MUITAS_TENTATIVAS_DO_CODIGO : `Aguarde para pedir outro código. ${textoDeTentarDeNovo(segundos)}`, segundos };
  }
  return { texto: textoDoErroDoOtp(erro), segundos: null };
}

/** O aceite recusou o código do e-mail (400 `CODIGO_INVALIDO`: errado, vencido, já trocado ou ausente)? O texto vai ao campo. */
export const erroDoCodigoNoAceite = (erro: unknown): string | null => (codigoApi(erro) === 'CODIGO_INVALIDO' ? TEXTO_CODIGO_INVALIDO : null);
