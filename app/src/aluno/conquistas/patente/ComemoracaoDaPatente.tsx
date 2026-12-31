import { lazy, Suspense, useEffect, useRef, type ComponentType } from 'react';

import type { EstiloDoElo, FimDeTemporada } from '../../../api/gamificacaoTipos';
import type { Subida } from './TelaDaPatenteNova';

interface Saidas {
  /** Na montagem da tela. */
  aoMostrar?: () => void;
  aoFechar: () => void;
}
interface Props extends Saidas { subida: Subida }
interface PropsDoFim extends Saidas { fim: FimDeTemporada & { estilo?: EstiloDoElo } }

/** O pedaço não carregou ao rever (caiu a internet, o app foi atualizado): segue sem a tela. */
function NaoCarregou({ aoFechar }: Saidas) {
  const fechar = useRef(aoFechar);
  useEffect(() => { fechar.current(); }, []);
  return null;
}

/** As telas cheias só carregam quando vão aparecer: quase nunca, e nunca na entrada do app. */
export const carregarTelaDaPatente = () => import('./TelaDaPatenteNova');
const TelaDaPatenteNova = lazy<ComponentType<Props>>(() => carregarTelaDaPatente().catch(() => ({ default: NaoCarregou })));

/** A comemoração em tela cheia, ou nada. */
export function ComemoracaoDaPatente({ subida, ...resto }: Omit<Props, 'subida'> & { subida: Subida | null }) {
  return subida ? <Suspense fallback={null}><TelaDaPatenteNova subida={subida} {...resto} /></Suspense> : null;
}

export const carregarTelaDoFimDeTemporada = () => import('./TelaDoFimDeTemporada');
const TelaDoFimDeTemporada = lazy<ComponentType<PropsDoFim>>(() => carregarTelaDoFimDeTemporada().catch(() => ({ default: NaoCarregou })));

/** O fim da temporada em tela cheia (o rank final e depois a temporada nova), ou nada. */
export function ComemoracaoDoFimDeTemporada({ fim, ...resto }: Omit<PropsDoFim, 'fim'> & { fim: PropsDoFim['fim'] | null }) {
  return fim ? <Suspense fallback={null}><TelaDoFimDeTemporada fim={fim} {...resto} /></Suspense> : null;
}
