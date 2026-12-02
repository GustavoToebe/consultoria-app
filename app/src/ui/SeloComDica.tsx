import { Info } from 'lucide-react-native';
import { useEffect, useId, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { lugarDaListaDeTags, type Retangulo } from '../dominio/selosDaLinhaDeAluno';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../tema/tokens';
import { sobre } from './sobre';
import { Texto } from './Texto';
import { useCliqueFora } from './usoWeb';

const LARGURA_DO_BALAO = 320;
const FOLGA = 16;

function elementoDaWeb(no: unknown): HTMLElement | null {
  return typeof HTMLElement !== 'undefined' && no instanceof HTMLElement ? no : null;
}

/**
 * Selo pequeno que explica a si mesmo (01/12, "parcial" do Total da opção): a pílula neutra com o texto e o ⓘ, e um balão
 * com a `dica` no comportamento do `ui/DicaDeTexto` (abre com o mouse em cima, no foco do teclado e no toque ou
 * Enter/Espaço; fecham o mouse sair, o foco sair, tocar fora e o Esc, este antes da `Folha`). O nome acessível é o `rotulo`
 * e a dica é a descrição (`aria-describedby` na web, `accessibilityHint` no celular); o balão fica fora da leitura. Abre
 * para cima do selo (quem o usa fica no fim de uma lista: para baixo, o que vem depois na página pintaria por cima);
 * `aoMudar` deixa quem desenha a linha subir de camada enquanto ele está aberto. Alvo de 44 px, sem animação.
 * `semBalao`: dentro de uma lista com rolagem o balão seria cortado pela borda dela; o selo só alterna (toque, clique, Enter/Espaço)
 * e avisa por `aoMudar`, e quem o usa mostra a `dica` em linha, sem abrir com o mouse em cima nem com o foco.
 * shortcut: copia o comportamento do `DicaDeTexto` (que só desenha o ⓘ); juntar os dois quando o `DicaDeTexto` aceitar outro gatilho.
 */
export function SeloComDica({ texto, rotulo, dica, aoMudar, semBalao }: { texto: string; rotulo: string; dica: string; aoMudar?: (aberto: boolean) => void; semBalao?: boolean }) {
  const { cores, bordas } = useTema();
  const { width, height } = useWindowDimensions();
  const web = Platform.OS === 'web';
  const id = useId();
  const envolve = useRef<View>(null);
  const botao = useRef<View>(null);
  const [ancora, setAncora] = useState<Retangulo | null>(null);
  const [pelo, setPelo] = useState<'mouse' | 'outro' | null>(null);
  const aberto = pelo !== null;

  const abrir = (quem: 'mouse' | 'outro') => {
    botao.current?.measureInWindow?.((x, y, w, h) => setAncora({ x, y, w, h }));
    setPelo(quem);
    aoMudar?.(true);
  };
  const fechar = () => {
    setPelo(null);
    aoMudar?.(false);
  };

  useEffect(() => {
    if (!web || !aberto) return undefined;
    const segurar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === 'keyup') fechar();
    };
    document.addEventListener('keydown', segurar, true);
    document.addEventListener('keyup', segurar, true);
    return () => {
      document.removeEventListener('keydown', segurar, true);
      document.removeEventListener('keyup', segurar, true);
    };
  });
  useCliqueFora(envolve, web && aberto, fechar);

  const largura = Math.min(LARGURA_DO_BALAO, width - 2 * FOLGA);
  const esquerda = ancora ? lugarDaListaDeTags(ancora, { largura, altura: 0 }, { largura: width, altura: height }, FOLGA).esquerda - ancora.x : 0;
  const doMouse = web && !semBalao ? {
    onPointerEnter: (e: { nativeEvent: { pointerType?: string } }) => { if (e.nativeEvent.pointerType === 'mouse' && !aberto) abrir('mouse'); },
    onPointerLeave: (e: { nativeEvent: { pointerType?: string } }) => { if (e.nativeEvent.pointerType === 'mouse' && pelo === 'mouse') fechar(); },
  } : null;

  return (
    <View ref={envolve} collapsable={false} style={[estilos.envolve, aberto && estilos.porCima]} {...doMouse}>
      <Pressable
        ref={botao}
        accessibilityRole="button"
        accessibilityLabel={rotulo}
        accessibilityHint={web ? undefined : dica}
        aria-describedby={web ? id : undefined}
        aria-expanded={aberto}
        accessibilityState={{ expanded: aberto }}
        onPress={() => (pelo === 'mouse' ? setPelo('outro') : aberto ? fechar() : abrir('outro'))}
        onFocus={() => { if (!semBalao && !aberto && elementoDaWeb(botao.current)?.matches(':focus-visible')) abrir('outro'); }}
        onBlur={() => { if (pelo === 'outro') fechar(); }}
        style={estilos.alvo}>
        {(estado) => (
          <View style={[estilos.pilula, { borderColor: cores.bordaCampo, backgroundColor: sobre(estado) || aberto ? cores.sobre : 'transparent' }]}>
            <Texto style={[estilos.texto, { color: cores.texto }]}>{texto}</Texto>
            <Info size={12} color={cores.textoSuave} strokeWidth={2.5} />
          </View>
        )}
      </Pressable>
      {web ? <View id={id} style={estilos.oculto}><Texto>{dica}</Texto></View> : null}
      {aberto && !semBalao ? (
        <View testID="balao-do-selo" aria-hidden={web} importantForAccessibility={web ? 'no-hide-descendants' : 'auto'}
          style={[estilos.balao, { left: esquerda, width: largura, backgroundColor: cores.superficie, borderColor: cores.borda, borderWidth: bordas.bloco }]}>
          <Texto>{dica}</Texto>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  envolve: { position: 'relative', flexShrink: 0 },
  porCima: { zIndex: 10 },
  alvo: { minHeight: ALVO_TOQUE, minWidth: ALVO_TOQUE, alignItems: 'flex-start', justifyContent: 'center' },
  pilula: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 24, borderWidth: 1, borderRadius: 999, paddingHorizontal: espaco(1) },
  texto: { fontFamily: fontes.medio, fontSize: 12, lineHeight: 16 },
  oculto: { display: 'none' },
  // Logo acima do alvo, sem vão: o mouse passa do selo ao balão sem sair do envoltório (WCAG 1.4.13).
  balao: { position: 'absolute', bottom: ALVO_TOQUE, borderRadius: RAIO, paddingHorizontal: espaco(2), paddingVertical: espaco(1.5) },
});
