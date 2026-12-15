import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Lock } from 'lucide-react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { DicaDeTexto } from './DicaDeTexto';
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
 * (o mesmo `Selo` da folha de lesão), para não se confundir com situação.
 */
export function SeloDePrivacidade({ texto, dica }: { texto: string; dica: string }) {
  return (
    <View style={estilos.selo}>
      <Selo texto={texto} Icone={Lock} pilula />
      <DicaDeTexto rotulo={texto} texto={dica} />
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(0.75), rowGap: espaco(0.5) },
  selo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.25) },
});
