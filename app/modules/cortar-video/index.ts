import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

/**
 * Nome do módulo nativo local `modules/cortar-video` (Android: media3 Transformer; iOS: AVFoundation).
 *
 * Decisões: o corte é nosso, e não o `allowsEditing` do seletor, para controlar trecho e tamanho (o app só aceita vídeo de
 * até 25 MB e 30 s) do mesmo jeito nas duas plataformas. Nenhuma permissão nova: o módulo só lê o arquivo que o seletor já
 * entregou e grava no cache do app (fora do backup).
 */
export const NOME_DO_MODULO = 'CortarVideo';

export interface VideoCortado {
  /** `file://` do arquivo novo, no cache do app. */
  uri: string;
  duracaoMs: number;
  /** Bytes. */
  tamanho: number;
}

interface ModuloCortarVideo {
  cortar(uri: string, inicioMs: number, fimMs: number): Promise<VideoCortado>;
  apagar(uri: string): Promise<boolean>;
}

function modulo(): ModuloCortarVideo | null {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return null;
  return requireOptionalNativeModule<ModuloCortarVideo>(NOME_DO_MODULO);
}

/** true só no Android e no iOS com o módulo nativo presente (false na web e em build sem o módulo, ex.: Expo Go). */
export function cortarVideoDisponivel(): boolean {
  return modulo() !== null;
}

/** Corta [inicioMs, fimMs] do vídeo `uri` (file://) e devolve o arquivo novo no cache do app. Rejeita com Error de mensagem em português se falhar. */
export async function cortarVideo(uri: string, inicioMs: number, fimMs: number): Promise<VideoCortado> {
  const nativo = modulo();
  if (!nativo) throw new Error('Cortar vídeo não está disponível neste aparelho.');
  try {
    return await nativo.cortar(uri, inicioMs, fimMs);
  } catch (erro) {
    const mensagem = erro instanceof Error && erro.message ? erro.message : '';
    throw new Error(mensagem || 'Não foi possível cortar o vídeo.');
  }
}

/** Apaga um arquivo cortado por este módulo (só dentro do cache do app; ignora o que não for dele). Nunca lança. */
export async function apagarVideoCortado(uri: string): Promise<void> {
  try {
    await modulo()?.apagar(uri);
  } catch {
    // arquivo do cache: sobra no máximo até a limpeza de 24 h do próximo corte
  }
}
