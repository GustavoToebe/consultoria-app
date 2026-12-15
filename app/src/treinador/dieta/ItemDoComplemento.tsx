import { ChevronRight, FlaskConical, ListChecks, Pill, StickyNote, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { AbaDosComplementos } from '../../dominio/complementosDaDieta';
import type { ComplementoNoIndice } from '../../dominio/indiceDaDieta';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../../tema/tokens';
import { coresDaEdicao } from '../../ui/selecao';
import { SeloEditando } from '../../ui/SeloEditando';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

const ICONE: Record<AbaDosComplementos, LucideIcon> = { orientacoes: ListChecks, observacoes: StickyNote, suplementacao: Pill, outros: FlaskConical };

/**
 * Um complemento no índice do editor de dieta (30/11): o item da lista das refeições (`plano/ItemDaListaDoEditor`) com o
 * ícone do complemento no lugar do número (não é uma posição: a ordem é fixa). Mesmo estado de edição (fundo, contorno e
 * barra de ação, ícone cheio, "Editando", `aria-current`), selo da pendência e a seta. Cópia e não variante da peça
 * compartilhada porque o número dela é obrigatório; se uma terceira tela pedir ícone, vale levar a opção para lá.
 */
export function ItemDoComplemento({ item: bruto, escolhido, aoEscolher, leitura = false }: {
  item: ComplementoNoIndice; escolhido: boolean; aoEscolher: () => void;
  /** O editor em leitura (15/12): o escolhido sem "Editando" e sem o selo da pendência (o que falta se resolve no editor). */
  leitura?: boolean;
}) {
  const item = leitura ? { ...bruto, pendencia: undefined } : bruto;
  const { cores, bordas } = useTema();
  const edicao = coresDaEdicao(cores);
  const Icone = ICONE[item.aba];
  const perigo = item.pendencia?.tipo === 'perigo';
  const borda = escolhido ? edicao.borda : perigo ? cores.perigo : 'transparent';
  const rotulo = [item.titulo, item.meta, item.pendencia ? `pendente: ${item.pendencia.texto.toLowerCase()}` : null].filter(Boolean).join(', ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: escolhido }}
      aria-current={escolhido ? 'true' : undefined}
      accessibilityLabel={rotulo}
      onPress={aoEscolher}
      // Passar o mouse só contorna (30/11, correções): o fundo `sobre` no item parado sob o ponteiro lia como "escolhido".
      style={(s) => [
        estilos.item,
        {
          borderWidth: bordas.bloco,
          borderLeftWidth: BARRA,
          borderColor: !escolhido && !perigo && sobre(s) ? cores.borda : borda,
          borderLeftColor: perigo ? cores.perigo : !escolhido && sobre(s) ? cores.borda : borda,
          backgroundColor: escolhido ? edicao.fundo : 'transparent',
          boxShadow: escolhido ? edicao.halo : undefined,
        },
      ]}>
      <View aria-hidden style={[estilos.caixa, escolhido ? { backgroundColor: cores.acao, borderColor: cores.acao } : { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
        <Icone size={16} color={escolhido ? cores.sobreAcao : cores.textoSuave} strokeWidth={2} />
      </View>
      <View style={estilos.meio}>
        <Texto style={estilos.nome} numberOfLines={2}>{item.titulo}</Texto>
        {escolhido && !leitura ? <SeloEditando /> : null}
        {item.pendencia ? <View style={estilos.selo}><Selo texto={item.pendencia.texto} tipo={item.pendencia.tipo} /></View> : null}
        <Texto variante="pequeno" numerico numberOfLines={1}>{item.meta}</Texto>
      </View>
      <ChevronRight size={18} color={escolhido ? cores.acao : cores.textoSuave} strokeWidth={2} />
    </Pressable>
  );
}

/** Barra da esquerda, sempre com a mesma largura (a do item das refeições). */
const BARRA = 4;

const estilos = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.25), minHeight: ALVO_TOQUE, borderRadius: 12, paddingVertical: espaco(1), paddingHorizontal: espaco(1.25) },
  // A caixinha de 28 do número (`ui/NumeroInvertido`).
  caixa: { width: 28, height: 28, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  meio: { flex: 1, gap: 4 },
  nome: { fontFamily: fontes.semi, fontSize: 15, lineHeight: 20 },
  selo: { flexDirection: 'row' },
});
