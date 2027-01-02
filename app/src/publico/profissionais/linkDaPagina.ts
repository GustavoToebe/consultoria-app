import { Platform, Share } from 'react-native';

import { compartilharFoiCancelado } from '../../dominio/convidarAmigo';
import { linkDoProfissional } from '../../dominio/paginaDoProfissional';
import { ehDesktop } from '../../plataforma/ambiente';
import { useAviso } from '../../ui/Aviso';
import { copiarOuFalhar } from '../../ui/copiarOuFalhar';

/** A origem aberta na web; sem ela (celular e app de computador, que roda num endereço interno) vale a pública do app. */
export const origemDoLink = () => (Platform.OS === 'web' && !ehDesktop() ? window.location.origin : undefined);

/**
 * "Copiar link" e "Compartilhar" da página do profissional ou, com `montar`, da consultoria (a página e o editor). Na web, com a origem aberta. Sem a folha do sistema,
 * ou se ela recusar (o navegador de dentro do Instagram), compartilhar copia; se nem copiar der, o aviso mostra o link.
 */
export function useLinkDaPagina(codigo: string, nome: string, montar = linkDoProfissional) {
  const { avisar } = useAviso();
  const link = montar(codigo, origemDoLink());
  const copiar = () => copiarOuFalhar(link).then(
    () => avisar('Link copiado.', 'sucesso'),
    () => avisar(`Não foi possível copiar. O link é ${link}`, 'neutro'),
  );
  const compartilhar = async () => {
    try {
      if (Platform.OS !== 'web') await Share.share({ message: link });
      else if (typeof navigator.share === 'function') await navigator.share({ title: nome, url: link });
      else await copiar();
    } catch (e) {
      if (!compartilharFoiCancelado(e)) await copiar();
    }
  };
  return { link, copiar, compartilhar };
}
