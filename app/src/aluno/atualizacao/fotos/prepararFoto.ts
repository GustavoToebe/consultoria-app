import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { dataOriginalDaFoto } from '../../../dominio/dataDaFoto';
import {
  LIMITES_FOTO, MENSAGEM_FORMATO_NAO_ACEITO, MENSAGEM_FOTO_NAO_LIDA, mensagemFotoGrande, redimensionamento, reducoesDeFoto, selecaoDeFotos,
} from '../../../dominio/fotosAtualizacao';
import { abrirNoNavegador } from './abrirNoNavegador';
import { apagarTemporaria, lerArquivo } from './fotosLocais';
import { blobDeBase64 } from './jpegDaWeb';

export type OrigemDaFoto = 'galeria' | 'camera';

export interface FotoPronta {
  /** JPEG novo, sem EXIF (reencodado), com no máximo `LIMITES_FOTO.bytesMaximo` bytes. */
  uri: string;
  bytes: number;
  /** Só na web: o JPEG já em memória, para enviar sem `fetch` (veja `jpegDaWeb`). No celular é nulo e vale a `uri`. */
  arquivo: Blob | null;
  /** Data do arquivo em ms, quando o seletor a informa (só na web: `lastModified`); as fotos antigas do aluno a usam como data sugerida. */
  ultimaModificacao?: number | null;
  /** O dia em que foi tirada (`AAAA-MM-DD`), lido do original no aparelho; só com `lerDataOriginal`. */
  tiradaEm?: string | null;
}

/** Por que a foto não entrou, para a tela pôr a mensagem no lugar certo. */
export type MotivoDaRecusa = 'formato' | 'grande' | 'leitura' | 'permissao';

export const MENSAGEM_SEM_CAMERA = 'Sem acesso à câmera. Libere nas configurações do aparelho.';

/** Falha que a pessoa pode entender e resolver (foto ilegível, grande demais, câmera sem permissão). */
export class FotoRecusada extends Error {
  constructor(mensagem: string, readonly motivo?: MotivoDaRecusa) {
    super(mensagem);
  }
}

/** Lados (do maior para o menor) e teto de bytes; o padrão é o da foto de atualização. */
export interface LimitesDaReducao {
  lados?: readonly number[];
  bytesMaximo?: number;
  /** Fotos antigas: lê do original, no aparelho, o dia em que a foto foi tirada (nada mais do Exif, e ele não sobe). */
  lerDataOriginal?: boolean;
}

/** Tamanho do arquivo no celular (`file://`, fora da CSP). Na web o tamanho vem do próprio `Blob`. */
async function tamanhoDe(uri: string): Promise<number> {
  const resposta = await fetch(uri);
  return (await resposta.blob()).size;
}

/**
 * Reencoda em JPEG com o maior lado em 1600 px (descendo a qualidade e o lado até caber no limite do servidor). O
 * reencode joga fora o EXIF (local, data, aparelho); o servidor ainda confere e limpa de novo. `origem` é o arquivo ou
 * uma imagem já aberta pelo manipulador (a foto recortada do ajuste, `aplicarAjuste`).
 */
export async function prepararFoto(origem: string | ImageRef, largura: number, altura: number, limites: LimitesDaReducao = {}): Promise<FotoPronta> {
  const bytesMaximo = limites.bytesMaximo ?? LIMITES_FOTO.bytesMaximo;
  let tentativas = reducoesDeFoto(largura, altura, limites.lados);
  if (!tentativas.length) {
    // O seletor não informou o tamanho: tenta os lados padrão a partir do máximo.
    const maior = limites.lados?.[0] ?? LIMITES_FOTO.ladoMaximo;
    tentativas = reducoesDeFoto(maior, maior, limites.lados);
  }
  for (const { lado, qualidade } of tentativas) {
    const contexto = ImageManipulator.manipulate(origem);
    const acao = redimensionamento(largura, altura, lado);
    const redimensionado = acao ? contexto.resize(acao) : contexto;
    const imagem = await redimensionado.renderAsync();
    const web = Platform.OS === 'web';
    const salvo = await imagem.saveAsync({ format: SaveFormat.JPEG, compress: qualidade, base64: web });
    const arquivo = web && salvo.base64 ? blobDeBase64(salvo.base64) : null;
    if (web && !arquivo) throw new FotoRecusada(MENSAGEM_FOTO_NAO_LIDA, 'leitura');
    const bytes = arquivo ? arquivo.size : await tamanhoDe(salvo.uri);
    if (bytes > 0 && bytes <= bytesMaximo) return { uri: salvo.uri, bytes, arquivo };
    await apagarTemporaria(salvo.uri);
  }
  throw new FotoRecusada(mensagemFotoGrande(bytesMaximo), 'grande');
}

export interface FotosEscolhidas {
  fotos: FotoPronta[];
  /** Fotos que não couberam ou não foram lidas. As que deram certo continuam em `fotos`. */
  recusa: string | null;
  /** O motivo da primeira recusa. */
  motivo?: MotivoDaRecusa;
  /** Cada foto que não entrou, para a tela dizer qual. O nome só aparece na tela. */
  recusadas?: { nome: string | null; motivo: string }[];
}

/** Abre a galeria (ou a câmera, no celular) e devolve a foto já reduzida; `null` se a pessoa desistiu. */
export async function escolherFoto(origem: OrigemDaFoto, limites: LimitesDaReducao = {}): Promise<FotoPronta | null> {
  const { fotos, recusa, motivo } = await escolherFotos(origem, 1, limites);
  if (recusa) throw new FotoRecusada(recusa, motivo);
  return fotos[0] ?? null;
}

/**
 * Abre a galeria para marcar até `quantidade` fotos de uma vez (a câmera continua uma). Devolve as que couberam;
 * `recusa` explica as que ficaram de fora. Lista vazia e sem recusa = a pessoa desistiu.
 */
export async function escolherFotos(origem: OrigemDaFoto, quantidade: number, limites: LimitesDaReducao = {}): Promise<FotosEscolhidas> {
  if (origem === 'camera') {
    const permissao = await ImagePicker.requestCameraPermissionsAsync();
    if (!permissao.granted) throw new FotoRecusada(MENSAGEM_SEM_CAMERA, 'permissao');
  }
  const { varias, limite } = selecaoDeFotos(origem, quantidade);
  const opcoes: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'], quality: 1, allowsMultipleSelection: varias, selectionLimit: limite, exif: false,
  };
  const r = await abrirSeletor(origem, opcoes);
  return prepararAssets(r.canceled ? [] : r.assets.slice(0, limite), limites);
}

/** Web: o seletor de arquivos só de fotos. Ao contrário do da galeria, o arquivo de outro formato não derruba os outros e vem com o nome. */
export async function escolherArquivosDeFoto(): Promise<File[]> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['image/*', '.heic', '.heif'], multiple: true });
  return r.canceled ? [] : r.assets.flatMap((a) => a.file ?? []);
}

/** Web: arquivos escolhidos ou soltos na área (`ui/AreaDeEnvio`). O que o navegador não abre fica sem medida, como no seletor. */
export async function prepararArquivosDeFoto(arquivos: readonly File[], limites: LimitesDaReducao = {}): Promise<FotosEscolhidas> {
  const assets: FotoDoSeletor[] = [];
  // Uma por vez: medir abre a foto inteira na memória.
  for (const file of arquivos) {
    const medida = await createImageBitmap(file).catch(() => null);
    assets.push({ uri: URL.createObjectURL(file), width: medida?.width ?? 0, height: medida?.height ?? 0, mimeType: file.type, file });
    medida?.close();
  }
  try {
    return await prepararAssets(assets, limites);
  } finally {
    assets.forEach((a) => URL.revokeObjectURL(a.uri));
  }
}

type FotoDoSeletor = Pick<ImagePicker.ImagePickerAsset, 'uri' | 'width' | 'height' | 'mimeType' | 'file' | 'fileName'>;

async function prepararAssets(assets: readonly FotoDoSeletor[], limites: LimitesDaReducao): Promise<FotosEscolhidas> {
  const fotos: FotoPronta[] = [];
  const recusas: { asset: FotoDoSeletor; erro: FotoRecusada }[] = [];
  for (const asset of assets) {
    const aberta = await abrirNoNavegador(asset, limites.lados?.[0] ?? LIMITES_FOTO.ladoMaximo).catch((erro: unknown) => {
      recusas.push({ asset, erro: erro instanceof FotoRecusada ? erro : new FotoRecusada(MENSAGEM_FOTO_NAO_LIDA, 'leitura') });
      return null;
    });
    try {
      if (aberta) {
        const tiradaEm = limites.lerDataOriginal ? await dataDoOriginal(asset) : null;
        fotos.push({ ...(await prepararFoto(aberta.uri, aberta.width, aberta.height, limites)), ultimaModificacao: asset.file?.lastModified ?? null, tiradaEm });
      }
    } catch (erro) {
      recusas.push({ asset, erro: erro instanceof FotoRecusada ? erro : new FotoRecusada(recusaDoManipulador(asset.mimeType), 'leitura') });
    } finally {
      aberta?.liberar();
      // A cópia do seletor tem o EXIF original: não fica no cache.
      if (Platform.OS !== 'web') await apagarTemporaria(asset.uri);
    }
  }
  const primeira = recusas[0]?.erro;
  const recusa = !primeira ? null : recusas.length === 1 ? primeira.message : `${recusas.length} fotos não entraram. ${primeira.message}`;
  const recusadas = recusas.map(({ asset, erro }) => ({ nome: asset.file?.name ?? asset.fileName ?? null, motivo: erro.message }));
  return { fotos, recusa, motivo: primeira?.motivo, recusadas };
}

/** Só um palpite para o campo de data: original que não dá para ler fica sem data. */
async function dataDoOriginal(asset: FotoDoSeletor): Promise<string | null> {
  try {
    return dataOriginalDaFoto(asset.file ? new Uint8Array(await asset.file.arrayBuffer()) : await lerArquivo(asset.uri));
  } catch {
    return null;
  }
}

/** O manipulador não abriu: HEIC que o aparelho não decodifica (Android antigo) é formato; o resto, leitura. */
function recusaDoManipulador(tipo: string | null | undefined) {
  return /^image\/hei[cf]/i.test(tipo ?? '') ? MENSAGEM_FORMATO_NAO_ACEITO : MENSAGEM_FOTO_NAO_LIDA;
}

/** Na web o seletor recusa sozinho o arquivo sem tipo ("Unsupported file type"): é formato, não erro do app. */
async function abrirSeletor(origem: OrigemDaFoto, opcoes: ImagePicker.ImagePickerOptions) {
  try {
    return origem === 'camera' ? await ImagePicker.launchCameraAsync(opcoes) : await ImagePicker.launchImageLibraryAsync(opcoes);
  } catch (erro) {
    if (Platform.OS === 'web' && erro instanceof Error && /unsupported file type/i.test(erro.message)) {
      throw new FotoRecusada(MENSAGEM_FORMATO_NAO_ACEITO, 'formato');
    }
    throw erro;
  }
}
