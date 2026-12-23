import { router, usePathname, type Href } from 'expo-router';

import { mesmaTela } from '../../dominio/mesmaTela';
import { useSaidaGuardada } from '../../ui/GuardaDeSaida';
import { useAgente } from './agente';

/** Abre uma tela a partir da conversa: a folha (celular) fecha, a janela e a coluna ficam; alteração não salva pergunta antes. */
export function useIrPara(): (href: Href) => void {
  const agente = useAgente()!;
  const caminho = usePathname();
  const { confirmar } = useSaidaGuardada();
  return (href) => {
    if (agente.modo === 'folha') agente.fechar();
    if (!mesmaTela(caminho, href)) confirmar(() => router.navigate(href));
  };
}
