import { router } from 'expo-router';
import { CalendarClock, ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { propsDeLink } from '../../ui/propsDeLink';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/** Na lateral da Agenda e na folha "Agendas" do celular: leva à Reserva online. `aoAbrir` recebe a navegação (a folha fecha antes). */
export function AtalhoDaReserva({ aoAbrir = (navegar) => navegar() }: { aoAbrir?: (navegar: () => void) => void }) {
  const { cores } = useTema();
  const href = '/treinador/reserva-online';
  return (
    <Pressable accessibilityRole="link" accessibilityLabel="Reserva online" {...propsDeLink(href, () => aoAbrir(() => router.push(href)))}
      style={(e) => [estilos.linha, { borderColor: sobre(e) ? cores.bordaCampo : cores.borda, backgroundColor: cores.superficie2 }]}>
      <CalendarClock size={18} color={cores.textoSuave} aria-hidden />
      <Texto style={estilos.nome}>Reserva online</Texto>
      <ChevronRight size={18} color={cores.textoSuave} aria-hidden />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1.5), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  nome: { flex: 1, fontFamily: fontes.semi },
});
