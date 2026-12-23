/**
 * Web: não guarda imagem no navegador (nem localStorage nem IndexedDB). A foto só é anexada com internet e sobe na hora;
 * o que o rascunho guarda são os ids.
 */
export const fotosLocaisDisponiveis = false;

const semArquivoLocal = () => new Error('A web não guarda fotos no aparelho.');

export async function guardarFotoLocal(_usuarioId: string, _origemUri: string): Promise<string> {
  throw semArquivoLocal();
}
export const uriDaFotoLocal = (_usuarioId: string, _nome: string): string => {
  throw semArquivoLocal();
};
export const fotoLocalExiste = (_usuarioId: string, _nome: string) => false;
export async function apagarFotoLocal(_usuarioId: string, _nome: string): Promise<void> {}
export async function lerArquivo(_uri: string): Promise<Uint8Array> {
  throw semArquivoLocal();
}
export async function apagarTemporaria(_uri: string): Promise<void> {}
export async function apagarTodasAsFotosLocais(_usuarioId: string): Promise<void> {}

/** Foto já enviada que o aluno vai ajustar de novo: só na memória (`blob:`), solta em `descartar`. */
export async function abrirParaAjustar(_usuarioId: string, foto: Blob): Promise<{ uri: string; descartar: () => Promise<void> }> {
  const uri = URL.createObjectURL(foto);
  return { uri, descartar: async () => URL.revokeObjectURL(uri) };
}
