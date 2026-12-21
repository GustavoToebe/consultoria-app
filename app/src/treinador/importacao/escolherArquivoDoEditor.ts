import * as DocumentPicker from 'expo-document-picker';
import { Platform } from 'react-native';

import { formulario } from './formularioDaImportacao';

const TIPOS = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/png',
];

/** O arquivo escolhido pronto para enviar (`formulario` já montado) e se é PDF (o PDF de formato conhecido é lido sem IA). Nulo = a pessoa cancelou. */
export async function escolherArquivoDoEditor(): Promise<{ dados: FormData; ehPdf: boolean } | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: TIPOS, multiple: false, copyToCacheDirectory: true });
  const asset = res.canceled ? null : res.assets?.[0];
  if (!asset) return null;
  const tipo = asset.mimeType ?? 'application/octet-stream';
  const parte = Platform.OS === 'web' && asset.file ? asset.file : { uri: asset.uri, name: asset.name, type: tipo };
  return { dados: await formulario({ nome: asset.name, tamanho: asset.size, parte }), ehPdf: tipo === 'application/pdf' };
}
