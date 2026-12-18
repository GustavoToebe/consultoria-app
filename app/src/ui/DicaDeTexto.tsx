import { Info } from 'lucide-react-native';
import { useEffect, useId, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { lugarDaListaDeTags, type Retangulo } from '../dominio/selosDaLinhaDeAluno';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO, RAIO_CONTROLE } from '../tema/tokens';
import { sobre } from './sobre';
import { type ItemComIcone, ListaComIcones } from './ListaComIcones';
import { Texto } from './Texto';
import { useCliqueFora } from './usoWeb';

const LARGURA_DO_BALAO = 320;
const FOLGA = 16;
/** Um ancestral que recorta mais estreito que isto não manda no balão (é invólucro do próprio ⓘ, não a caixa onde ele mora). */
const LARGURA_MINIMA_DA_CAIXA = 240;

/** Na web o `ref` de uma `View` é o elemento do DOM; aqui sem conversão às cegas. */
function elementoDaWeb(no: unknown): HTMLElement | null {
  return typeof HTMLElement !== 'undefined' && no instanceof HTMLElement ? no : null;
}

/**
 * Faixa horizontal em que o balão cabe na web: a da janela cortada por cada ancestral que recorta (`overflow` que não é
 * `visible`: a `Folha`, a prévia do aluno). O balão é absoluto dentro do ⓘ, então a borda da folha o corta antes da janela.
 */
function caixaQueRecorta(el: HTMLElement, larguraDaJanela: number) {
  let esquerda = 0;
  let direita = larguraDaJanela;
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (getComputedStyle(p).overflowX === 'visible') continue;
    const r = p.getBoundingClientRect();
    if (r.width < LARGURA_MINIMA_DA_CAIXA) continue;
    esquerda = Math.max(esquerda, r.left);
    direita = Math.min(direita, r.right);
  }
  return { esquerda, largura: direita - esquerda };
}

/**
 * Um ⓘ com balão de texto e nome acessível próprio (`rotulo`, por exemplo "Variações de Panturrilha"): a mesma peça do
 * ⓘ "Sobre esta prévia" da lista de compras (`treinador/dieta/DicaDaPrevia`, 26/11), que tem o nome fixo, no
 * comportamento do ⓘ do cabeçalho (`ui/AjudaDoCabecalho`, que tem o nome "Sobre esta tela" fixo e mora na barra da página): abre com o mouse em cima, no
 * foco do teclado (`:focus-visible`) e no toque ou Enter/Espaço (alterna); fecham o mouse sair (o que ele abriu), o foco
 * sair, tocar fora e o Esc. O Esc é tratado aqui antes da `Folha` (o `Modal` da web fecha no `keyup` do Esc): o primeiro
 * fecha só o balão, o segundo a folha. O texto é a descrição acessível do ⓘ (`aria-describedby` na web,
 * `accessibilityHint` no celular) e o balão fica fora da leitura para não ser lido duas vezes. O balão abre abaixo do ⓘ,
 * ou acima dele quando o ⓘ está na metade de baixo da janela (a barra fixa do "Próximo" não tem espaço embaixo); quem desenha a linha sobe de camada enquanto ele está aberto (`aoMudar`: as peças da `Alvenaria`
 * vêm depois no DOM e pintariam por cima). Sem animação, então o "Reduzir movimento" já vale.
 *
 * Com `itens` (duas ou mais ideias, 14/12: modal do interessado), o balão desenha a `ListaComIcones`; `texto` continua sendo
 * a descrição acessível (as frases juntas, `frases.join(' ')`).
 */
export function DicaDeTexto({ rotulo, texto, itens, aoMudar }: {
  rotulo: string;
  texto: string;
  itens?: readonly ItemComIcone[];
  aoMudar?: (aberto: boolean) => void;
}) {
  const { cores, bordas } = useTema();
  const { width, height } = useWindowDimensions();
  const web = Platform.OS === 'web';
  const id = useId();
  const envolve = useRef<View>(null);
  const botao = useRef<View>(null);
  const [ancora, setAncora] = useState<Retangulo | null>(null);
  const [caixa, setCaixa] = useState<{ esquerda: number; largura: number } | null>(null);
  const [pelo, setPelo] = useState<'mouse' | 'outro' | null>(null);
  const aberto = pelo !== null;

  const abrir = (quem: 'mouse' | 'outro') => {
    const el = elementoDaWeb(botao.current);
    if (el) {
      // Web: medida na hora (o `measureInWindow` do react-native-web responde num `setTimeout` e o balão nascia embaixo, um quadro).
      const r = el.getBoundingClientRect();
      setAncora({ x: r.left, y: r.top, w: r.width, h: r.height });
      setCaixa(caixaQueRecorta(el, width));
    } else botao.current?.measureInWindow((x, y, w, h) => setAncora({ x, y, w, h }));
    setPelo(quem);
    aoMudar?.(true);
  };
  const fechar = () => {
    setPelo(null);
    // A medida velha não vale depois de a tela rolar: a próxima abertura mede de novo.
    setAncora(null);
    setCaixa(null);
    aoMudar?.(false);
  };

  // Esc: segura o `keydown` e fecha no `keyup`, antes do ouvinte do `Modal` (bolha no `document`), que fecharia a folha.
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

  // shortcut: o lado vem da metade da janela, não da altura medida do balão; medir o balão se o texto ficar alto demais.
  const paraCima = !!ancora && ancora.y > height / 2;
  const area = caixa ?? { esquerda: 0, largura: width };
  const largura = Math.min(LARGURA_DO_BALAO, area.largura - 2 * FOLGA);
  const relativa = ancora ? { ...ancora, x: ancora.x - area.esquerda } : null;
  const esquerda = relativa ? lugarDaListaDeTags(relativa, { largura, altura: 0 }, { largura: area.largura, altura: height }, FOLGA).esquerda - relativa.x : 0;
  const doMouse = web ? {
    onPointerEnter: (e: { nativeEvent: { pointerType?: string } }) => { if (e.nativeEvent.pointerType === 'mouse' && !aberto) abrir('mouse'); },
    onPointerLeave: (e: { nativeEvent: { pointerType?: string } }) => { if (e.nativeEvent.pointerType === 'mouse' && pelo === 'mouse') fechar(); },
  } : null;

  return (
    <View ref={envolve} collapsable={false} style={[estilos.envolve, aberto && estilos.porCima]} {...doMouse}>
      <Pressable
        ref={botao}
        accessibilityRole="button"
        accessibilityLabel={rotulo}
        accessibilityHint={web ? undefined : texto}
        aria-describedby={web ? id : undefined}
        aria-expanded={aberto}
        accessibilityState={{ expanded: aberto }}
        // O clique de quem abriu pelo mouse não fecha o balão que ele está lendo: vira aberto "de verdade".
        onPress={() => (pelo === 'mouse' ? setPelo('outro') : aberto ? fechar() : abrir('outro'))}
        onFocus={() => { if (!aberto && elementoDaWeb(botao.current)?.matches(':focus-visible')) abrir('outro'); }}
        onBlur={() => { if (pelo === 'outro') fechar(); }}
        style={estilos.alvo}>
        {(estado) => (
          <View style={[estilos.desenho, { backgroundColor: sobre(estado) || aberto ? cores.sobre : 'transparent' }]}>
            <Info size={18} color={aberto ? cores.texto : cores.textoSuave} strokeWidth={2} />
          </View>
        )}
      </Pressable>
      {web ? <View id={id} style={estilos.oculto}><Texto>{texto}</Texto></View> : null}
      {aberto ? (
        <View aria-hidden={web} importantForAccessibility={web ? 'no-hide-descendants' : 'auto'}
          style={[estilos.balao, paraCima ? estilos.balaoEmCima : estilos.balaoEmbaixo, { left: esquerda, width: largura, backgroundColor: cores.superficie2, borderColor: cores.divisor, borderWidth: bordas.bloco }]}>
          {itens ? <ListaComIcones itens={itens} /> : <Texto>{texto}</Texto>}
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  envolve: { position: 'relative', flexShrink: 0 },
  porCima: { zIndex: 10 },
  // O alvo de 44 px centrado na linha do topo, sem deixá-la mais alta que o selo e o segmento.
  alvo: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  desenho: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  oculto: { display: 'none' },
  // Logo abaixo do alvo, sem vão: o mouse passa do ⓘ ao balão sem sair do envoltório (WCAG 1.4.13).
  balao: { position: 'absolute', borderRadius: RAIO, paddingHorizontal: espaco(2), paddingVertical: espaco(1.5) },
  balaoEmbaixo: { top: ALVO_TOQUE },
  balaoEmCima: { bottom: ALVO_TOQUE },
});
