import { ChevronDown, ChevronUp } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { VAO_DO_RECEBIMENTO } from '../../dominio/recebimento';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';
import { PREENCHER_A_COLUNA } from './ColunasDoRecebimento';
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
 * cita só as integrações que aparecem (`descricaoDasIntegracoes`). Nas três colunas (mesma altura), a seção e os cartões
 * esticam até o fim da coluna.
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
      <View nativeID={ID_DO_CORPO} style={[estilos.cartoes, ladoALado ? estilos.lado : null, !visivel ? estilos.oculto : null]}>
        {children}
      </View>
    </View>
  );
}

/**
 * O estilo de cada cartão de integração (vai no `style` do próprio `Cartao`): lado a lado, divide a linha em partes iguais (e a
 * linha estica os dois até a mesma altura); empilhado, os dois crescem e dividem o que sobra até o fim da coluna (a Kiwify pode
 * sumir com o 503, então nenhum deles é "o último" de certeza). Sem base 0: numa coluna sem altura fixa ela encolheria o cartão.
 */
export const estiloDoCartaoDaIntegracao = (ladoALado: boolean) => (ladoALado ? estilos.metade : PREENCHER_A_COLUNA);

const estilos = StyleSheet.create({
  secao: { gap: espaco(2), flexGrow: 1 },
  cabecalho: { gap: 2 },
  alternar: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), alignSelf: 'flex-start', minHeight: ALVO_TOQUE },
  cartoes: { gap: VAO_DO_RECEBIMENTO, flexGrow: 1 },
  // `stretch`: lado a lado, os dois cartões com a mesma altura (a do mais alto), sem buraco embaixo do mais curto.
  lado: { flexDirection: 'row', alignItems: 'stretch' },
  oculto: { display: 'none' },
  metade: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
});
