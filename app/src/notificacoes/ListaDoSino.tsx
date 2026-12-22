import {
  Bell, CalendarDays, CirclePause, Dumbbell, FlaskConical, Megaphone, MessageCircle, MessageSquareText, RotateCcw, Smile, Sparkles, TriangleAlert, Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ItemDoSino } from '../api/tipos';
import { acaoDoToque, agruparPorDia, haQuantoTempo, iconeDoTipo, type IconeDoSino } from '../dominio/notificacoes';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';

const ICONES: Record<IconeDoSino, LucideIcon> = {
  calendario: CalendarDays,
  treino: Dumbbell,
  alerta: TriangleAlert,
  nota: MessageSquareText,
  cobranca: Wallet,
  pausa: CirclePause,
  retorno: RotateCcw,
  satisfacao: Smile,
  exame: FlaskConical,
  mensagem: MessageCircle,
  comunicado: Megaphone,
  novidade: Sparkles,
  sino: Bell,
};

/** O que o leitor de tela ouve depois do item: o que o toque faz. */
const DICA_DO_TOQUE = { folha: 'Abre o texto completo', destino: 'Abre a tela do aviso e marca como lida', marcar: 'Marca como lida' } as const;

/**
 * Os itens do sino agrupados por dia (Brasília): "Hoje", "Ontem", "05/10". Cada grupo tem o título do dia e a lista; o item
 * não lido tem o título em seminegrito e o ponto na cor de ação (o mesmo "Não vista" das Novidades), com "não lida" no nome.
 */
export function ListaDoSino({ itens, aoTocar, agora }: { itens: readonly ItemDoSino[]; aoTocar: (item: ItemDoSino) => void; agora?: Date }) {
  const grupos = agruparPorDia(itens, agora);
  return (
    <View style={estilos.grupos}>
      {grupos.map((g) => (
        <View key={g.dia} style={estilos.grupo}>
          <Texto variante="secao" nivel={3} style={estilos.dia}>{g.rotulo}</Texto>
          <View role="list" style={estilos.itens}>
            {g.itens.map((item) => <LinhaDoSino key={item.id} item={item} aoTocar={() => aoTocar(item)} agora={agora} />)}
          </View>
        </View>
      ))}
    </View>
  );
}

function LinhaDoSino({ item, aoTocar, agora }: { item: ItemDoSino; aoTocar: () => void; agora?: Date }) {
  const { cores } = useTema();
  const Icone = ICONES[iconeDoTipo(item.tipo)];
  const quando = haQuantoTempo(item.criadaEm, agora);
  const nome = [item.titulo, item.texto, quando, item.lida ? null : 'não lida'].filter(Boolean).join('. ');
  return (
    <View role="listitem">
      <Pressable accessibilityRole="button" accessibilityLabel={nome} accessibilityHint={DICA_DO_TOQUE[acaoDoToque(item)]}
        testID={`item-do-sino-${item.id}`} onPress={aoTocar}
        style={(estado) => [estilos.linha, sobre(estado) && { backgroundColor: cores.sobre }]}>
        <View aria-hidden style={[estilos.icone, { backgroundColor: cores.superficie2 }]}>
          <Icone size={18} color={cores.textoSuave} strokeWidth={2} />
        </View>
        <View style={estilos.textos}>
          <View style={estilos.topo}>
            <Texto numberOfLines={2} style={[estilos.titulo, { fontFamily: item.lida ? fontes.medio : fontes.semi }]}>{item.titulo}</Texto>
            <Texto variante="pequeno" numerico style={estilos.quando}>{quando}</Texto>
          </View>
          {item.texto ? <Texto variante="suave" numberOfLines={2}>{item.texto}</Texto> : null}
        </View>
        <View style={estilos.colunaDoPonto}>
          {item.lida ? null : <View aria-hidden testID={`nao-lida-${item.id}`} style={[estilos.ponto, { backgroundColor: cores.acao }]} />}
        </View>
      </Pressable>
    </View>
  );
}

const estilos = StyleSheet.create({
  grupos: { gap: espaco(3) },
  grupo: { gap: espaco(1) },
  dia: { paddingHorizontal: espaco(1) },
  itens: { gap: espaco(0.5) },
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5), minHeight: ALVO_TOQUE, paddingVertical: espaco(1.25), paddingHorizontal: espaco(1), borderRadius: RAIO_CONTROLE },
  icone: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.25) },
  topo: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  titulo: { flex: 1, minWidth: 0, fontSize: 15, lineHeight: 21 },
  quando: { flexShrink: 0, lineHeight: 21 },
  // O ponto fica na primeira linha do título (21 px), numa coluna fixa: lido ou não, o texto não muda de largura.
  colunaDoPonto: { width: 8, paddingTop: 7, flexShrink: 0 },
  ponto: { width: 8, height: 8, borderRadius: 4 },
});
