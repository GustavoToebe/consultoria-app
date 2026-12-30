import { anexarFoto } from '../aluno/atualizacao/fotos/enviarFotoDoAparelho';
import { ErroApi } from '../api/cliente';
import { doMesmoDono } from '../api/dono';
import { confirmarVideoDaSessao, enviarFotoDaSessao, iniciarVideoDaSessao } from '../api/rotas';
import type { IniciarVideoRequest, IniciarVideoResponse } from '../api/tipos';
import { contentTypeDoVideo, MOTIVO_SEM_ARQUIVO, urlDeEnvioValida, type MidiaPendente } from '../dominio/midiaDoTreino';
import { apagarMidiaLocal, arquivoEmMemoria, carregarMidiaLocal, enviarVideoAoBucket, midiaLocalDisponivel } from './arquivoDeMidia';
import { ErroDeMidia } from './enviadorDeMidias';

/**
 * Vídeo curto direto no bucket (treino e campeonato): `iniciar` pede o endereço à API e o PUT dos bytes vai a ele, sem token nem
 * cookie nossos. Quem chama confirma depois e só então apaga o arquivo do aparelho.
 */
export async function enviarVideoCurto(video: Pick<MidiaPendente, 'uriLocal' | 'tamanho' | 'duracaoSegundos'>,
  iniciar: (pedido: IniciarVideoRequest) => Promise<IniciarVideoResponse>): Promise<void> {
  if (!midiaLocalDisponivel(video.uriLocal)) throw new ErroDeMidia(MOTIVO_SEM_ARQUIVO, true);
  const contentType = contentTypeDoVideo(video.uriLocal);
  const { urlPut, cabecalhos } = await iniciar({ tamanho: video.tamanho, contentType, duracaoSegundos: Math.ceil(video.duracaoSegundos ?? 0) });
  if (!urlDeEnvioValida(urlPut)) throw new ErroDeMidia('O servidor devolveu um endereço de envio inválido.', true);
  const status = await enviarVideoAoBucket(video.uriLocal, urlPut, { 'Content-Type': contentType, ...cabecalhos }, contentType);
  // Qualquer resposta que não seja 2xx do bucket (assinatura vencida, indisponível) pede nova tentativa com endereço novo.
  if (status < 200 || status >= 300) throw new Error(`Envio ao armazenamento recusado (${status}).`);
}

/**
 * Envia UMA mídia da fila (D6). Foto: multipart `PUT /aluno/sessoes-concluidas/{sessaoId}/midias/{midiaId}` (o mesmo
 * envio das fotos da atualização). Vídeo: `video/iniciar` devolve o endereço do bucket, o PUT dos bytes vai direto a ele
 * (sem token nem cookie nossos) e `video/confirmar` fecha. Tudo é idempotente pelo `midiaId`, então repetir depois de
 * uma falha no meio é seguro. Depois de confirmado o arquivo local sai do aparelho.
 */
export async function enviarMidiaDoAparelho(midia: MidiaPendente, meu = doMesmoDono()): Promise<void> {
  await carregarMidiaLocal(midia.uriLocal);
  if (!midiaLocalDisponivel(midia.uriLocal)) throw new ErroDeMidia(MOTIVO_SEM_ARQUIVO, true);
  if (midia.tipo === 'FOTO') {
    const dados = new FormData();
    await anexarFoto(dados, { uri: midia.uriLocal, arquivo: arquivoEmMemoria(midia.uriLocal) });
    await meu(() => enviarFotoDaSessao(midia.sessaoConcluidaId, midia.id, dados));
  } else {
    try {
      await enviarVideoCurto(midia, (pedido) => meu(() => iniciarVideoDaSessao(midia.sessaoConcluidaId, midia.id, pedido)));
    } catch (erro) {
      // Já confirmado antes (a resposta se perdeu ou a página recarregou): `confirmar` devolve o mesmo resultado.
      if (!(erro instanceof ErroApi && erro.codigo === 'MIDIA_EM_USO')) throw erro;
    }
    await meu(() => confirmarVideoDaSessao(midia.sessaoConcluidaId, midia.id));
  }
  apagarMidiaLocal(midia.uriLocal);
}
