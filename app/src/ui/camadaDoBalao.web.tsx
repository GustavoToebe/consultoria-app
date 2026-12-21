import type { ReactNode, ReactPortal } from 'react';

import { usePortalDaFolha } from './portalDaFolha';

// O app não tem os tipos do react-dom (vem com o react-native-web); só o `createPortal` é usado.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createPortal } = require('react-dom') as { createPortal: (filhos: ReactNode, no: Element) => ReactPortal };

/**
 * Onde mora o balão das dicas na web (15/12): fora do modal e do cartão, para nenhum `overflow` cortá-lo.
 * - Dentro de uma `Folha`: no nó do portal dela (o mesmo do `PainelConfirmacao`), dentro do `Modal`, acima do véu e na
 *   trava de foco dele (o Tab chega ao "Saiba mais").
 * - Fora: num nó próprio no fim do `body`, por cima do app e abaixo do aviso (`ui/camadaDoAviso`, 2147482999).
 */
let no: HTMLDivElement | null = null;

function noDoBalao(): HTMLDivElement {
  if (!no) {
    no = document.createElement('div');
    no.setAttribute('data-camada', 'balao');
    Object.assign(no.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '2147482998' });
  }
  if (!no.isConnected) document.body.appendChild(no);
  return no;
}

export function CamadaDoBalao({ children }: { children: ReactNode; aoFechar?: () => void }) {
  const folha = usePortalDaFolha();
  if (typeof document === 'undefined') return children;
  return createPortal(children, folha?.elemento?.isConnected ? folha.elemento : noDoBalao());
}
