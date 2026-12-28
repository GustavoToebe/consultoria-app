import { Linking } from 'react-native';

import { linkParaAbrir } from '../dominio/links';
import { ehDesktop } from '../plataforma/ambiente';
import { invocarComandoDesktop } from '../plataforma/ponteDesktop';

/**
 * Abre um link de produto fora do app (navegador), sem token nem cookie, como o vídeo. Só abre `https` que passa em
 * `linkExternoSeguro`; devolve `false` se não abriu (link ruim ou o sistema recusou), para a tela avisar.
 * No Overtraining Desktop, invoca `sistema_abrir_link_externo` para abrir no navegador padrão do sistema operacional
 * (com fallback seguro para `Linking.openURL` se o comando não responder).
 */
export async function abrirLinkExterno(url: string | null | undefined): Promise<boolean> {
  const seguro = linkParaAbrir(url);
  if (!seguro) return false;

  if (ehDesktop() && seguro.toLowerCase().startsWith('https://')) {
    try {
      await invocarComandoDesktop<void>('sistema_abrir_link_externo', { url: seguro });
      return true;
    } catch {
      // Fallback seguro caso o comando nativo não esteja disponível ou não responda.
    }
  }

  try {
    await Linking.openURL(seguro);
    return true;
  } catch {
    return false;
  }
}
