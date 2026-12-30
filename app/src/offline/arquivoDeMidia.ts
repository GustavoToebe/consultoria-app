import { Directory, File, Paths, UploadType } from 'expo-file-system';

import type { TipoDeMidia } from '../dominio/midiaDoTreino';
import { novoUid } from '../dominio/uid';
import { excluirDoBackup } from './excluirDoBackup';

/**
 * Celular: foto e vídeo do treino ficam na pasta privada do app (nunca na galeria) até o servidor aceitá-los. Uma pasta
 * por usuário; conta excluída e fila vencida a apagam inteira. O nome do arquivo é só um
 * identificador sorteado. No iPhone a pasta `midias` fica fora do backup do iCloud (foto de corpo é dado sensível).
 */

const raiz = () => new Directory(Paths.document, 'midias');
const pasta = (usuarioId: string) => new Directory(raiz(), usuarioId);

function extensaoDe(uri: string, tipo: TipoDeMidia): string {
  const achada = /\.([a-z0-9]{2,4})(?:\?|$)/i.exec(uri)?.[1]?.toLowerCase();
  return achada ?? (tipo === 'FOTO' ? 'jpg' : 'mp4');
}

/**
 * Copia o arquivo escolhido para a pasta privada do usuário e devolve o endereço guardado. A origem só é apagada quando é
 * cópia nossa do seletor (dentro do cache do app): um arquivo da galeria do aluno nunca é tocado.
 */
export async function guardarMidiaLocal(usuarioId: string, origemUri: string, tipo: TipoDeMidia, _arquivo?: Blob | null): Promise<string> {
  const destino = pasta(usuarioId);
  destino.create({ intermediates: true, idempotent: true });
  await excluirDoBackup(raiz().uri);
  const arquivo = new File(destino, `${novoUid()}.${extensaoDe(origemUri, tipo)}`);
  new File(origemUri).copy(arquivo);
  if (origemUri.startsWith(Paths.cache.uri)) apagarMidiaLocal(origemUri);
  return arquivo.uri;
}

export function midiaLocalDisponivel(uri: string): boolean {
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

/** Só a web guarda o arquivo em memória e no IndexedDB; no celular ele está sempre no disco. */
export const arquivoEmMemoria = (_uri: string): Blob | null => null;
export const midiaSoNaAba = async (): Promise<boolean> => false;
export const guardarSoNaAba = (_uri: string, _arquivo: Blob): void => undefined;
export const carregarMidiaLocal = async (_uri: string): Promise<void> => undefined;
export const conciliarMidiasLocais = async (_usuarioId: string, _emUso: () => Promise<readonly string[]>): Promise<void> => undefined;
export const apagarMidiasVencidas = async (_retidos?: readonly string[], _vencidos?: readonly string[]): Promise<void> => undefined;

export function apagarMidiaLocal(uri: string): void {
  try {
    const arquivo = new File(uri);
    if (arquivo.exists) arquivo.delete();
  } catch {
    // Arquivo que já saiu do cache ou fora do alcance do app: nada a apagar.
  }
}

export async function apagarTodasAsMidiasLocais(usuarioId: string): Promise<void> {
  const destino = pasta(usuarioId);
  if (destino.exists) destino.delete();
}

/**
 * PUT dos bytes direto no bucket, lendo do disco (um vídeo de 25 MB não passa pela memória do JavaScript). É o endereço
 * pré-assinado do bucket: NUNCA o cliente da API, para o token e o cookie nossos não irem para lá. Devolve o status HTTP.
 */
export async function enviarVideoAoBucket(uri: string, url: string, cabecalhos: Record<string, string>, contentType: string): Promise<number> {
  const resposta = await new File(uri).upload(url, {
    httpMethod: 'PUT',
    uploadType: UploadType.BINARY_CONTENT,
    headers: cabecalhos,
    mimeType: contentType,
    sessionType: 'foreground',
  });
  return resposta.status;
}
