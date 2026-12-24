import * as DocumentPicker from 'expo-document-picker';
import { Platform } from 'react-native';

import type { ArquivoEscolhido } from './formularioDaImportacao';

/** O seletor de arquivos da importação, vários de uma vez. Lista vazia = a pessoa desistiu. */
export async function escolherDocumentos(): Promise<ArquivoEscolhido[]> {
  const res = await DocumentPicker.getDocumentAsync({
    multiple: true,
    type: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/csv',
      '*/*',
    ],
    copyToCacheDirectory: true,
  });
  if (res.canceled || !res.assets) return [];
  // Fora da web o envio vai pelos bytes (`anexarArquivoDoAparelho`, via `formulario`), como a importação manual (0.4).
  return res.assets.map((a) => ({
    nome: a.name,
    tamanho: a.size,
    parte: Platform.OS === 'web' && a.file ? a.file : { uri: a.uri, name: a.name, type: a.mimeType ?? 'application/octet-stream' },
  }));
}
