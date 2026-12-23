import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import { LIMITES_DO_CONTRATO, type PdfEscolhido } from '../api/contratos';
import { erroDoPdfEscolhido } from '../dominio/contratos';

/**
 * Celular: o seletor copia o PDF para o cache do app, e o contrato leva CPF e endereço. Apaga a cópia ao trocar o arquivo e
 * ao fechar a folha. Na web o arquivo é só um `File` na memória: nada a apagar.
 */
export function descartarPdf(arquivo: PdfEscolhido | null): void {
  if (!arquivo || Platform.OS === 'web' || !('uri' in arquivo.parte)) return;
  try {
    const copia = new File(arquivo.parte.uri);
    if (copia.exists) copia.delete();
  } catch {
    // Já apagado ou fora do alcance do app: nada a fazer.
  }
}

export interface PdfConferido { arquivo: PdfEscolhido; erro: string | null }

/** Web: o PDF escolhido ou solto na área (`ui/AreaDeEnvio`), conferido pela regra de `dominio/contratos`. */
export async function conferirPdfDaWeb(file: globalThis.File): Promise<PdfConferido> {
  const inicio = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  return { arquivo: { nome: file.name, tamanho: file.size, parte: file }, erro: erroDoPdfEscolhido({ nome: file.name, tipo: file.type, tamanho: file.size, inicio }) };
}

/**
 * Abre o seletor do sistema (só PDF) e confere o arquivo pela regra de `dominio/contratos` (tipo, tamanho e os primeiros
 * bytes `%PDF-`). Nulo = a pessoa cancelou. Nada é guardado: o arquivo fica só na memória da folha.
 */
export async function escolherPdf(): Promise<PdfConferido | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
  const a = r.canceled ? undefined : r.assets[0];
  if (!a) return null;
  if (Platform.OS === 'web' && a.file) return conferirPdfDaWeb(a.file);
  const tamanho = a.size ?? null;
  // No celular só dá para ler o arquivo inteiro: não lê o que já passou do teto.
  const grande = tamanho != null && tamanho > LIMITES_DO_CONTRATO.arquivoPdf;
  const inicio = grande ? null : (await new File(a.uri).bytes()).subarray(0, 5);
  const arquivo: PdfEscolhido = { nome: a.name, tamanho, parte: { uri: a.uri } };
  return { arquivo, erro: erroDoPdfEscolhido({ nome: a.name, tipo: a.mimeType, tamanho, inicio }) };
}
