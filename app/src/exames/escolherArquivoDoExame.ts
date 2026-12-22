import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import type { ArquivoDoExame } from '../api/exames';
import { erroDoPdfDoExame, LIMITES_DO_EXAME, MENSAGEM_DA_FOTO_GRANDE } from '../dominio/exames';
import { escolherFoto, FotoRecusada, type OrigemDaFoto } from '../aluno/atualizacao/fotos/prepararFoto';
import { apagarTemporaria } from '../aluno/atualizacao/fotos/fotosLocais';

/** O arquivo pronto para enviar; `descartar` apaga a cópia temporária do celular (na web não há o que apagar). */
export interface ArquivoEscolhido {
  arquivo: ArquivoDoExame;
  descartar: () => Promise<void>;
}

const semDescarte = async () => undefined;

/** Abre o seletor (só PDF) e confere tamanho e assinatura. `null` = a pessoa cancelou; recusa lança `FotoRecusada` com o texto para a tela. */
export async function escolherPdfDoExame(): Promise<ArquivoEscolhido | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
  const a = r.canceled ? undefined : r.assets[0];
  if (!a) return null;
  const web = Platform.OS === 'web' && a.file;
  const tamanho = web ? a.file!.size : a.size ?? null;
  // No celular só dá para ler o arquivo inteiro: não lê o que já passou do teto.
  const grande = tamanho !== null && tamanho > LIMITES_DO_EXAME.arquivoBytes;
  const inicio = web ? new Uint8Array(await a.file!.slice(0, 5).arrayBuffer()) : grande ? null : (await new File(a.uri).bytes()).subarray(0, 5);
  const erro = erroDoPdfDoExame({ tamanho, inicio });
  const descartar = web ? semDescarte : () => apagarTemporaria(a.uri);
  if (erro) {
    await descartar();
    throw new FotoRecusada(erro);
  }
  return { arquivo: { nome: 'exame.pdf', tipo: 'application/pdf', parte: web ? a.file! : { uri: a.uri } }, descartar };
}

/** Foto do laudo: JPEG reduzido até caber em 10 MB e sem EXIF (o mesmo seletor das fotos de atualização). */
export async function escolherFotoDoExame(origem: OrigemDaFoto): Promise<ArquivoEscolhido | null> {
  const pronta = await escolherFoto(origem, { lados: [2400, 2000, 1600, 1200, 900], bytesMaximo: LIMITES_DO_EXAME.arquivoBytes }).catch((e: unknown) => {
    // O texto padrão fala em "foto"; aqui o limite é do arquivo do laudo.
    throw e instanceof FotoRecusada && e.motivo === 'grande' ? new FotoRecusada(MENSAGEM_DA_FOTO_GRANDE, 'grande') : e;
  });
  if (!pronta) return null;
  const web = Platform.OS === 'web';
  // Na web o JPEG já vem em memória (nunca `fetch` de `blob:`: a CSP recusa).
  const parte = web ? pronta.arquivo! : { uri: pronta.uri, conteudo: pronta.arquivo };
  return { arquivo: { nome: 'exame.jpg', tipo: 'image/jpeg', parte }, descartar: web ? semDescarte : () => apagarTemporaria(pronta.uri) };
}
