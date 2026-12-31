import type { ConversionOptions } from 'mediabunny';

import { medidasDoVideo, VideoRecusado } from '../dominio/videoDoExercicio';
import type { PedidoDeConversao, VideoConvertido } from './converterVideo';

/**
 * Comprimir, cortar e tirar som e metadados do vídeo NO APARELHO, pelo Mediabunny (WebCodecs). A biblioteca só é baixada
 * aqui dentro (`import()`), quando há um arquivo para preparar: nada dela entra na abertura do app.
 *
 * Os quadros são sempre codificados de novo quando há corte: copiar sem codificar deixaria dentro do arquivo os quadros
 * que a pessoa tirou.
 */
const biblioteca = () => import('mediabunny');

/** O navegador codifica H.264? Não baixa a biblioteca. */
export async function podeRecodificar(): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoDecoder === 'undefined') return false;
  const r = await VideoEncoder.isConfigSupported({ codec: 'avc1.64001f', width: 1280, height: 720, bitrate: 1_500_000, framerate: 30 }).catch(() => null);
  return r?.supported === true;
}

async function abrir(arquivo: Blob) {
  const m = await biblioteca();
  const input = new m.Input({ source: new m.BlobSource(arquivo), formats: m.ALL_FORMATS });
  try {
    const trilha = await input.getPrimaryVideoTrack();
    if (!trilha) throw new VideoRecusado('leitura');
    const duracaoSegundos = await input.computeDuration();
    if (!(duracaoSegundos > 0)) throw new VideoRecusado('leitura');
    return { m, input, trilha, duracaoSegundos };
  } catch (erro) {
    input.dispose();
    throw erro instanceof VideoRecusado ? erro : new VideoRecusado('leitura');
  }
}

/** Lida do próprio arquivo: o `<video>` não abre todo formato (HEVC) e erra a duração do WebM gravado pelo navegador. */
export async function duracaoDoArquivo(arquivo: Blob): Promise<number> {
  const { input, duracaoSegundos } = await abrir(arquivo);
  input.dispose();
  return duracaoSegundos;
}

async function converter({ m, input }: Pick<Awaited<ReturnType<typeof abrir>>, 'm' | 'input'>,
  opcoes: Pick<ConversionOptions, 'video' | 'audio' | 'trim'>, aoAvancar?: (p: number) => void, sinal?: AbortSignal): Promise<Blob> {
  const target = new m.BufferTarget();
  // `in-memory`: índice no começo e arquivo inteiriço (o servidor recusa o fragmentado). `tags: {}`: nada do original,
  // inclusive a localização da câmera, passa para o arquivo novo.
  const conversao = await m.Conversion.init({
    input, output: new m.Output({ format: new m.Mp4OutputFormat({ fastStart: 'in-memory' }), target }),
    tracks: 'primary', tags: {}, showWarnings: false, ...opcoes,
  });
  if (!conversao.isValid || !conversao.utilizedTracks.some((t) => t.isVideoTrack())) throw new VideoRecusado('leitura');
  if (aoAvancar) {
    // Avança de 1 em 1%: a biblioteca avisa a cada quadro, e cada aviso redesenha a tela.
    let ultimo = -1;
    conversao.onProgress = (p) => {
      const porcento = Math.floor(p * 100);
      if (porcento === ultimo || sinal?.aborted) return;
      ultimo = porcento;
      aoAvancar(p);
    };
  }
  const cancelar = () => void conversao.cancel();
  sinal?.throwIfAborted();
  sinal?.addEventListener('abort', cancelar);
  try {
    await conversao.execute();
  } catch {
    sinal?.throwIfAborted();
    throw new VideoRecusado('leitura');
  } finally {
    sinal?.removeEventListener('abort', cancelar);
  }
  return new Blob([target.buffer!], { type: 'video/mp4' });
}

export async function recodificarVideo(p: PedidoDeConversao): Promise<VideoConvertido> {
  const aberto = await abrir(p.arquivo);
  try {
    const { m, trilha, duracaoSegundos } = aberto;
    const [largura, altura, ritmo] = await Promise.all([
      trilha.getDisplayWidth(), trilha.getDisplayHeight(), trilha.computePacketStats(120),
    ]);
    const janela = p.janela ? { start: p.janela.inicioMs / 1000, end: Math.min(p.janela.fimMs / 1000, duracaoSegundos) } : undefined;
    for (const taxa of p.taxas) {
      const arquivo = await converter(aberto, {
        trim: janela,
        video: {
          codec: 'avc', forceTranscode: true, allowTransformationMetadata: false, fit: 'fill',
          ...medidasDoVideo(largura, altura, p.menorLado),
          // Só limita: sem isto o vídeo de 24 quadros viraria 30, com quadros repetidos.
          ...(ritmo.averagePacketRate > p.quadros + 1 ? { frameRate: p.quadros } : null),
          quality: new m.Quality({ bitrate: taxa }), keyFrameInterval: 2,
        },
        audio: p.comSom ? { codec: 'aac' } : { discard: true },
      }, p.aoAvancar, p.sinal);
      if (arquivo.size <= p.bytesMaximo) {
        return { arquivo, duracaoSegundos: janela ? janela.end - janela.start : duracaoSegundos };
      }
    }
    throw new VideoRecusado('grande');
  } finally {
    aberto.input.dispose();
  }
}

/**
 * Sem codificador: copia só a imagem para um arquivo novo, sem som nem metadados. O servidor não confere o codec, então
 * só o H.264 passa (o HEVC copiado não tocaria em muitos aparelhos), e só o que já cabe nos limites.
 */
export async function regravarSemSom(arquivo: Blob, limites: { bytes: number; segundos: number }): Promise<VideoConvertido> {
  const aberto = await abrir(arquivo);
  try {
    if (aberto.duracaoSegundos > limites.segundos) throw new VideoRecusado('sem-corte');
    if ((await aberto.trilha.getCodec()) !== 'avc') throw new VideoRecusado('sem-compressao');
    const novo = await converter(aberto, { video: {}, audio: { discard: true } });
    if (novo.size > limites.bytes) throw new VideoRecusado('sem-compressao');
    return { arquivo: novo, duracaoSegundos: aberto.duracaoSegundos };
  } finally {
    aberto.input.dispose();
  }
}
