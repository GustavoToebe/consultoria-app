import { useLocalSearchParams } from 'expo-router';

import { LARGURA_LISTA } from '../../../tema/tokens';
import { PainelImportacaoAssistida } from '../../../treinador/importacao/PainelImportacaoAssistida';
import { Tela } from '../../../ui/Tela';

export default function ImportacaoAssistidaTela() {
  const { sessaoId } = useLocalSearchParams<{ sessaoId?: string }>();
  return (
    <Tela bordas={['top']} largura={LARGURA_LISTA}>
      {/* O cabeçalho mora no painel (10/12): ele leva o "Cancelar importação" da sessão aberta. */}
      <PainelImportacaoAssistida sessaoIdInicial={typeof sessaoId === 'string' && sessaoId ? sessaoId : undefined} />
    </Tela>
  );
}
