import { ErroApi } from '@plataforma/web';

import type { Papel } from '../api/tipos';

/** Código do 403 de consultoria bloqueada (login, renovação, aceite de convite e, no teste encerrado, rota fora da lista). */
export const CODIGO_ACESSO_BLOQUEADO = 'ACESSO_BLOQUEADO';
/** Motivo estruturado do bloqueio, em `fieldErrors[0].field` e no `bloqueio.motivo` do `GET /eu` (docs/integracao-central.md 4.1). */
export const MOTIVO_TESTE_ENCERRADO = 'TESTE_ENCERRADO';

/** O `GET /eu` diz que a pessoa só entra para assinar (o Administrador com o teste encerrado). */
export function soParaAssinar(eu: { bloqueio?: { motivo: string } | null }): boolean {
  return eu.bloqueio?.motivo === MOTIVO_TESTE_ENCERRADO;
}

/**
 * O erro é o 403 `ACESSO_BLOQUEADO` do teste encerrado? Para o Administrador, vem de uma rota fora da lista (a sessão passa a
 * mostrar a tela de bloqueio); para equipe e aluno, do login ou da renovação.
 */
export function ehTesteEncerrado(erro: unknown): boolean {
  return erro instanceof ErroApi && erro.status === 403 && erro.codigo === CODIGO_ACESSO_BLOQUEADO
    && erro.campos[0]?.field === MOTIVO_TESTE_ENCERRADO;
}

/** Texto de reserva quando o servidor não manda mensagem (o servidor sempre manda; isto só evita tela vazia). */
const TEXTO_PADRAO: Record<Papel, string> = {
  TREINADOR: 'O acesso desta consultoria está suspenso. Fale com o administrador da consultoria.',
  ALUNO: 'O acesso do seu treinador está suspenso. Fale com ele.',
};

/**
 * Mensagem da entrada recusada por consultoria bloqueada (qualquer 403 `ACESSO_BLOQUEADO`, do teste encerrado ou da chave
 * global), ou `null` se o erro é outro. A mensagem é a do servidor, que conhece o papel da conta (a entrada não: um aluno pode
 * usar a do treinador): a da equipe diz para falar com o administrador e a do aluno nunca fala de cobrança. Sem mensagem, o
 * texto de reserva do público da entrada.
 */
export function bloqueioDaEntrada(erro: unknown, publico: Papel): string | null {
  if (!(erro instanceof ErroApi) || erro.status !== 403 || erro.codigo !== CODIGO_ACESSO_BLOQUEADO) return null;
  const doServidor = erro.campos[0]?.message?.trim() || erro.message?.trim();
  return doServidor || TEXTO_PADRAO[publico];
}
