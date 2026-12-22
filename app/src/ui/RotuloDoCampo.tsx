import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Check, Lock } from 'lucide-react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { DicaDeTexto } from './DicaDeTexto';
import type { ItemComIcone } from './ListaComIcones';
import { Selo } from './Selo';
import { Texto } from './Texto';
import { ESTILOS_TEXTO } from './tipografia';

/**
 * Rótulo de campo com o que vem ao lado dele (lotes E e F da ficha, 15/12): o ⓘ com a explicação inteira (`dica`) e selos
 * (`extras`, como o de privacidade ou o "Salva na hora"). O campo vai com `rotuloOculto`, e o leitor de tela continua lendo
 * o rótulo dele; este é só o desenho. Quebra linha no estreito.
 */
export function RotuloDoCampo({ rotulo, dica, extras }: { rotulo: string; dica?: string; extras?: ReactNode }) {
  const { cores } = useTema();
  return (
    <View style={estilos.linha}>
      <Texto aria-hidden style={[ESTILOS_TEXTO.rotulo, { color: cores.texto }]}>{rotulo}</Texto>
      {dica ? <DicaDeTexto rotulo={`Sobre ${rotulo.replace(/ \(opcional\)$/, '')}`} texto={dica} /> : null}
      {extras}
    </View>
  );
}

/**
 * Selo de privacidade no rótulo (o cadeado e o texto curto, com a explicação no ⓘ): CPF, tags, lesão. Neutro, em pílula
 * (o mesmo `Selo` da folha de lesão), para não se confundir com situação. Com `itens` (22/12), o ⓘ abre a lista com ícones.
 */
export function SeloDePrivacidade({ texto, dica, itens }: { texto: string; dica: string; itens?: readonly ItemComIcone[] }) {
  return (
    <View style={estilos.selo}>
      {/* O `Selo` se prende ao topo (`alignSelf`): a caixa dele é que centraliza com o ⓘ. */}
      <View><Selo texto={texto} Icone={Lock} pilula /></View>
      <DicaDeTexto rotulo={texto} texto={dica} itens={itens} />
    </View>
  );
}

/**
 * "Salva na hora" ao lado do rótulo do campo que grava sem esperar o Salvar (o mesmo selo da troca livre na metodologia); logo
 * depois de gravar, "Salvo" com o ✓ em verde por um instante (`salvo`). O anúncio vai ao leitor de tela.
 */
export function SeloDaHora({ salvo }: { salvo: boolean }) {
  return (
    <View accessibilityLiveRegion="polite" testID={salvo ? 'salvo-agora' : 'salva-na-hora'}>
      {salvo ? <Selo texto="Salvo" tipo="sucesso" Icone={Check} pilula /> : <Selo texto="Salva na hora" pilula />}
    </View>
  );
}

/** A altura de uma linha de rótulo com selo (o `Selo` em pílula e o ⓘ). */
const ALTURA_DO_ROTULO = 24;

const estilos = StyleSheet.create({
  // Altura mínima de um selo: rótulos com e sem selo ficam na mesma altura, e os campos lado a lado começam juntos.
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(0.75), rowGap: espaco(0.5), minHeight: ALTURA_DO_ROTULO },
  selo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.25) },
});
