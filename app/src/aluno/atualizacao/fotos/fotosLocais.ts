import { Directory, File, Paths } from 'expo-file-system';

import { bytesDoBlob } from '../../../api/bytesDoBlob';
import { novoUid } from '../../../dominio/uid';
import { excluirDoBackup } from '../../../offline/excluirDoBackup';

/**
 * Celular: a foto tirada sem internet fica na pasta privada do app (nunca na galeria) até a atualização ser enviada. Uma
 * pasta por usuário; sair da conta apaga tudo. O nome do arquivo é só um identificador sorteado. No iPhone a pasta `fotos`
 * inteira fica fora do backup do iCloud (foto de corpo é dado sensível).
 */
export const fotosLocaisDisponiveis = true;

const raiz = () => new Directory(Paths.document, 'fotos');
const pasta = (usuarioId: string) => new Directory(raiz(), usuarioId);

/** Move a foto já reduzida (sem EXIF) para a pasta privada do usuário e devolve o nome guardado. */
export async function guardarFotoLocal(usuarioId: string, origemUri: string): Promise<string> {
  const destino = pasta(usuarioId);
  destino.create({ intermediates: true, idempotent: true });
  // A cada foto, porque a pasta pode ter sido apagada e criada de novo; antes de a foto entrar nela.
  await excluirDoBackup(raiz().uri);
  const nome = `${novoUid()}.jpg`;
  new File(origemUri).move(new File(destino, nome));
  return nome;
}

export const uriDaFotoLocal = (usuarioId: string, nome: string) => new File(pasta(usuarioId), nome).uri;

export const fotoLocalExiste = (usuarioId: string, nome: string) => new File(pasta(usuarioId), nome).exists;

export async function apagarFotoLocal(usuarioId: string, nome: string): Promise<void> {
  const arquivo = new File(pasta(usuarioId), nome);
  if (arquivo.exists) arquivo.delete();
}

/** Os bytes de um arquivo do aparelho (a cópia do seletor), só para ler a data da foto. */
export const lerArquivo = (uri: string): Promise<Uint8Array> => new File(uri).bytes();

/** Apaga o arquivo de uma origem temporária (cache do seletor ou da câmera). Falha não importa. */
export async function apagarTemporaria(uri: string): Promise<void> {
  try {
    const arquivo = new File(uri);
    if (arquivo.exists) arquivo.delete();
  } catch {
    // Arquivo que já saiu do cache.
  }
}

/**
 * Foto já enviada que o aluno vai ajustar de novo: os bytes baixados vão para um arquivo na pasta privada (fora da galeria
 * e do backup), que o manipulador abre; `descartar` o apaga (ao usar, trocar ou fechar o ajuste; o "Sair" apaga a pasta).
 */
export async function abrirParaAjustar(usuarioId: string, foto: Blob): Promise<{ uri: string; descartar: () => Promise<void> }> {
  const destino = pasta(usuarioId);
  destino.create({ intermediates: true, idempotent: true });
  await excluirDoBackup(raiz().uri);
  const arquivo = new File(destino, `${novoUid()}.jpg`);
  arquivo.write(new Uint8Array(await bytesDoBlob(foto)));
  return { uri: arquivo.uri, descartar: () => apagarTemporaria(arquivo.uri) };
}

export async function apagarTodasAsFotosLocais(usuarioId: string): Promise<void> {
  const destino = pasta(usuarioId);
  if (destino.exists) destino.delete();
}
