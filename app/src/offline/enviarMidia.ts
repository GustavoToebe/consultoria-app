import { anexarFoto } from '../aluno/atualizacao/fotos/enviarFotoDoAparelho';
import { confirmarVideoDaSessao, enviarFotoDaSessao, iniciarVideoDaSessao } from '../api/rotas';
import { contentTypeDoVideo, MOTIVO_SEM_ARQUIVO, urlDeEnvioValida, type MidiaPendente } from '../dominio/midiaDoTreino';
import { apagarMidiaLocal, arquivoEmMemoria, enviarVideoAoBucket, midiaLocalDisponivel } from './arquivoDeMidia';
import { ErroDeMidia } from './enviadorDeMidias';

/**
 * Envia UMA mídia da fila (D6). Foto: multipart `PUT /aluno/sessoes-concluidas/{sessaoId}/midias/{midiaId}` (o mesmo
 * envio das fotos da atualização). Vídeo: `video/iniciar` devolve o endereço do bucket, o PUT dos bytes vai direto a ele
 * (sem token nem cookie nossos) e `video/confirmar` fecha. Tudo é idempotente pelo `midiaId`, então repetir depois de
 * uma falha no meio é seguro. Depois de confirmado o arquivo local sai do aparelho.
 */
export async function enviarMidiaDoAparelho(midia: MidiaPendente): Promise<void> {
  if (!midiaLocalDisponivel(midia.uriLocal)) throw new ErroDeMidia(MOTIVO_SEM_ARQUIVO, true);
  if (midia.tipo === 'FOTO') {
    const dados = new FormData();
    await anexarFoto(dados, { uri: midia.uriLocal, arquivo: arquivoEmMemoria(midia.uriLocal) });
    await enviarFotoDaSessao(midia.sessaoConcluidaId, midia.id, dados);
  } else {
    const contentType = contentTypeDoVideo(midia.uriLocal);
    const { urlPut, cabecalhos } = await iniciarVideoDaSessao(midia.sessaoConcluidaId, midia.id, {
      tamanho: midia.tamanho,
      contentType,
      duracaoSegundos: Math.ceil(midia.duracaoSegundos ?? 0),
    });
    if (!urlDeEnvioValida(urlPut)) throw new ErroDeMidia('O servidor devolveu um endereço de envio inválido.', true);
    const status = await enviarVideoAoBucket(midia.uriLocal, urlPut, { 'Content-Type': contentType, ...cabecalhos }, contentType);
    // Qualquer resposta que não seja 2xx do bucket (assinatura vencida, indisponível) pede nova tentativa com endereço novo.
    if (status < 200 || status >= 300) throw new Error(`Envio ao armazenamento recusado (${status}).`);
    await confirmarVideoDaSessao(midia.sessaoConcluidaId, midia.id);
  }
  apagarMidiaLocal(midia.uriLocal);
}
