import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Serie } from '../api/tipos';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../tema/tokens';
import { StepperDeCarga } from '../ui/AjusteDeCarga';
import { tipografiaDaCarga } from '../ui/tipografia';
import { Texto } from '../ui/Texto';
import { CartaoDaSerie } from './CartaoDaSerie';
import { SeloDoTipo } from './PartesDaSerie';
import { RecadoDoTreinador } from './RecadoDoTreinador';
import { SeloComExplicacao } from './SeloComExplicacao';
import type { SeloDaSerie } from './serieDoAluno';

/**
 * Serie so guia (feeder/aquecimento com "Anotar aquecimento e feeder" desligado): linha compacta, sem check e sem chevron. A esquerda "Serie N · [tipo]", a
 * direita o peso calculado e as repeticoes ("~42 kg × 3 reps"), recalculado ao vivo com a carga do dia; sem peso para sugerir,
 * so as repeticoes. Em placas (hotfix de
 * 17/12) o número é tocável e abre o `[−] N placas [+]`; o valor ajustado fica no rascunho da série, mostra "Ajustado" no lugar
 * de "Sugerido" e a carga de trabalho nunca o sobrescreve.
 */
export type AjusteDoGuia = { valorKg: number | null; sugestaoKg: number | null; pesoKg: number; passo: number; aoMudarKg: (kg: number | null) => void };

export function LinhaSomenteGuia({ serie, numero, tipo, peso, reps, origem, pedido, ajustado = false, ajuste }: { serie: Pick<Serie, 'uid' | 'alvoExtra'>; numero: number; tipo: SeloDaSerie | null; peso: string | null; reps: string; origem: string | null; pedido: readonly string[]; ajustado?: boolean; ajuste?: AjusteDoGuia }) {
  const { cores } = useTema();
  const [aberto, setAberto] = useState(false);
  const valor = peso ? <Texto cor={cores.texto} style={estilos.previa}>{peso}</Texto> : null;
  return (
    <CartaoDaSerie testID={`serie-${serie.uid}`} corDoTipo={tipo?.cor ?? null} feita={false} ativa={false} compacto>
      <View style={estilos.linha}>
        <View style={estilos.titulo}>
          <Texto variante="bloco" nivel={3}>{`Série ${numero}`}</Texto>
          {tipo ? <SeloDoTipo tipo={tipo} /> : null}
        </View>
        <View style={estilos.valores}>
          {valor && ajuste ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Ajustar as placas da série ${numero}`} aria-expanded={aberto} accessibilityState={{ expanded: aberto }}
              onPress={() => setAberto((a) => !a)} style={estilos.alvo}>{valor}</Pressable>
          ) : valor}
          {peso ? <SeloComExplicacao nome={ajustado ? 'Ajustado' : 'Sugerido'} explicacao={ajustado ? 'Você ajustou esta série; a carga de trabalho não a muda.' : origem} rotuloAcessivel={`Origem da carga ${ajustado ? 'ajustada' : 'sugerida'} da série ${numero}`} /> : null}
          <Texto numerico>{reps}</Texto>
        </View>
      </View>
      {pedido.map((t) => <Texto key={t} numerico>{t}</Texto>)}
      {/* Esta linha não abre: o recado sai inteiro. */}
      <RecadoDoTreinador texto={serie.alvoExtra} />
      {aberto && ajuste ? (
        <View style={estilos.stepper}>
          <StepperDeCarga valorKg={ajuste.valorKg} sugestaoKg={ajuste.sugestaoKg} passo={ajuste.passo} rotulo={`placas da série ${numero}`}
            rotuloDoCampo={`Placas ajustadas da série ${numero}`} aoMudarKg={ajuste.aoMudarKg} placas={{ pesoKg: ajuste.pesoKg }} />
        </View>
      ) : null}
    </CartaoDaSerie>
  );
}

const estilos = StyleSheet.create({
  linha: { minHeight: 44, flexDirection: 'row', alignItems: 'center', alignContent: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: espaco(1), rowGap: espaco(0.25), borderRadius: RAIO_CONTROLE },
  titulo: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  valores: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1) },
  previa: { ...tipografiaDaCarga, textAlign: 'right' },
  alvo: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  stepper: { maxWidth: 360, paddingTop: espaco(1) },
});
