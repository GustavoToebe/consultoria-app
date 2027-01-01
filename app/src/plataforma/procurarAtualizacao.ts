import { Platform } from 'react-native';

import { lerVersaoPublicada, situacaoDaVersao, versaoEmbutidaValida } from '../dominio/versaoDoApp';

export interface VersaoProcurada {
  situacao: 'atual' | 'nova';
  /** Só web: a versão publicada, para recarregar nela. */
  versao: string | null;
}

/** "Procurar atualização" (Ajustes): `null` = não deu para saber (sem internet, sem meta, build sem OTA). */
export async function procurarAtualizacao(): Promise<VersaoProcurada | null> {
  try {
    if (Platform.OS === 'web') {
      const embutida = versaoEmbutidaValida(document.querySelector<HTMLMetaElement>('meta[name="overtraining-version"]')?.content);
      const resposta = await fetch('/version.json', { cache: 'no-store' });
      const publicada = resposta.ok ? lerVersaoPublicada(await resposta.json()) : null;
      if (!embutida || !publicada) return null;
      return { situacao: situacaoDaVersao(embutida, publicada) === 'atual' ? 'atual' : 'nova', versao: publicada.versao };
    }
    // require sob demanda, como em `versaoDoCliente`: o módulo nativo não existe no Jest.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Updates = require('expo-updates') as typeof import('expo-updates');
    if (!Updates.isEnabled || __DEV__) return null;
    const verificacao = await Updates.checkForUpdateAsync();
    // Só baixa: entra na próxima abertura, sem reiniciar no meio de um treino ou de uma gravação.
    if (verificacao.isAvailable) await Updates.fetchUpdateAsync();
    return { situacao: verificacao.isAvailable ? 'nova' : 'atual', versao: null };
  } catch {
    return null;
  }
}
