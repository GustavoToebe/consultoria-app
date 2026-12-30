import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Image as IconeDaFoto, Paperclip } from 'lucide-react-native';
import { useRef } from 'react';
import { Platform } from 'react-native';

import { concluirEnvioDeMidia, iniciarEnvioDeMidia } from '../../api/rotas';
import type { ConversaResumo } from '../../api/tipos';
import { comSeletor, FotoRecusada, prepararFoto } from '../../aluno/atualizacao/fotos/prepararFoto';
import { mimeDoArquivo, problemaDoArquivo, TIPOS_ACEITOS } from '../../dominio/midiaDaConversa';
import { urlDeEnvioValida } from '../../dominio/midiaDoTreino';
import { novoUid } from '../../dominio/uid';
import { enviarVideoAoBucket } from '../../offline/arquivoDeMidia';
import { useAviso } from '../../ui/Aviso';
import { erroDeConexao, separarErros } from '../../ui/erros';
import type { AcaoDoMenu } from '../FolhaDeAcoes';

interface Escolhido {
  uri: string;
  /** Na web, os bytes; no celular, nulo (sobe direto do disco). */
  arquivo: Blob | null;
  bytes: number;
  mime: string | null;
  nome: string;
}

/** Um envio já começado: repetir com o mesmo `idDoAparelho` nunca manda duas vezes. */
interface Envio extends Escolhido {
  mime: string;
  idDoAparelho: string;
}

/** O que a pessoa lê como está escrito (o resto é erro técnico ou da API). */
class Recusa extends Error {}

const SEM_EXTENSAO_DE_FOTO = TIPOS_ACEITOS.filter((t) => !t.startsWith('image/'));
const tamanhoDe = async (uri: string) => (await (await fetch(uri)).blob()).size;
const textoDaFalha = (e: unknown) => (e instanceof Recusa || e instanceof FotoRecusada ? e.message : separarErros(e, []).geral ?? 'Não deu para enviar o arquivo.');

/** Foto sai reduzida, em JPEG e sem EXIF (como as outras do app); o vídeo vai como está. */
async function escolherDaGaleria(): Promise<Escolhido | null> {
  const r = await comSeletor(() => ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: false, quality: 1, exif: false }));
  const a = r.canceled ? null : r.assets[0];
  if (!a) return null;
  if (a.type !== 'video') {
    const foto = await prepararFoto(a.uri, a.width, a.height);
    return { uri: foto.uri, arquivo: foto.arquivo, bytes: foto.bytes, mime: 'image/jpeg', nome: 'foto.jpg' };
  }
  const nome = a.fileName ?? 'video.mp4';
  const arquivo = Platform.OS === 'web' ? (a.file ?? null) : null;
  return { uri: a.uri, arquivo, bytes: arquivo?.size ?? a.fileSize ?? (await tamanhoDe(a.uri)), mime: mimeDoArquivo(nome, a.mimeType), nome };
}

async function escolherArquivo(): Promise<Escolhido | null> {
  const r = await comSeletor(() => DocumentPicker.getDocumentAsync({ type: SEM_EXTENSAO_DE_FOTO, copyToCacheDirectory: true }));
  const a = r.canceled ? null : r.assets[0];
  if (!a) return null;
  const mime = mimeDoArquivo(a.name, a.mimeType);
  // Por aqui a foto iria inteira, sem a redução: o filtro do seletor é só uma sugestão no navegador.
  if (mime?.startsWith('image/')) throw new Recusa('Para enviar uma foto, use "Foto ou vídeo".');
  const arquivo = a.file ?? null;
  return { uri: a.uri, arquivo, bytes: arquivo?.size ?? a.size ?? (await tamanhoDe(a.uri)), mime, nome: a.name };
}

/** PUT direto no bucket: nunca pelo cliente da API, para o token e o cookie não irem para lá. */
async function subir(url: string, e: Envio): Promise<void> {
  if (!urlDeEnvioValida(url)) throw new Recusa('O arquivo não subiu. Tente de novo.');
  const cabecalhos = { 'Content-Type': e.mime };
  const status = e.arquivo
    ? (await fetch(url, { method: 'PUT', headers: cabecalhos, body: e.arquivo, credentials: 'omit' })).status
    : await enviarVideoAoBucket(e.uri, url, cabecalhos, e.mime);
  if (status < 200 || status >= 300) throw new Recusa('O arquivo não subiu. Tente de novo.');
}

/** A resposta do `concluir` que se perde não quer dizer que não saiu: ele é repetível, e repete sozinho. */
async function concluir(conversaId: string, mensagemId: string): Promise<void> {
  for (let vez = 1; ; vez++) {
    try {
      await concluirEnvioDeMidia(conversaId, mensagemId);
      return;
    } catch (e) {
      if (vez >= 3 || !erroDeConexao(e)) throw e;
      await new Promise((pronto) => setTimeout(pronto, 1000 * vez));
    }
  }
}

/**
 * O que entra no botão + da conversa. A mensagem aparece sozinha na conversa; se o envio parar no meio, o servidor a marca
 * como não enviada em 15 minutos.
 * shortcut: sem legenda e sem barra de progresso; acrescentar na tela de prévia do arquivo quando houver uma.
 */
export function useAnexos(conversa: ConversaResumo): AcaoDoMenu[] {
  const { avisar } = useAviso();
  const ocupado = useRef(false);
  const umPorVez = async (passo: () => Promise<void>) => {
    if (ocupado.current) return;
    ocupado.current = true;
    try {
      await passo();
    } catch (e) {
      avisar(textoDaFalha(e), 'perigo');
    } finally {
      ocupado.current = false;
    }
  };
  const mandar = async (envio: Envio): Promise<void> => {
    avisar('Enviando o arquivo…');
    try {
      const { mensagemId, urlDeEnvio } = await iniciarEnvioDeMidia(conversa.id, { idDoAparelho: envio.idDoAparelho, tipoMime: envio.mime, bytes: envio.bytes, nome: envio.nome });
      if (urlDeEnvio) await subir(urlDeEnvio, envio);
      await concluir(conversa.id, mensagemId);
    } catch (e) {
      avisar(textoDaFalha(e), 'perigo', { rotulo: 'Tentar de novo', aoTocar: () => void umPorVez(() => mandar(envio)) });
    }
  };
  const enviar = (escolher: () => Promise<Escolhido | null>) => umPorVez(async () => {
    const a = await escolher();
    if (!a) return;
    const problema = problemaDoArquivo(a.mime, a.bytes);
    if (problema || !a.mime) throw new Recusa(problema ?? '');
    await mandar({ ...a, mime: a.mime, idDoAparelho: novoUid() });
  });
  return [
    { rotulo: 'Foto ou vídeo', Icone: IconeDaFoto, aoTocar: () => void enviar(escolherDaGaleria) },
    { rotulo: 'Arquivo', detalhe: 'PDF, planilha, áudio…', Icone: Paperclip, aoTocar: () => void enviar(escolherArquivo) },
  ];
}

/** Gravar áudio pede biblioteca nova: sem ela, não há microfone. */
export function BotaoDeAudio(_: { conversa: ConversaResumo }) {
  return null;
}
