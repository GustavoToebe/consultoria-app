import type { JanelaDeCorte } from '../dominio/cortarVideo';
import { VideoRecusado } from '../dominio/videoDoExercicio';

export interface PedidoDeConversao {
  arquivo: Blob;
  /** Trecho escolhido; nulo = o vídeo inteiro. */
  janela: JanelaDeCorte | null;
  menorLado: number;
  quadros: number;
  bytesMaximo: number;
  /** Bits por segundo, na ordem em que se tenta. */
  taxas: readonly number[];
  comSom: boolean;
  /** De 0 a 1. */
  aoAvancar?: (progresso: number) => void;
  sinal?: AbortSignal;
}

export interface VideoConvertido { arquivo: Blob; duracaoSegundos: number }

/*
 * shortcut: comprimir e cortar só na web (`converterVideo.web.ts`, WebCodecs); no app instalado o vídeo do exercício é
 * visto e removido, não enviado, e o corte do treino segue no módulo `cortar-video`. Trocar quando houver APK novo.
 */
export const podeRecodificar = async (): Promise<boolean> => false;
export const duracaoDoArquivo = async (_arquivo: Blob): Promise<number> => { throw new VideoRecusado('leitura'); };
export const recodificarVideo = async (_pedido: PedidoDeConversao): Promise<VideoConvertido> => { throw new VideoRecusado('sem-compressao'); };
export const regravarSemSom = async (_arquivo: Blob, _limites: { bytes: number; segundos: number }): Promise<VideoConvertido> => { throw new VideoRecusado('sem-compressao'); };
