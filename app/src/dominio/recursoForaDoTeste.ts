/**
 * Teste grátis (hotfix de 15/12): logo, importação assistida e IA ficam para depois da assinatura. A tela usa o `emTeste` do
 * `GET /eu` para avisar antes e, se a API recusar mesmo assim (403 `RECURSO_FORA_DO_TESTE`), mostra o mesmo aviso no lugar do erro.
 */
export const CODIGO_FORA_DO_TESTE = 'RECURSO_FORA_DO_TESTE';
export const MENSAGEM_FORA_DO_TESTE = 'Disponível depois de assinar um plano.';

/** O erro é a recusa do teste grátis? (estrutural, para a regra não depender do pacote de erros) */
export function erroForaDoTeste(erro: unknown): boolean {
  return typeof erro === 'object' && erro !== null && (erro as { codigo?: unknown }).codigo === CODIGO_FORA_DO_TESTE;
}
