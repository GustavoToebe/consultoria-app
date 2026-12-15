import { ChevronDown, ChevronUp } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { VAO_DO_RECEBIMENTO } from '../../dominio/recebimento';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';
import { useSecaoAlterada } from './SalvarDoRecebimento';

const TITULO = 'Integrações externas';
const ID_DO_CORPO = 'integracoes-externas';

/**
 * A coluna "Integrações externas" da aba Recebimento: título da seção (h2) e os cartões das integrações (InfinitePay e Kiwify,
 * `Cartao` de nível 3, cada um dono do seu endpoint). Os cartões ficam lado a lado quando a coluna comporta dois de 480
 * (`arranjoDoRecebimento`); cada cartão é filho direto da linha, então a Kiwify que some (chave desligada, 503) deixa a
 * InfinitePay com a linha toda, sem buraco. Abaixo da faixa normal (celular), o título vira o botão que recolhe (nasce
 * recolhido, regra de 18/11); recolhido, o corpo só se esconde (`display: none`), não desmonta: o que foi digitado e o registro
 * no rodapé único continuam, e com alteração não salva ele não recolhe (fica aberto, sem o botão). O `aviso` (conferir a chave
 * gravada) só vem no celular, fora do que recolhe; a partir de 1024 ele mora no topo do cartão da InfinitePay. A `descricao`
 * cita só as integrações que aparecem (`descricaoDasIntegracoes`). Os cartões têm a altura do conteúdo (15/12, regra 4.10):
 * nas três colunas, a diferença para as laterais fica no fim da coluna do meio.
 */
export function IntegracoesExternas({ recolhem, aberta, aoAlternar, ladoALado, descricao, aviso, children }: {
  recolhem: boolean;
  /** Só vale com `recolhem`: o corpo está à vista. */
  aberta: boolean;
  aoAlternar: () => void;
  ladoALado: boolean;
  descricao: string | null;
  aviso?: ReactNode;
  children: ReactNode;
}) {
  const { cores } = useTema();
  // Com alteração não salva não recolhe: o "Salvar" do rodapé pode levar o foco a um campo daqui, e o erro precisa estar à vista.
  const infinitePayAlterada = useSecaoAlterada('infinitepay');
  const kiwifyAlterada = useSecaoAlterada('kiwify');
  const podeRecolher = recolhem && !infinitePayAlterada && !kiwifyAlterada;
  const visivel = !podeRecolher || aberta;
  const Seta = visivel ? ChevronUp : ChevronDown;
  const titulo = <Texto variante="bloco" nivel={2}>{TITULO}</Texto>;
  return (
    <View style={estilos.secao}>
      <View style={estilos.cabecalho}>
        {podeRecolher ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`${TITULO}, ${visivel ? 'expandido' : 'recolhido'}`}
            accessibilityState={{ expanded: visivel }} {...(Platform.OS === 'web' ? { 'aria-controls': ID_DO_CORPO } : null)}
            onPress={aoAlternar} style={({ pressed }) => [estilos.alternar, { opacity: pressed ? 0.7 : 1 }]}>
            {titulo}
            <Seta size={18} color={cores.textoSuave} />
          </Pressable>
        ) : titulo}
        {visivel && descricao ? <Texto variante="suave">{descricao}</Texto> : null}
      </View>
      {aviso}
      {/* `colunasLivres` (15/12): lado a lado, cada cartão tem a altura do conteúdo e a diferença fica embaixo do mais curto. */}
      <View nativeID={ID_DO_CORPO} style={[estilos.cartoes, ladoALado ? estilos.lado : null, !visivel ? estilos.oculto : null]}
        {...(ladoALado ? ({ dataSet: { colunasLivres: 'sim' } } as object) : {})}>
        {children}
      </View>
    </View>
  );
}

/**
 * O estilo de cada cartão de integração (vai no `style` do próprio `Cartao`): lado a lado, divide a largura da linha em partes
 * iguais; nos dois arranjos, a altura é a do conteúdo (15/12, regra 4.10 e pedido do Gustavo: o cartão da InfinitePay esticado
 * até a base das colunas laterais deixava uma faixa vazia entre os passos e o "Como funciona"). A diferença para as colunas
 * laterais fica no fim da coluna.
 */
export const estiloDoCartaoDaIntegracao = (ladoALado: boolean) => (ladoALado ? estilos.metade : undefined);

const estilos = StyleSheet.create({
  secao: { gap: espaco(2) },
  cabecalho: { gap: 2 },
  alternar: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), alignSelf: 'flex-start', minHeight: ALVO_TOQUE },
  cartoes: { gap: VAO_DO_RECEBIMENTO },
  lado: { flexDirection: 'row' },
  oculto: { display: 'none' },
  metade: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, alignSelf: 'flex-start' },
});
