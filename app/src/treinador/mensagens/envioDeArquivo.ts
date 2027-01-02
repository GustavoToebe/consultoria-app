import { concluirEnvioDeMidia, iniciarEnvioDeMidia } from '../../api/rotas';
import type { MensagemDaConversa } from '../../api/tipos';
import { urlDeEnvioValida } from '../../dominio/midiaDoTreino';
import { enviarVideoAoBucket } from '../../offline/arquivoDeMidia';
import { erroDeConexao, separarErros } from '../../ui/erros';

/** Um envio já começado: repetir com o mesmo `idDoAparelho` nunca manda duas vezes. */
export interface EnvioDeArquivo {
  idDoAparelho: string;
  uri: string;
  /** Na web, os bytes; no celular, nulo (sobe direto do disco). */
  arquivo: Blob | null;
  bytes: number;
  mime: string;
  nome: string;
}

/** O que a pessoa lê como está escrito (o resto é erro técnico ou da API). */
export class EnvioRecusado extends Error {}
export const textoDaFalhaDoEnvio = (e: unknown): string => (e instanceof EnvioRecusado ? e.message : separarErros(e, []).geral ?? 'Não deu para enviar o arquivo.');

/** PUT direto no bucket: nunca pelo cliente da API, para o token e o cookie não irem para lá. */
async function subir(url: string, e: EnvioDeArquivo): Promise<void> {
  const naoSubiu = () => new EnvioRecusado('O arquivo não subiu. Tente de novo.');
  if (!urlDeEnvioValida(url)) throw naoSubiu();
  const cabecalhos = { 'Content-Type': e.mime };
  const status = await (e.arquivo
    ? fetch(url, { method: 'PUT', headers: cabecalhos, body: e.arquivo, credentials: 'omit' }).then((r) => r.status)
    : enviarVideoAoBucket(e.uri, url, cabecalhos, e.mime)).catch(() => { throw naoSubiu(); });
  if (status < 200 || status >= 300) throw naoSubiu();
}

/** A resposta do `concluir` que se perde não quer dizer que não saiu: ele é repetível, e repete sozinho. */
async function concluir(conversaId: string, mensagemId: string): Promise<MensagemDaConversa> {
  for (let vez = 1; ; vez++) {
    try {
      return await concluirEnvioDeMidia(conversaId, mensagemId);
    } catch (e) {
      if (vez >= 3 || !erroDeConexao(e)) throw e;
      await new Promise((pronto) => setTimeout(pronto, 1000 * vez));
    }
  }
}

/** Pede o endereço, sobe direto ao bucket e conclui. Devolve a mensagem, já na fila do WhatsApp. */
export async function enviarArquivo(conversaId: string, envio: EnvioDeArquivo): Promise<MensagemDaConversa> {
  const { mensagemId, urlDeEnvio } = await iniciarEnvioDeMidia(conversaId, { idDoAparelho: envio.idDoAparelho, tipoMime: envio.mime, bytes: envio.bytes, nome: envio.nome });
  if (urlDeEnvio) await subir(urlDeEnvio, envio);
  return concluir(conversaId, mensagemId);
}
