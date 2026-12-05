import { codigoApi, erroDeConexao } from '@plataforma/web';

/**
 * Como a página pública da anamnese reage a cada erro da API. `invalido` = o 404 único (código inexistente, já usado, renovado
 * pelo treinador ou anamnese dispensada): a página troca para "Link inválido ou já usado", sem dizer qual caso foi.
 */
export type ErroDaAnamnesePublica = 'invalido' | 'limite' | 'sem-internet' | 'versao' | 'outro';

export function tipoDoErroDaAnamnese(erro: unknown): ErroDaAnamnesePublica {
  if (erroDeConexao(erro)) return 'sem-internet';
  const status = typeof erro === 'object' && erro !== null && 'status' in erro ? (erro as { status: unknown }).status : null;
  if (status === 404) return 'invalido';
  if (status === 429) return 'limite';
  if (codigoApi(erro) === 'ANAMNESE_VERSAO_DIFERENTE') return 'versao';
  return 'outro';
}

export const TEXTO_LINK_INVALIDO = { titulo: 'Link inválido ou já usado', texto: 'Peça um novo ao seu treinador.' } as const;
// shortcut: o cliente da API não repassa o Retry-After, então o texto não diz quantos minutos; trocar quando o ErroApi trouxer o cabeçalho.
export const TEXTO_MUITAS_TENTATIVAS = 'Muitas tentativas. Tente de novo em alguns minutos.';
export const TEXTO_SEM_INTERNET = 'Sem internet. Suas respostas continuam nesta página: confira a conexão e tente de novo.';
export const TEXTO_VERSAO_DIFERENTE = 'O questionário mudou enquanto você respondia. Confira as respostas e envie de novo.';
