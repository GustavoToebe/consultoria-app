import { ClipboardList } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { LARGURA_DO_RESUMO_DO_TREINO } from '../../dominio/colunasDoEditor';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { PainelRecolhivel, usePainelRecolhivel } from '../plano/PainelRecolhivel';
import { FixoAbaixoDaBarra } from '../plano/TelaDoEditor';
import { TrilhoDoPainel } from '../plano/TrilhoDoPainel';

/** Chave do painel na preferência `paineisRecolhidos` (por aparelho). */
export const PAINEL_DO_RESUMO = 'editor:resumo-da-sessao';

/**
 * A 3ª coluna do editor de treino (a partir da faixa larga): o cartão "Resumo da sessão", grudado abaixo da barra. Com
 * `recolhivel` (plano do aluno, 10/12) recolhe num trilho estreito com o botão de expandir e o ícone do resumo, e o
 * inspetor fica com o espaço; lembrado no aparelho.
 */
export function ColunaDoResumo({ recolhivel, children }: { recolhivel: boolean; children: ReactNode }) {
  const { cores } = useTema();
  const painel = usePainelRecolhivel(PAINEL_DO_RESUMO, recolhivel);
  return (
    <FixoAbaixoDaBarra rola style={painel.recolhido ? estilos.recolhida : estilos.coluna} testID="coluna-resumo-sessao">
      <PainelRecolhivel painel={painel} nome="resumo da sessão" lado="direita"
        trilho={(expandir) => (
          <TrilhoDoPainel rotulo="Resumo da sessão recolhido">
            {expandir}
            <View aria-hidden style={estilos.icone}><ClipboardList size={20} color={cores.textoSuave} strokeWidth={2} /></View>
          </TrilhoDoPainel>
        )}>
        {(recolher) => <Cartao faixa titulo="Resumo da sessão" acoes={recolher}>{children}</Cartao>}
      </PainelRecolhivel>
    </FixoAbaixoDaBarra>
  );
}

const estilos = StyleSheet.create({
  coluna: { width: LARGURA_DO_RESUMO_DO_TREINO, flexShrink: 0, alignSelf: 'flex-start' },
  recolhida: { flexShrink: 0, alignSelf: 'flex-start' },
  icone: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' },
});
