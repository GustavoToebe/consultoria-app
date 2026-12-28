import { useLocalSearchParams } from 'expo-router';

import { LARGURA_LISTA } from '../../../tema/tokens';
import { PainelImportacaoAssistida } from '../../../treinador/importacao/PainelImportacaoAssistida';
import { Tela } from '../../../ui/Tela';

export default function ImportacaoAssistidaTela() {
  const { sessaoId, trazer, entrada } = useLocalSearchParams<{ sessaoId?: string; trazer?: string; entrada?: string }>();
  return (
    <Tela bordas={['top']} largura={LARGURA_LISTA}>
      {/* O cabeçalho mora no painel (10/12): ele leva o "Cancelar importação" da sessão aberta. */}
      <PainelImportacaoAssistida sessaoIdInicial={typeof sessaoId === 'string' && sessaoId ? sessaoId : undefined}
        trazer={typeof trazer === 'string' ? trazer : undefined} colarTexto={entrada === 'texto'} />
    </Tela>
  );
}
