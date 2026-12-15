import { Check } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { EtapaAberta } from '../../api/inscricoesTipos';
import { ETAPAS_ABERTAS, seloDaSituacao } from '../../dominio/inscricoes';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

const BOLA = 24;

/**
 * Nova → Em contato → Em negociação, deitada: a etapa marcada no Andamento fica cheia (seleção invertida), as anteriores
 * com ✓ e as seguintes vazias. Tocar numa etapa a escolhe no Andamento; nada é gravado antes do "Salvar andamento". Sem
 * `aoEscolher` (quem não altera), só mostra. A marca nunca entra: etapa não é ação nem situação.
 */
export function BarraDeEtapas({ etapa, aoEscolher }: { etapa: EtapaAberta; aoEscolher?: (e: EtapaAberta) => void }) {
  const { cores } = useTema();
  const atual = ETAPAS_ABERTAS.indexOf(etapa);
  return (
    <View role="list" accessibilityLabel="Etapa do atendimento" style={estilos.barra}>
      {ETAPAS_ABERTAS.map((e, i) => {
        const feita = i < atual;
        const aqui = i === atual;
        const rotulo = seloDaSituacao(e).texto;
        const bola = (
          <View style={[estilos.bola, aqui ? { backgroundColor: cores.texto, borderColor: cores.texto } : { borderColor: feita ? cores.texto : cores.bordaCampo }]}>
            {feita ? <Check size={14} color={cores.texto} strokeWidth={2.5} aria-hidden />
              : <Texto variante="pequeno" numerico cor={aqui ? cores.fundo : cores.textoSuave}>{i + 1}</Texto>}
          </View>
        );
        const corpo = (
          <View style={estilos.etapa}>
            {bola}
            <Texto variante={aqui ? 'subtitulo' : 'suave'} numberOfLines={1} style={estilos.rotulo}>{rotulo}</Texto>
          </View>
        );
        return (
          <View key={e} role="listitem" style={estilos.item}>
            {i > 0 ? <View style={[estilos.fio, { backgroundColor: feita || aqui ? cores.texto : cores.bordaCampo }]} /> : null}
            {aoEscolher ? (
              <Pressable onPress={() => aoEscolher(e)} accessibilityRole="button" aria-current={aqui ? 'step' : undefined}
                accessibilityLabel={`Etapa ${rotulo}${aqui ? ', atual' : feita ? ', concluída' : ''}`}
                style={(estado) => [estilos.alvo, sobre(estado) && { backgroundColor: cores.superficie3 }]}>
                {corpo}
              </Pressable>
            ) : (
              <View accessibilityLabel={`Etapa ${rotulo}${aqui ? ', atual' : feita ? ', concluída' : ''}`} style={estilos.alvo}>{corpo}</View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: { flexDirection: 'row', alignItems: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', flexGrow: 1, flexShrink: 1, minWidth: 0 },
  fio: { height: 2, flexGrow: 1, minWidth: espaco(1), marginHorizontal: espaco(0.5) },
  alvo: { minHeight: ALVO_TOQUE, justifyContent: 'center', paddingHorizontal: espaco(1), borderRadius: 999, flexShrink: 1, minWidth: 0 },
  etapa: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  bola: { width: BOLA, height: BOLA, borderRadius: BOLA / 2, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  rotulo: { flexShrink: 1 },
});
