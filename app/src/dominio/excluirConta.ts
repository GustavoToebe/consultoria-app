import type { CredencialDaExclusao } from '../api/tipos';
import { codigoCompleto, normalizarCodigoOtp, TAMANHO_DO_CODIGO } from './otpAluno';
import { CARDIO_EM_ANDAMENTO, descreverNaoEnviados, textoDosDigitados, type OutrosNaoEnviados } from './treinosNaoEnviados';

/**
 * "Excluir minha conta" do aluno (App Store 5.1.1(v), LGPD). A API confere de novo a palavra e a senha
 * (`ExclusaoDeContaService`): aqui só se decide quando o botão final libera e o que a tela explica.
 */

/** A palavra que o aluno digita. Igual a `ExclusaoDeContaService.CONFIRMACAO` na API. */
export const PALAVRA_DE_CONFIRMACAO = 'EXCLUIR';

/** O mesmo teste do servidor: sem espaços nas pontas e sem diferenciar maiúsculas de minúsculas. */
export function confirmouExclusao(digitado: string): boolean {
  return digitado.trim().toLocaleUpperCase('pt-BR') === PALAVRA_DE_CONFIRMACAO;
}

/** O botão final só libera com a senha preenchida e a palavra certa; o texto diz o que falta. */
export function motivoParaNaoExcluir(senha: string, digitado: string): string | null {
  if (!senha) return 'Digite a sua senha.';
  if (!confirmouExclusao(digitado)) return `Digite ${PALAVRA_DE_CONFIRMACAO} para confirmar.`;
  return null;
}

/**
 * Como o aluno prova quem é (04/12, D6): com senha definida, a senha (ou, se preferir, o código do e-mail); sem senha, só o
 * código de 6 dígitos (`POST /aluno/conta/excluir/codigo`). `temSenha` nulo (ainda não se sabe) vale como com senha: a API confere.
 */
export type FormaDeConfirmarExclusao = 'SENHA' | 'CODIGO';
export const formaDeConfirmarExclusao = (temSenha: boolean | null | undefined): FormaDeConfirmarExclusao => (temSenha === false ? 'CODIGO' : 'SENHA');

/** O botão final com a forma escolhida: a credencial preenchida (senha ou código completo) e a palavra certa. */
export function motivoParaNaoExcluirCom(forma: FormaDeConfirmarExclusao, credencial: string, digitado: string): string | null {
  if (forma === 'SENHA') return motivoParaNaoExcluir(credencial, digitado);
  if (!codigoCompleto(credencial)) return `Digite o código de ${TAMANHO_DO_CODIGO} dígitos que enviamos ao seu e-mail.`;
  if (!confirmouExclusao(digitado)) return `Digite ${PALAVRA_DE_CONFIRMACAO} para confirmar.`;
  return null;
}

/** O que vai a `SessaoProvider.excluirConta`: `{senha}` (como digitada, nunca cortada) ou `{codigoOtp}` (só os 6 dígitos). */
export const credencialDaExclusao = (forma: FormaDeConfirmarExclusao, valor: string): CredencialDaExclusao =>
  (forma === 'SENHA' ? { senha: valor } : { codigoOtp: normalizarCodigoOtp(valor) });

export const AVISO_DO_CODIGO_DA_EXCLUSAO = `Enviamos um código de ${TAMANHO_DO_CODIGO} dígitos para o seu e-mail. Digite-o abaixo para confirmar.`;

/** O que acontece, em linguagem simples. Mudou a anonimização na API? Revise este texto. */
export const EXPLICACAO_DA_EXCLUSAO =
  'Isso não tem volta. Seu nome, e-mail e senha, o peso, a dieta, as respostas das atualizações e da anamnese, ' +
  'as observações dos treinos e as fotos são apagados. Os treinos e as cargas e repetições que você registrou ficam ' +
  'com a consultoria, sem o seu nome. Você sai deste e de todos os aparelhos e não consegue mais entrar com este e-mail.';

/** Registros deste aparelho que ainda não chegaram ao treinador também se perdem: avisa só quando existem. */
export function avisoDeNaoEnviados(treinos: number, diasDeMobilidade = 0, diasDeAgua = 0, outros: OutrosNaoEnviados = {}): string | null {
  const d = descreverNaoEnviados(treinos, diasDeMobilidade, diasDeAgua, outros);
  const envio = d ? `Você tem ${d.texto} ainda não ${d.enviado} neste aparelho; ${d.ele} também ${d.sera}.` : null;
  const cardio = outros.cardioEmAndamento ? `Você tem ${CARDIO_EM_ANDAMENTO}, neste aparelho; ele também será apagado.` : null;
  const digitado = outros.digitados ? `Você tem ${textoDosDigitados(outros.digitados)} neste aparelho, que também será apagado.` : null;
  return [envio, digitado, cardio].filter(Boolean).join(' ') || null;
}
