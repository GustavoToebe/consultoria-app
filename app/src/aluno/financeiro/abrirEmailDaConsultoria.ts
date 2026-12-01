import { Linking, Platform } from 'react-native';

/**
 * Abre o `mailto:` da consultoria (já conferido por `contatoDoAcessoPausado`), no molde de `ui/abrirEmailDoSuporte`: na web
 * um link clicado (o `window.open` do `Linking` abria aba vazia), no celular `Linking.openURL`. `false` quando o aparelho
 * recusa (sem app de e-mail); na web o navegador não diz se havia programa de e-mail, então `true` depois de entregar o link.
 */
export async function abrirEmailDaConsultoria(mailto: string): Promise<boolean> {
  try {
    if (Platform.OS === 'web') {
      const a = document.createElement('a');
      a.href = mailto;
      a.rel = 'noopener';
      a.click();
      return true;
    }
    await Linking.openURL(mailto);
    return true;
  } catch {
    return false;
  }
}
