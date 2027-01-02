import * as DocumentPicker from 'expo-document-picker';
import { Platform } from 'react-native';

import type { ArquivoEscolhido } from './formularioDaImportacao';

const PDF = 'application/pdf';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** O arquivo do "Trazer pronto"; o PDF de formato conhecido é lido sem IA (`ehPdf`). */
export type ArquivoDoEditor = ArquivoEscolhido & { ehPdf: boolean };

const ehPdf = (nome: string, tipo: string | undefined) => tipo === PDF || nome.toLowerCase().endsWith('.pdf');

/** Abre o seletor do aparelho. Nulo = a pessoa cancelou. */
export async function escolherArquivoDoEditor(comImagem: boolean): Promise<ArquivoDoEditor | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: [PDF, DOCX, ...(comImagem ? ['image/jpeg', 'image/png'] : [])], multiple: false, copyToCacheDirectory: true });
  const asset = res.canceled ? null : res.assets?.[0];
  if (!asset) return null;
  const parte = Platform.OS === 'web' && asset.file ? asset.file : { uri: asset.uri, name: asset.name, type: asset.mimeType ?? 'application/octet-stream' };
  return { nome: asset.name, tamanho: asset.size, parte, ehPdf: ehPdf(asset.name, asset.mimeType) };
}

/** A planilha dos alimentos da biblioteca. Nulo = a pessoa cancelou. */
export async function escolherPlanilha(): Promise<ArquivoDoEditor | null> {
  // O tipo do CSV muda de sistema para sistema (como na Importação): na web valem as extensões; no aparelho, o nome é conferido depois.
  const type = ['text/csv', 'text/comma-separated-values', XLSX, ...(Platform.OS === 'web' ? ['.csv', '.xlsx'] : ['*/*'])];
  const res = await DocumentPicker.getDocumentAsync({ type, multiple: false, copyToCacheDirectory: true });
  const asset = res.canceled ? null : res.assets?.[0];
  if (!asset) return null;
  const parte = Platform.OS === 'web' && asset.file ? asset.file : { uri: asset.uri, name: asset.name, type: asset.mimeType ?? 'application/octet-stream' };
  return { nome: asset.name, tamanho: asset.size, parte, ehPdf: false };
}

/** O arquivo solto sobre a área (só na web). */
export const arquivoSolto = (arquivo: File): ArquivoDoEditor => ({ nome: arquivo.name, tamanho: arquivo.size, parte: arquivo, ehPdf: ehPdf(arquivo.name, arquivo.type) });
