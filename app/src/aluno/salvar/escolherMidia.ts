import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { segundosDoVideo, type MidiaEscolhida } from '../../dominio/salvarTreino';
import { novoUid } from '../../dominio/uid';
import { escolherFotos, type OrigemDaFoto } from '../atualizacao/fotos/prepararFoto';

/**
 * Seletores da mídia do treino. Foto: a mesma redução da atualização (JPEG ≤ 1 MB, sem EXIF; `prepararFoto`). Vídeo: só da
 * galeria (gravar pede o microfone, bloqueado no `app.json`), com o preset de exportação mais baixo que o iOS oferece
 * (o Android não comprime no seletor); a duração e o tamanho são conferidos por quem chama (`problemaDaMidia`).
 */

export async function escolherFotosDoTreino(origem: OrigemDaFoto, vagas: number): Promise<{ midias: MidiaEscolhida[]; recusa: string | null }> {
  const { fotos, recusa } = await escolherFotos(origem, vagas);
  return {
    midias: fotos.map((f) => ({ id: novoUid(), tipo: 'FOTO', uri: f.uri, tamanho: f.bytes, duracaoSegundos: null, arquivo: f.arquivo })),
    recusa,
  };
}

/** Tamanho do arquivo quando o seletor não informa (no celular, `file://`). */
async function tamanhoDe(uri: string): Promise<number> {
  return (await (await fetch(uri)).blob()).size;
}

/** `null` = a pessoa desistiu. */
export async function escolherVideoDoTreino(): Promise<MidiaEscolhida | null> {
  const r = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['videos'],
    allowsMultipleSelection: false,
    videoMaxDuration: 30,
    videoExportPreset: ImagePicker.VideoExportPreset.LowQuality,
    videoQuality: ImagePicker.UIImagePickerControllerQualityType.Low,
  });
  const asset = r.canceled ? null : r.assets[0];
  if (!asset) return null;
  const web = Platform.OS === 'web';
  const segundos = segundosDoVideo(asset.duration, web);
  return {
    id: novoUid(),
    tipo: 'VIDEO',
    uri: asset.uri,
    tamanho: asset.fileSize ?? (await tamanhoDe(asset.uri)),
    duracaoSegundos: segundos,
    arquivo: web ? (asset.file ?? null) : null,
  };
}
