import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, RAIO_CONTROLE } from '../tema/tokens';
import { sobre } from './sobre';

interface Props {
  Icone: LucideIcon;
  /** Obrigatório: o leitor de tela lê este texto. */
  rotulo: string;
  aoTocar: () => void;
  cor?: string;
  desabilitado?: boolean;
  /** Por que está desabilitado: vai no `accessibilityHint` (o texto visível fica com quem usa, perto do botão). Só com `desabilitado`. */
  motivo?: string;
  dica?: string;
  /** Ícone menor (16 px, desenho de 32 px, também com `moldura`) em linhas apertadas; o alvo continua com 44 px. */
  compacto?: boolean;
  /**
   * Com moldura (borda fina e fundo da superfície), como os botões da faixa do exercício e da série no editor de
   * treino (protótipo de 30/10): mostra que é botão mesmo sobre a faixa cinza. Desenho de 40 px dentro do alvo de 44.
   */
  moldura?: boolean;
}

/**
 * Ícone linear (lucide, 20 px) com alvo de toque de 44 px. O alvo é a caixa de fora, sempre 44×44 (C2 da auditoria de
 * 03/11: o `hitSlop` não vale no react-native-web); o desenho (moldura de 40 ou compacto de 32) fica centrado dentro dela.
 */
export function IconeBotao({ Icone, rotulo, aoTocar, cor, desabilitado, motivo, dica, compacto, moldura }: Props) {
  const { cores } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityHint={desabilitado ? motivo : dica}
      {...(dica ? { title: dica } : null)}
      accessibilityState={{ disabled: !!desabilitado }}
      disabled={desabilitado}
      onPress={aoTocar}
      style={estilos.alvo}>
      {(estado) => (
        <View
          /* `compacto` por último: com `moldura` (linha da `ListaDeDados`) o desenho fica com 32, não 40. */
          style={[estilos.desenho, moldura && [estilos.moldura, { borderColor: cores.bordaCampo }], compacto && estilos.compacto,
            { backgroundColor: sobre(estado) && !desabilitado ? cores.sobreNaFaixa : moldura ? cores.superficie : 'transparent' }]}>
          <Icone size={compacto ? 16 : 20} color={desabilitado ? cores.textoSuave : cor ?? cores.texto} strokeWidth={2} />
        </View>
      )}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  alvo: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  desenho: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  compacto: { width: 32, height: 32 },
  moldura: { width: 40, height: 40, borderWidth: 1 },
});
