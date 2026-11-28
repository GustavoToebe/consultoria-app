import { Eye, EyeOff } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

const web = Platform.OS === 'web';

/**
 * Os dois botões da prévia do aluno na série aberta (28/11): com a prévia aberta, o ícone "Minimizar prévia" (o olho
 * riscado, par do olho do "Prévia"; com a dica `title` do mouse) no cabeçalho dela; minimizada, o secundário pequeno
 * "Prévia" com o olho no canto do corpo. Os dois são um disclosure (APG): `aria-expanded` diz se a prévia está à vista e `aria-controls` aponta para ela.
 * Peça própria porque `Botao` e `IconeBotao` (de `ui/`) não repassam `aria-expanded`/`aria-controls` nem o `ref` do foco.
 * Desenho de 32 px no alvo de 44 (como o `IconeBotao compacto` e o `Botao tamanho="pequeno"`). `focar`: quem usa pede o
 * foco depois do clique no outro botão (WCAG 2.4.3: o botão clicado some); `aoFocar` avisa que já foi.
 */
export function BotaoDaPreviaDaSerie({ aberta, controla, focar, aoFocar, aoTocar }: {
  /** `true`: o "Minimizar prévia"; `false`: o "Prévia". */
  aberta: boolean;
  /** `nativeID` da caixa da prévia. */
  controla: string;
  focar: boolean;
  aoFocar: () => void;
  aoTocar: () => void;
}) {
  const { cores } = useTema();
  const no = useRef<View | null>(null);
  const rotulo = aberta ? 'Minimizar prévia' : 'Mostrar prévia para o aluno';
  useEffect(() => {
    if (!focar) return;
    if (web) no.current?.focus();
    aoFocar();
  }, [focar, aoFocar]);
  // O react-native-web não repassa `title` nem `aria-controls` pelas props tipadas: vão direto no elemento.
  const prender = (n: View | null) => {
    no.current = n;
    if (web && aberta && n && 'setAttribute' in n && typeof n.setAttribute === 'function') n.setAttribute('title', rotulo);
  };
  return (
    <Pressable ref={prender} accessibilityRole="button" accessibilityLabel={rotulo} aria-expanded={aberta} accessibilityState={{ expanded: aberta }}
      {...(web ? ({ 'aria-controls': controla } as object) : {})}
      onPress={aoTocar} testID={aberta ? 'minimizar-previa' : 'mostrar-previa'} style={estilos.alvo}>
      {(estado) => {
        const passando = sobre(estado);
        if (aberta) {
          return (
            <View style={[estilos.icone, { backgroundColor: passando ? cores.sobreNaFaixa : 'transparent' }]}>
              <EyeOff size={18} color={passando ? cores.texto : cores.textoSuave} strokeWidth={2} />
            </View>
          );
        }
        return (
          <View style={[estilos.secundario, { backgroundColor: cores.superficie2, borderColor: passando ? cores.bordaCampo : cores.borda }]}>
            <Eye size={16} color={cores.texto} strokeWidth={2} />
            <Texto style={[estilos.rotulo, { color: cores.texto }]}>Prévia</Texto>
          </View>
        );
      }}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  alvo: { minWidth: ALVO_TOQUE, minHeight: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  icone: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  secundario: {
    minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), paddingHorizontal: espaco(1.25),
    borderRadius: RAIO_CONTROLE, borderWidth: 1,
  },
  rotulo: { fontFamily: fontes.semi, fontSize: 13, lineHeight: 18 },
});
