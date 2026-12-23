import { Info } from 'lucide-react-native';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { textoPedePopover, type LadoDoBalao } from '../dominio/lugarDoBalao';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO, RAIO_CONTROLE } from '../tema/tokens';
import { BalaoAncorado, elementoDaWeb, FECHAR_APOS, foraDe } from './Balao';
import { type ItemComIcone, ListaComIcones } from './ListaComIcones';
import { sobre } from './sobre';
import { Texto } from './Texto';
import { useTabEntreGatilhoEBalao } from './tabDoBalao';

const LARGURA_DA_DICA = 320;
const LARGURA_DO_POPOVER = 360;

interface Props {
  /** Nome do gatilho; também o título do popover quando não há `titulo`. */
  rotulo: string;
  /** A descrição (dica) ou o conteúdo (popover); com `itens`, as frases juntas. */
  texto: string;
  /** Título do popover. */
  titulo?: string;
  /** Popover: um desenho entre o título e o texto (a barra dos créditos). O texto diz a mesma coisa em palavras. */
  desenhoDoMeio?: ReactNode;
  /** Duas ou mais ideias: a `ListaComIcones` no popover. */
  itens?: readonly ItemComIcone[];
  /** Rótulo curto acima da lista. */
  rotuloDosItens?: string;
  aoMudar?: (aberto: boolean) => void;
  /** Lado de preferência do balão (vira se não couber). */
  lado?: LadoDoBalao;
  /** Outro desenho do gatilho (o selo "parcial" do `SeloComDica`); sem ele, o ⓘ. */
  desenho?: (estado: { aberto: boolean; sobre: boolean }) => ReactNode;
  estiloDoAlvo?: StyleProp<ViewStyle>;
  /** Não desenha o balão: o gatilho só alterna e avisa (`aoMudar`); quem usa mostra o texto em linha. */
  semBalao?: boolean;
  testID?: string;
}

/**
 * Um ⓘ com nome acessível próprio (`rotulo`) e um balão, em dois jeitos (15/12, "dicas saindo da tela"):
 * - **Dica** (sem `titulo`, texto de até ~2 linhas): abre com o mouse em cima, no foco do teclado (`:focus-visible`) e no
 *   toque ou Enter/Espaço (alterna); fecham o mouse sair (com um instante para chegar ao balão, WCAG 1.4.13), o foco sair,
 *   tocar fora e o Esc. O texto é a descrição acessível do ⓘ (`aria-describedby` na web, `accessibilityHint` no celular);
 *   o balão fica fora da leitura para não ser lido duas vezes.
 * - **Popover** (`titulo`, `itens` ou texto longo, `dominio/lugarDoBalao.textoPedePopover`; o título é o `titulo` ou o
 *   `rotulo`): texto longo ou lista. Abre só no clique, toque ou Enter/Espaço, com o
 *   título; é um `dialog` e o foco entra nele (o texto continua como descrição do ⓘ, para quem só passa pelo foco); Esc fecha e devolve o foco ao ⓘ; clicar ou tocar fora fecha; o Tab sai dele
 *   para o que vem depois do ⓘ.
 * O balão mora num portal fora do modal e do cartão (`ui/Balao`) e fica inteiro na janela (`dominio/lugarDoBalao`). O Esc
 * é tratado antes da `Folha` (o `Modal` da web fecha no `keyup`): o primeiro fecha só o balão, o segundo a folha.
 * `aoMudar` continua avisando quem desenha a linha. Sem animação, então o "Reduzir movimento" já vale.
 */
export function DicaDeTexto(props: Props) {
  const { rotulo, texto, titulo, desenhoDoMeio, itens, rotuloDosItens, aoMudar, lado, desenho, estiloDoAlvo, semBalao, testID } = props;
  const { cores, bordas } = useTema();
  const web = Platform.OS === 'web';
  const popover = titulo !== undefined || !!itens || textoPedePopover(texto);
  const id = useId();
  const botao = useRef<View>(null);
  const balao = useRef<View>(null);
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pelo, setPelo] = useState<'mouse' | 'outro' | null>(null);
  const aberto = pelo !== null;

  const parar = () => {
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = null;
  };
  useEffect(() => parar, []);
  const abrir = (quem: 'mouse' | 'outro') => {
    parar();
    setPelo(quem);
    aoMudar?.(true);
  };
  const fechar = (devolverFoco = false) => {
    parar();
    setPelo(null);
    aoMudar?.(false);
    if (devolverFoco) botao.current?.focus();
  };
  const fecharDepois = () => {
    parar();
    relogio.current = setTimeout(() => fechar(), FECHAR_APOS);
  };

  // Esc: segura o `keydown` e fecha no `keyup`, antes do ouvinte do `Modal` (bolha no `document`), que fecharia a folha.
  // Clique fora (do ⓘ e do balão, que moram em lugares diferentes do DOM) fecha.
  useEffect(() => {
    if (!web || !aberto) return undefined;
    const segurar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === 'keyup') fechar(pelo !== 'mouse');
    };
    const fora = (e: MouseEvent) => { if (foraDe(e.target, botao.current, balao.current)) fechar(); };
    document.addEventListener('keydown', segurar, true);
    document.addEventListener('keyup', segurar, true);
    document.addEventListener('mousedown', fora);
    return () => {
      document.removeEventListener('keydown', segurar, true);
      document.removeEventListener('keyup', segurar, true);
      document.removeEventListener('mousedown', fora);
    };
  });
  useTabEntreGatilhoEBalao(web && aberto && popover, botao, balao, () => fechar());
  // O popover leva o foco para dentro de si ao abrir (o leitor de tela lê o título e o conteúdo).
  useEffect(() => {
    if (!web || !aberto || !popover) return undefined;
    const t = setTimeout(() => elementoDaWeb(balao.current)?.focus({ preventScroll: true }), 0);
    return () => clearTimeout(t);
  }, [web, aberto, popover]);

  // O foco que sai do ⓘ (ou do popover) para fora dos dois fecha; o que vai do ⓘ ao popover fica aberto.
  const aoSairDoFoco = () => setTimeout(() => {
    if (pelo === 'outro' && foraDe(document.activeElement, botao.current, balao.current)) fechar();
  }, 0);

  const doMouse = web && !popover && !semBalao ? {
    onPointerEnter: (e: { nativeEvent: { pointerType?: string } }) => {
      if (e.nativeEvent.pointerType !== 'mouse') return;
      if (aberto) parar();
      else abrir('mouse');
    },
    onPointerLeave: (e: { nativeEvent: { pointerType?: string } }) => { if (e.nativeEvent.pointerType === 'mouse' && pelo === 'mouse') fecharDepois(); },
  } : null;
  const noBalao = web && !popover ? { onPointerEnter: parar, onPointerLeave: () => { if (pelo === 'mouse') fecharDepois(); } } : {};

  return (
    <View collapsable={false} style={estilos.envolve} {...doMouse}>
      <Pressable
        ref={botao}
        accessibilityRole="button"
        accessibilityLabel={rotulo}
        accessibilityHint={web ? undefined : texto}
        aria-describedby={web ? id : undefined}
        aria-haspopup={popover ? 'dialog' : undefined}
        aria-expanded={aberto}
        accessibilityState={{ expanded: aberto }}
        {...({ dataSet: { dica: popover ? 'clicar' : 'passar' } } as object)}
        // O clique de quem abriu pelo mouse não fecha o balão que ele está lendo: vira aberto "de verdade".
        onPress={() => (pelo === 'mouse' ? setPelo('outro') : aberto ? fechar() : abrir('outro'))}
        onFocus={() => { if (!popover && !semBalao && !aberto && elementoDaWeb(botao.current)?.matches(':focus-visible')) abrir('outro'); }}
        onBlur={web ? aoSairDoFoco : () => { if (pelo === 'outro') fechar(); }}
        style={estiloDoAlvo ?? estilos.alvo}>
        {(estado) => desenho ? desenho({ aberto, sobre: sobre(estado) }) : (
          <View style={[estilos.desenho, { backgroundColor: sobre(estado) || aberto ? cores.sobre : 'transparent' }]}>
            <Info size={18} color={aberto ? cores.texto : cores.textoSuave} strokeWidth={2} />
          </View>
        )}
      </Pressable>
      {web ? <View id={id} style={estilos.oculto}><Texto>{texto}</Texto></View> : null}
      {aberto && !semBalao ? (
        <BalaoAncorado ancora={botao} balaoRef={balao} aoFechar={() => fechar()} lado={lado} testID={testID}
          largura={popover ? LARGURA_DO_POPOVER : LARGURA_DA_DICA}
          propsDoBalao={popover
            ? { role: 'dialog', 'aria-label': titulo ?? rotulo, tabIndex: -1, accessibilityViewIsModal: true, onBlur: web ? aoSairDoFoco : undefined }
            : { 'aria-hidden': web, importantForAccessibility: web ? 'no-hide-descendants' : 'auto', ...noBalao }}
          estilo={[estilos.balao, { backgroundColor: cores.superficie2, borderColor: cores.divisor, borderWidth: bordas.bloco }]}>
          {popover ? <Texto variante="bloco" nivel={3}>{titulo ?? rotulo}</Texto> : null}
          {popover ? desenhoDoMeio : null}
          {itens ? <ListaComIcones titulo={rotuloDosItens} itens={itens} /> : <Texto>{texto}</Texto>}
        </BalaoAncorado>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  envolve: { position: 'relative', flexShrink: 0 },
  // O alvo de 44 px centrado na linha do topo, sem deixá-la mais alta que o selo e o segmento.
  alvo: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  desenho: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  oculto: { display: 'none' },
  balao: { borderRadius: RAIO, paddingHorizontal: espaco(2), paddingVertical: espaco(1.5), gap: espaco(1.5) },
});
