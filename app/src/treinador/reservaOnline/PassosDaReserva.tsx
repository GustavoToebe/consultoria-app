import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';

const PASSOS = [
  { titulo: 'Horários', texto: 'Ligue os dias em que atende' },
  { titulo: 'Link', texto: 'Um para cada atendimento' },
  { titulo: 'Enviar', texto: 'Copie e mande para a pessoa' },
] as const;

/** Primeira vez: o caminho até o link funcionar. Some quando há horário salvo e um link ativo. */
export function PassosDaReserva({ temHorarios, temLink, compacto }: { temHorarios: boolean; temLink: boolean; compacto: boolean }) {
  const { cores } = useTema();
  const feitos = [temHorarios, temLink, false];
  const atual = feitos.indexOf(false);
  return (
    <View role="list" aria-label="Primeiros passos da reserva online" style={estilos.faixa}>
      {PASSOS.map(({ titulo, texto }, i) => (
        <View key={titulo} role="listitem" accessible accessibilityLabel={`Passo ${i + 1}, ${titulo}: ${feitos[i] ? 'feito' : i === atual ? `agora. ${texto}` : texto}`}
          style={[estilos.passo, { backgroundColor: i === atual ? cores.superficie : cores.superficie2, borderColor: i === atual ? cores.bordaCampo : cores.divisor }]}>
          <View style={estilos.titulo}>
            {feitos[i] ? <Check size={16} color={cores.textoSuave} strokeWidth={2.5} aria-hidden /> : null}
            <Texto variante="rotulo" cor={i === atual ? cores.texto : cores.textoSuave}>{feitos[i] ? titulo : `${i + 1}. ${titulo}`}</Texto>
          </View>
          {compacto ? null : <Texto variante="suave">{texto}</Texto>}
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  faixa: { flexDirection: 'row', gap: espaco(1) },
  passo: { flex: 1, minWidth: 0, gap: 2, borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingVertical: espaco(1.5), paddingHorizontal: espaco(1.5) },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
});
