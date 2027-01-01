/**
 * De quem é o envio que está sendo chamado agora (fila do aparelho ou fluxo de vários passos). O `requisicao` lê no ato,
 * só envia e só aceita a resposta com a sessão dessa pessoa, e manda o id no cabeçalho para a API conferir também.
 * Vale para a chamada feita na hora dentro de `chamar`: depois de um `await`, embrulhe a chamada seguinte de novo.
 */
let atual: string | null = null;

export const CABECALHO_DO_DONO = 'X-Dono-Do-Envio';
/** O código da API (409) e o do próprio app quando o envio não é de quem está com a sessão: o item fica na fila. */
export const CODIGO_DE_OUTRA_CONTA = 'ENVIO_DE_OUTRA_CONTA';

export function comoDono<T>(usuarioId: string | null | undefined, chamar: () => T): T {
  const antes = atual;
  atual = usuarioId ?? null;
  try {
    return chamar();
  } finally {
    atual = antes;
  }
}

export const donoDaChamada = (): string | null => atual;

let daSessao: () => string | null = () => null;
/** O cliente HTTP diz quem está com a sessão. */
export function informarSessao(ler: () => string | null): void {
  daSessao = ler;
}

/**
 * Para o fluxo de vários passos (foto e depois envio): guarda agora quem começou e devolve o `comoDono` dele, para nenhum
 * passo seguinte sair com o login de outra pessoa.
 */
export function doMesmoDono() {
  const dono = atual ?? daSessao();
  return <T>(chamar: () => T): T => comoDono(dono, chamar);
}
