import type { TipoDeMidia } from '../dominio/midiaDoTreino';

/**
 * Web: o navegador não guarda arquivo entre recarregamentos, então a mídia fica em memória (pelo `blob:` que o seletor
 * devolveu) e só sobrevive à aba aberta; depois de recarregar o item sai como `falhou` ("não está mais neste aparelho").
 */
const emMemoria = new Map<string, Blob>();

export async function guardarMidiaLocal(_usuarioId: string, origemUri: string, _tipo: TipoDeMidia, arquivo?: Blob | null): Promise<string> {
  if (arquivo) emMemoria.set(origemUri, arquivo);
  return origemUri;
}

export const midiaLocalDisponivel = (uri: string): boolean => emMemoria.has(uri);

export const arquivoEmMemoria = (uri: string): Blob | null => emMemoria.get(uri) ?? null;

export function apagarMidiaLocal(uri: string): void {
  emMemoria.delete(uri);
}

export function apagarTodasAsMidiasLocais(_usuarioId: string): void {
  emMemoria.clear();
}

/** O mesmo PUT no endereço do bucket, sem cookie nem token (`credentials: 'omit'`). */
export async function enviarVideoAoBucket(uri: string, url: string, cabecalhos: Record<string, string>, _contentType: string): Promise<number> {
  const arquivo = emMemoria.get(uri);
  if (!arquivo) return 0;
  const resposta = await fetch(url, { method: 'PUT', headers: cabecalhos, body: arquivo, credentials: 'omit' });
  return resposta.status;
}
