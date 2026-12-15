import { Info } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../tema/tokens';
import { DicaDeTexto } from './DicaDeTexto';
import { Texto } from './Texto';

/**
 * Selo pequeno que explica a si mesmo (01/12, "parcial" do Total da opção): a pílula neutra com o texto e o ⓘ, e o balão
 * do `ui/DicaDeTexto` (15/12: a mesma peça, com este desenho de gatilho; abre com o mouse em cima, no foco do teclado e no
 * toque ou Enter/Espaço; fecham o mouse sair, o foco sair, tocar fora e o Esc, este antes da `Folha`). O nome acessível é
 * o `rotulo` e a dica é a descrição. Prefere abrir para cima (quem o usa fica no fim de uma lista); vira se não couber.
 * `semBalao`: o selo só alterna (toque, clique, Enter/Espaço) e avisa por `aoMudar`, e quem o usa mostra a `dica` em linha.
 */
export function SeloComDica({ texto, rotulo, dica, aoMudar, semBalao }: { texto: string; rotulo: string; dica: string; aoMudar?: (aberto: boolean) => void; semBalao?: boolean }) {
  const { cores } = useTema();
  return (
    <DicaDeTexto rotulo={rotulo} texto={dica} aoMudar={aoMudar} semBalao={semBalao} lado="acima" testID="balao-do-selo" estiloDoAlvo={estilos.alvo}
      desenho={({ aberto, sobre }) => (
        <View style={[estilos.pilula, { borderColor: cores.bordaCampo, backgroundColor: sobre || aberto ? cores.sobre : 'transparent' }]}>
          <Texto style={[estilos.texto, { color: cores.texto }]}>{texto}</Texto>
          <Info size={12} color={cores.textoSuave} strokeWidth={2.5} />
        </View>
      )} />
  );
}

const estilos = StyleSheet.create({
  alvo: { minHeight: ALVO_TOQUE, minWidth: ALVO_TOQUE, alignItems: 'flex-start', justifyContent: 'center' },
  pilula: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 24, borderWidth: 1, borderRadius: 999, paddingHorizontal: espaco(1) },
  texto: { fontFamily: fontes.medio, fontSize: 12, lineHeight: 16 },
});
