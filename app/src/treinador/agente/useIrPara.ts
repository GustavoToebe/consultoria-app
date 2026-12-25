import { router, usePathname, type Href } from 'expo-router';

import { mesmaTela } from '../../dominio/mesmaTela';
import { useSaidaGuardada } from '../../ui/GuardaDeSaida';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { useAgente } from './agente';

/**
 * Abre uma tela a partir da conversa: a folha (celular) fecha, a janela e a coluna ficam; alteração não salva pergunta antes. Na
 * tela já aberta só navega quando o endereço pede algo dela (`?fonte=`).
 */
export function useIrPara(): (href: Href) => void {
  const agente = useAgente()!;
  const caminho = usePathname();
  const { confirmar } = useSaidaGuardada();
  return (href) => {
    const ir = () => {
      if (!mesmaTela(caminho, href) || String(href).includes('?')) confirmar(() => router.navigate(href));
    };
    if (agente.modo !== 'folha') { ir(); return; }
    agente.fechar();
    // Navegar com a folha ainda no histórico deixaria a entrada dela para trás.
    depoisDeFecharAsFolhas(ir);
  };
}
