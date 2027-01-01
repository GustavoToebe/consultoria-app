import type { ArquivoDeMaterial } from '../../api/posts';
import { ehDesktop } from '../../plataforma/ambiente';
import { invocarComandoDesktop } from '../../plataforma/ponteDesktop';

/**
 * Web: navega até o endereço de 5 min, que responde como anexo (a página não sai do lugar); `fetch` é barrado pelo `connect-src 'self'`,
 * e uma aba nova depois da resposta da API seria pop-up bloqueado. Não usa o `abrirLinkExterno`: o endereço assinado passa dos 500
 * caracteres que ele aceita. No desktop, abre no navegador do sistema.
 */
export async function baixarMaterial(url: string, _titulo: string, _arquivo: ArquivoDeMaterial): Promise<void> {
  if (new URL(url).protocol !== 'https:') throw new Error('Endereço inválido.');
  if (ehDesktop()) await invocarComandoDesktop<void>('sistema_abrir_link_externo', { url });
  else window.location.assign(url);
}
