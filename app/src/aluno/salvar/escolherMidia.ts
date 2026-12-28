import { Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { cortarVideo, cortarVideoDisponivel } from '../../../modules/cortar-video';
import { type JanelaDeCorte, precisaCortar } from '../../dominio/cortarVideo';
import { segundosDoVideo, type MidiaEscolhida } from '../../dominio/salvarTreino';
import { novoUid } from '../../dominio/uid';
import { apagarMidiaLocal } from '../../offline/arquivoDeMidia';
import { comSeletor, escolherFotos, type OrigemDaFoto } from '../atualizacao/fotos/prepararFoto';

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

/** O vídeo como o seletor entregou, antes de qualquer corte. */
export interface VideoDaGaleria {
  uri: string;
  tamanho: number;
  duracaoSegundos: number | null;
  arquivo: Blob | null;
}

/**
 * `null` = a pessoa desistiu. Sem `videoMaxDuration`: o vídeo acima de 30 s chega inteiro, e quem chama decide entre abrir a
 * folha de corte (celular com o módulo `cortar-video`) e recusar (`problemaDaMidia`, caso da web).
 */
export async function escolherVideoDaGaleria(): Promise<VideoDaGaleria | null> {
  const r = await comSeletor(() => ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['videos'],
    allowsMultipleSelection: false,
    videoExportPreset: ImagePicker.VideoExportPreset.LowQuality,
    videoQuality: ImagePicker.UIImagePickerControllerQualityType.Low,
  }));
  const asset = r.canceled ? null : r.assets[0];
  if (!asset) return null;
  const web = Platform.OS === 'web';
  return {
    uri: asset.uri,
    tamanho: asset.fileSize ?? (await tamanhoDe(asset.uri)),
    duracaoSegundos: segundosDoVideo(asset.duration, web),
    arquivo: web ? (asset.file ?? null) : null,
  };
}

/** Passa de 30 s e o aparelho sabe cortar: abre a folha de corte. Na web e sem o módulo nativo, segue a recusa de sempre. */
export const videoPedeCorte = (v: VideoDaGaleria): boolean => precisaCortar(v.duracaoSegundos) && cortarVideoDisponivel();

export const midiaDoVideo = (v: VideoDaGaleria): MidiaEscolhida => ({ id: novoUid(), tipo: 'VIDEO', ...v });

/** Corta o trecho no aparelho e devolve o vídeo cortado (no cache do app); o da galeria nunca é tocado. */
export async function cortarVideoDoTreino(v: VideoDaGaleria, janela: JanelaDeCorte): Promise<MidiaEscolhida> {
  const c = await cortarVideo(v.uri, janela.inicioMs, janela.fimMs);
  // A cópia do seletor (no cache do app, só esta) não serve mais; o arquivo da galeria fica onde está.
  if (v.uri.startsWith(Paths.cache.uri)) apagarMidiaLocal(v.uri);
  return { id: novoUid(), tipo: 'VIDEO', uri: c.uri, tamanho: c.tamanho, duracaoSegundos: c.duracaoMs / 1000, arquivo: null };
}
