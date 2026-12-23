import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { focoVeioDoTeclado } from '../../ui/focoDoTeclado';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/** Fora do `StyleSheet.create`: vai no `style` do elemento e vence o anel do `global.css`, que é o da peça. */
const SEM_CONTORNO = { outlineWidth: 0 };

/**
 * O rodapé dos cartões do Início que levam à lista inteira ("Ver todas as notas (45)", "Ver agenda completa"; 23/12): a linha
 * fina com 16 px em cima e embaixo, e o texto na mesma borda esquerda do conteúdo. O pai tem vão de 8 px entre as partes (os
 * outros 8 de cima são daqui) e cresce (`flexGrow`): esticado pela linha da grade, o cartão mantém o rodapé na base. Só quem tem mais itens do que mostra o desenha. O realce do mouse e o anel de foco são o mesmo
 * desenho, 8 px para fora do texto e dentro do recuo do cartão (16 ou 20); o anel só acende pelo teclado, porque a `Folha`
 * devolve o foco por script ao fechar e o `:focus-visible` o acenderia também para quem clicou.
 */
export function RodapeVerTodos({ rotulo, complemento, aoTocar }: {
  rotulo: string;
  /** O que o leitor de tela ouve depois do rótulo, quando ele sozinho não diz do quê ("Ver todos (14): Para revisar"). */
  complemento?: string;
  aoTocar: () => void;
}) {
  const { cores } = useTema();
  const [anel, setAnel] = useState(false);
  return (
    <View style={estilos.naBase}>
      <View testID="rodape-ver-todos" style={[estilos.rodape, { borderColor: cores.divisor }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={complemento ? `${rotulo}: ${complemento}` : rotulo} onPress={aoTocar}
          onFocus={() => setAnel(focoVeioDoTeclado())} onBlur={() => setAnel(false)} style={[estilos.botao, SEM_CONTORNO]}>
          {(estado) => (
            <>
              <View testID="realce-do-ver-todos" style={[estilos.realce, { borderColor: anel ? cores.anelFoco : 'transparent', backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]} />
              <Texto numberOfLines={2} style={estilos.rotulo}>{rotulo}</Texto>
              <ChevronRight size={16} color={cores.textoSuave} aria-hidden />
            </>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  naBase: { marginTop: 'auto', paddingTop: espaco(1) },
  rodape: { borderTopWidth: 1, paddingTop: espaco(2) },
  botao: { alignSelf: 'flex-start', maxWidth: '100%', minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  realce: { position: 'absolute', top: 0, bottom: 0, left: -espaco(1), right: -espaco(1), borderWidth: 2, borderRadius: RAIO_CONTROLE, pointerEvents: 'none' },
  rotulo: { fontFamily: fontes.semi, fontSize: 15, flexShrink: 1 },
});
