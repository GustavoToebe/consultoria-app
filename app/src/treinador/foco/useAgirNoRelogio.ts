import { agirNoRelogio } from '../../desktop/relogioDesktop';
import type { AcaoDoRelogio } from '../../dominio/relogio';
import { useAviso } from '../../ui/Aviso';

/** Pede ao Rust e diz se deu certo; a falha vira aviso na tela. O retrato novo chega pelo `useRelogio`. */
export function useAgirNoRelogio() {
  const { avisar } = useAviso();
  return async (acao: AcaoDoRelogio): Promise<boolean> => {
    try {
      await agirNoRelogio(acao);
      return true;
    } catch {
      avisar('Não deu para fazer isso agora. Tente de novo.', 'perigo');
      return false;
    }
  };
}
