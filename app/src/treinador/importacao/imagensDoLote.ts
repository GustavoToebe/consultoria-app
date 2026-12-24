import { ImageManipulator } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { abrirNoNavegador, type FotoAberta } from '../../aluno/atualizacao/fotos/abrirNoNavegador';
import { apagarTemporaria } from '../../aluno/atualizacao/fotos/fotosLocais';
import { prepararFoto } from '../../aluno/atualizacao/fotos/prepararFoto';
import { BYTES_POR_ARQUIVO, MENSAGEM_IMAGEM_NAO_CONVERTIDA, nomeEmJpg } from '../../dominio/importacaoAssistida';
import type { ArquivoEscolhido } from './formularioDaImportacao';

/** Do maior para o menor: o print comum (até 4096 px) mantém o tamanho e só é recomprimido, para o texto continuar legível. */
const LADOS = [4096, 2560, 2048] as const;

/** A galeria do celular, várias de uma vez e na ordem tocada. Lista vazia = a pessoa desistiu. */
export async function escolherDaGaleria(vagas: number): Promise<ArquivoEscolhido[]> {
  const r = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: vagas, orderedSelection: true, quality: 1, exif: false,
  });
  if (r.canceled) return [];
  return r.assets.map((a, i) => {
    const type = a.mimeType ?? 'image/jpeg';
    const nome = a.fileName ?? `imagem-${i + 1}.${type.split('/')[1].replace('jpeg', 'jpg')}`;
    return { nome, tamanho: a.fileSize, parte: { uri: a.uri, name: nome, type } };
  });
}

/** Uma foto da ficha pela câmera. `null` = sem permissão; lista vazia = a pessoa desistiu. */
export async function tirarFoto(): Promise<ArquivoEscolhido[] | null> {
  if (!(await ImagePicker.requestCameraPermissionsAsync()).granted) return null;
  const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1, exif: false });
  if (r.canceled) return [];
  return r.assets.map((a) => {
    const nome = a.fileName ?? `foto-${Date.now()}.jpg`;
    return { nome, tamanho: a.fileSize, parte: { uri: a.uri, name: nome, type: a.mimeType ?? 'image/jpeg' } };
  });
}

/** JPG novo (sem EXIF) dentro dos 900 KB, feito no aparelho e girado `giro` graus. O que o aparelho não abre volta com `falha`. */
// shortcut: fundo transparente (WebP exportado de documento) vira preto no JPG; print de celular é opaco. Se aparecer, pintar de branco antes.
export async function converterParaJpg(a: ArquivoEscolhido, giro = 0): Promise<ArquivoEscolhido & { falha?: string }> {
  const web = Platform.OS === 'web';
  const origem = web ? URL.createObjectURL(a.parte as Blob) : (a.parte as { uri: string }).uri;
  let aberta: FotoAberta | null = null;
  try {
    // O Chrome não abre HEIC: o mesmo decodificador das fotos do aluno. O celular abre sozinho.
    if (web && /\.hei[cf]$/i.test(a.nome)) aberta = await abrirNoNavegador({ uri: origem, width: 0, height: 0, file: a.parte as Blob }, LADOS[0]);
    const contexto = ImageManipulator.manipulate(aberta?.uri ?? origem);
    if (giro) contexto.rotate(giro);
    const imagem = await contexto.renderAsync();
    const foto = await prepararFoto(imagem, imagem.width, imagem.height, { lados: LADOS, bytesMaximo: BYTES_POR_ARQUIVO });
    const nome = nomeEmJpg(a.nome);
    // A cópia do seletor tem o EXIF original: não fica no cache.
    if (!web) await apagarTemporaria(origem);
    return { nome, tamanho: foto.bytes, parte: web ? foto.arquivo! : { uri: foto.uri, name: nome, type: 'image/jpeg' } };
  } catch {
    return { ...a, falha: MENSAGEM_IMAGEM_NAO_CONVERTIDA };
  } finally {
    aberta?.liberar();
    if (web) URL.revokeObjectURL(origem);
  }
}

/** Apaga do cache do celular as cópias já enviadas ou descartadas (print tem dado de aluno). Na web é só memória. */
export async function descartarImagens(arquivos: readonly ArquivoEscolhido[]): Promise<void> {
  if (Platform.OS === 'web') return;
  for (const a of arquivos) await apagarTemporaria((a.parte as { uri: string }).uri);
}
