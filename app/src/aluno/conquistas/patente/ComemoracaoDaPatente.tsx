import { lazy, Suspense, useEffect, useRef, type ComponentType } from 'react';

import type { Subida } from './TelaDaPatenteNova';

interface Props {
  subida: Subida;
  /** Na montagem da tela. */
  aoMostrar?: () => void;
  aoFechar: () => void;
}

/** O pedaço não carregou ao rever (caiu a internet, o app foi atualizado): segue sem a tela. */
function NaoCarregou({ aoFechar }: Props) {
  const fechar = useRef(aoFechar);
  useEffect(() => { fechar.current(); }, []);
  return null;
}

/** A tela cheia só carrega quando vai aparecer: quase nunca, e nunca na entrada do app. */
export const carregarTelaDaPatente = () => import('./TelaDaPatenteNova');
const TelaDaPatenteNova = lazy<ComponentType<Props>>(() => carregarTelaDaPatente().catch(() => ({ default: NaoCarregou })));

/** A comemoração em tela cheia, ou nada. */
export function ComemoracaoDaPatente({ subida, ...resto }: Omit<Props, 'subida'> & { subida: Subida | null }) {
  return subida ? <Suspense fallback={null}><TelaDaPatenteNova subida={subida} {...resto} /></Suspense> : null;
}
