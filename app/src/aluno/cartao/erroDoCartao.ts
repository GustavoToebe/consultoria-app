/** Erro com texto para o aluno (o resto vira `NAO_GEROU`). */
export class ErroDoCartao extends Error {}

export const NAO_GEROU = 'Não foi possível gerar a imagem agora. Tente de novo.';

export function textoDoErroDoCartao(erro: unknown): string {
  return erro instanceof ErroDoCartao ? erro.message : NAO_GEROU;
}
