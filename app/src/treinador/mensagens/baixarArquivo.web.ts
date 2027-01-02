import { urlDeEnvioValida } from '../../dominio/midiaDoTreino';
import { ehDesktop } from '../../plataforma/ambiente';
import { invocarComandoDesktop } from '../../plataforma/ponteDesktop';

/** Web: vai ao endereço de 5 min, que responde como anexo (a página fica onde está). Como em `treinador/posts/baixarMaterial.web`. */
export async function baixarArquivo(url: string, _nome: string, _tipoMime: string): Promise<void> {
  if (!urlDeEnvioValida(url)) throw new Error('Endereço inválido.');
  if (ehDesktop()) await invocarComandoDesktop<void>('sistema_abrir_link_externo', { url });
  else window.location.assign(url);
}
