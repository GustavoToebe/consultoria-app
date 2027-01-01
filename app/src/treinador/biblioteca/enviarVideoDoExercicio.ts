import * as DocumentPicker from 'expo-document-picker';

import { comSeletor } from '../../aluno/atualizacao/fotos/prepararFoto';
import { codigoApi } from '../../ui/erros';
import { confirmarVideoDoExercicio, iniciarVideoDoExercicio } from '../../api/rotas';
import type { Exercicio } from '../../api/tipos';
import { type JanelaDeCorte } from '../../dominio/cortarVideo';
import { novoUid } from '../../dominio/uid';
import { recomecaDoInicio, segundosParaEnviar, TAXAS_DO_VIDEO_DO_EXERCICIO, VIDEO_DO_EXERCICIO, VideoRecusado } from '../../dominio/videoDoExercicio';
import { apagarMidiaLocal, guardarSoNaAba } from '../../offline/arquivoDeMidia';
import { enviarVideoCurto } from '../../offline/enviarMidia';
import { ocupadoAte } from '../../plataforma/ocupado';
import { podeRecodificar, recodificarVideo, regravarSemSom, type VideoConvertido } from '../../servicos/converterVideo';

/** `null` = a pessoa desistiu. Pelo seletor de arquivos: o da galeria lê a duração pelo `<video>`, que não abre todo formato. */
export async function escolherArquivoDeVideo(): Promise<File | null> {
  const r = await comSeletor(() => DocumentPicker.getDocumentAsync({ type: 'video/*' }));
  return r.canceled ? null : (r.assets[0]?.file ?? null);
}

/** O vídeo pronto para enviar; `videoId` = os bytes já estão no bucket e só falta o servidor conferir. */
export interface VideoPronto extends VideoConvertido { videoId: string | null }

/** Comprime, corta e tira o som; sem codificador no navegador, só regrava sem som nem metadados o que já cabe. */
export async function prepararVideoDoExercicio(arquivo: Blob, janela: JanelaDeCorte | null, aoAvancar: (p: number) => void, sinal: AbortSignal): Promise<VideoPronto> {
  const { bytes, segundos, menorLado, quadros } = VIDEO_DO_EXERCICIO;
  if (!(await podeRecodificar())) {
    if (janela) throw new VideoRecusado('sem-corte');
    return { ...(await regravarSemSom(arquivo, { bytes, segundos })), videoId: null };
  }
  const pedido = { arquivo, janela, menorLado, quadros, bytesMaximo: bytes, taxas: TAXAS_DO_VIDEO_DO_EXERCICIO, comSom: false, aoAvancar, sinal };
  try {
    return { ...(await recodificarVideo(pedido)), videoId: null };
  } catch (erro) {
    // O navegador codifica, mas não abre este arquivo: a cópia ainda resolve quando nada precisa ser cortado.
    if (janela || !(erro instanceof VideoRecusado) || erro.motivo !== 'leitura') throw erro;
    return { ...(await regravarSemSom(arquivo, { bytes, segundos })), videoId: null };
  }
}

/**
 * `iniciar` → PUT no bucket → `confirmar`. Falhou só o confirmar (rede, 503): `pronto.videoId` fica e a próxima tentativa só
 * confirma. O servidor não achou ou recusou o arquivo: volta a nulo e a próxima começa do início.
 */
export function enviarVideoDoExercicio(exercicioId: string, pronto: VideoPronto): Promise<Exercicio> {
  return ocupadoAte('envio', enviar(exercicioId, pronto));
}

async function enviar(exercicioId: string, pronto: VideoPronto): Promise<Exercicio> {
  if (!pronto.videoId) {
    const uri = `video-do-exercicio:${novoUid()}`;
    let videoId: string | null = null;
    guardarSoNaAba(uri, pronto.arquivo);
    try {
      await enviarVideoCurto({ uriLocal: uri, tamanho: pronto.arquivo.size, duracaoSegundos: segundosParaEnviar(pronto.duracaoSegundos, VIDEO_DO_EXERCICIO.segundos) },
        async (pedido) => {
          const iniciado = await iniciarVideoDoExercicio(exercicioId, pedido);
          videoId = iniciado.videoId;
          return iniciado;
        });
    } finally {
      apagarMidiaLocal(uri);
    }
    pronto.videoId = videoId;
  }
  try {
    return await confirmarVideoDoExercicio(exercicioId, pronto.videoId!);
  } catch (erro) {
    if (recomecaDoInicio(codigoApi(erro))) pronto.videoId = null;
    throw erro;
  }
}
