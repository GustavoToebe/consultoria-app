import * as DocumentPicker from 'expo-document-picker';
import { File as ArquivoDoAparelho } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import type { ArquivoDoExame, TipoDoArquivoDoExame } from '../api/exames';
import { abrirNoNavegador } from '../aluno/atualizacao/fotos/abrirNoNavegador';
import { apagarTemporaria } from '../aluno/atualizacao/fotos/fotosLocais';
import { FotoRecusada, prepararFoto } from '../aluno/atualizacao/fotos/prepararFoto';
import { ANEXO_DO_EXAME, erroDaFotoDoExame, mensagemDaFotoGrande, tipoDoArquivoEscolhido, type RegraDoAnexo } from '../dominio/exames';
import { MENSAGEM_FOTO_NAO_LIDA, selecaoDeFotos } from '../dominio/fotosAtualizacao';
import { novoUid } from '../dominio/uid';

const WEB = Platform.OS === 'web';
/** O laudo precisa ficar legível: a foto começa em 2400 px e só desce para caber em 10 MB. */
const LADOS = [2400, 2000, 1600, 1200, 900] as const;

/** Um arquivo pronto para enviar. `nome` só aparece na tela: não vai à API (pode trazer o nome da pessoa). */
export interface ArquivoEscolhido {
  chave: string;
  nome: string;
  tamanho: number | null;
  tipo: TipoDoArquivoDoExame;
  /** Endereço da miniatura (só foto). */
  previa: string | null;
  arquivo: ArquivoDoExame;
  /** Os bytes, para ver antes de salvar. */
  ler: () => Promise<Blob>;
  /** Apaga a cópia temporária do celular; na web não há o que apagar. */
  descartar: () => Promise<void>;
}

/** O que o seletor (ou o soltar) entregou, antes de conferir. */
export interface Candidato { nome: string; uri: string; tamanho: number | null; largura: number; altura: number; file?: File }

export const candidatoDoFile = (file: File): Candidato => ({ nome: file.name, uri: URL.createObjectURL(file), tamanho: file.size, largura: 0, altura: 0, file });

/** O seletor de arquivos do sistema, com PDF e foto juntos. No navegador do celular ele já oferece câmera, galeria e arquivos. */
export async function escolherArquivos(varios = true): Promise<Candidato[]> {
  const tipos = ['application/pdf', 'image/*'];
  const r = await DocumentPicker.getDocumentAsync({ type: WEB ? [...tipos, '.heic', '.heif'] : tipos, multiple: varios, copyToCacheDirectory: true });
  return r.canceled ? [] : r.assets.map((a) => ({ nome: a.name, uri: a.uri, tamanho: a.size ?? null, largura: 0, altura: 0, file: a.file }));
}

/** Câmera (uma foto) ou galeria (até `vagas`), só no app do celular. */
export async function escolherFotosDoAparelho(origem: 'camera' | 'galeria', vagas: number): Promise<Candidato[]> {
  if (origem === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
    throw new FotoRecusada('Sem permissão para usar a câmera. Libere nos ajustes do aparelho.');
  }
  const { varias, limite } = selecaoDeFotos(origem, vagas);
  const opcoes: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsMultipleSelection: varias, selectionLimit: limite, exif: false };
  const r = origem === 'camera' ? await ImagePicker.launchCameraAsync(opcoes) : await ImagePicker.launchImageLibraryAsync(opcoes);
  return r.canceled ? [] : r.assets.map((a, i) => ({ nome: a.fileName ?? `Foto ${i + 1}`, uri: a.uri, tamanho: a.fileSize ?? null, largura: a.width, altura: a.height }));
}

async function primeirosBytes(c: Candidato): Promise<Uint8Array> {
  if (c.file) return new Uint8Array(await c.file.slice(0, 64).arrayBuffer());
  const aberto = new ArquivoDoAparelho(c.uri).open();
  try {
    return aberto.readBytes(64);
  } finally {
    aberto.close();
  }
}

/** Na web o seletor não informa as medidas; sem elas a foto não é reduzida. O que o navegador não abre (HEIC) fica em 0. */
async function medidas(c: Candidato): Promise<{ width: number; height: number }> {
  if (!WEB || c.largura > 0) return { width: c.largura, height: c.altura };
  const imagem = new Image();
  imagem.src = c.uri;
  await imagem.decode().catch(() => undefined);
  return { width: imagem.naturalWidth, height: imagem.naturalHeight };
}

/**
 * Confere e prepara um arquivo. PDF vai como veio; foto passa pelo mesmo caminho das outras (HEIC aberta no aparelho, girada, JPEG
 * novo sem EXIF nem GPS). Quem não entra devolve o erro com o nome do arquivo; os outros da mesma escolha seguem.
 */
export async function prepararArquivo(c: Candidato, regra: RegraDoAnexo = ANEXO_DO_EXAME): Promise<ArquivoEscolhido | { erro: string }> {
  const soltarOriginal = async () => { if (WEB) URL.revokeObjectURL(c.uri); else await apagarTemporaria(c.uri); };
  try {
    const lido = tipoDoArquivoEscolhido({ nome: c.nome, tamanho: c.tamanho, inicio: await primeirosBytes(c) }, regra);
    if ('erro' in lido) {
      await soltarOriginal();
      return lido;
    }
    if (lido.tipo === 'PDF') {
      return {
        chave: novoUid(), nome: c.nome, tamanho: c.tamanho, tipo: 'PDF', previa: null, descartar: soltarOriginal,
        arquivo: { nome: `${regra.arquivo}.pdf`, tipo: 'application/pdf', parte: c.file ?? { uri: c.uri } },
        ler: async () => c.file ?? new Blob([await new ArquivoDoAparelho(c.uri).arrayBuffer()], { type: 'application/pdf' }),
      };
    }
    const aberta = await abrirNoNavegador({ uri: c.uri, ...(await medidas(c)), file: c.file }, LADOS[0]);
    try {
      const pronta = await prepararFoto(aberta.uri, aberta.width, aberta.height, { lados: LADOS, bytesMaximo: regra.bytes })
        .catch((e: unknown) => { throw e instanceof FotoRecusada && e.motivo === 'grande' ? new FotoRecusada(mensagemDaFotoGrande(regra), 'grande') : e; });
      return {
        chave: novoUid(), nome: c.nome, tamanho: pronta.bytes, tipo: 'JPEG', previa: pronta.uri,
        descartar: async () => { if (!WEB) await apagarTemporaria(pronta.uri); },
        // Na web o JPEG já vem em memória (nunca `fetch` de `blob:`: a CSP recusa).
        arquivo: { nome: `${regra.arquivo}.jpg`, tipo: 'image/jpeg', parte: pronta.arquivo ?? { uri: pronta.uri } },
        ler: async () => pronta.arquivo ?? (await fetch(pronta.uri)).blob(),
      };
    } finally {
      aberta.liberar();
      // A cópia do seletor tem o EXIF original: não fica no aparelho.
      await soltarOriginal();
    }
  } catch (e) {
    return { erro: erroDaFotoDoExame(c.nome, e instanceof FotoRecusada ? e.message : MENSAGEM_FOTO_NAO_LIDA) };
  }
}
