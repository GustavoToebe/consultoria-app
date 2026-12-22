import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Dimensions, Platform, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

import {
  larguraDoBalao, lugarDoBalao, type AlinhamentoDoBalao, type LadoDoBalao, type Retangulo, type Tamanho,
} from '../dominio/lugarDoBalao';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { CamadaDoBalao } from './camadaDoBalao';
import { Texto } from './Texto';
import { useTeclado } from './usoWeb';

/** Na web o `ref` de uma `View` é o elemento do DOM; aqui sem conversão às cegas. */
export function elementoDaWeb(no: unknown): HTMLElement | null {
  return typeof HTMLElement !== 'undefined' && no instanceof HTMLElement ? no : null;
}

/** Fora de todos os nós (o gatilho e o balão, que moram em lugares diferentes do DOM desde o portal). */
export function foraDe(alvo: EventTarget | null, ...nos: unknown[]): boolean {
  if (!(typeof Node !== 'undefined' && alvo instanceof Node)) return false;
  return nos.every((no) => !elementoDaWeb(no)?.contains(alvo));
}

export function medirNaJanela(no: View | null, pronto: (r: Retangulo) => void) {
  const el = elementoDaWeb(no);
  if (el) {
    const r = el.getBoundingClientRect();
    pronto({ x: r.left, y: r.top, w: r.width, h: r.height });
    return;
  }
  no?.measureInWindow?.((x, y, w, h) => pronto({ x, y, w, h }));
}

/** A janela útil: na web sem a barra de rolagem (`clientWidth`), no celular a do sistema. */
function janelaAgora(): Tamanho {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    return { largura: document.documentElement.clientWidth, altura: document.documentElement.clientHeight };
  }
  const d = Dimensions.get('window');
  return { largura: d.width, altura: d.height };
}

interface Medida { ancora: Retangulo; tamanho: Tamanho; janela: Tamanho; base: { x: number; y: number } }
const mesma = (a: Medida | null, b: Medida) => !!a && JSON.stringify(a) === JSON.stringify(b);

interface Props {
  /** O gatilho: o balão abre colado a ele. */
  ancora: RefObject<View | null>;
  /** No celular, tocar fora fecha (o `Modal` transparente cobre a tela). */
  aoFechar?: () => void;
  lado?: LadoDoBalao;
  alinhar?: AlinhamentoDoBalao;
  /** Largura fixa (texto e listas); sem ela, `larguraMaxima` e o balão encolhe ao conteúdo. Nunca mais que a janela. */
  largura?: number;
  larguraMaxima?: number;
  /** Fundo, borda e respiro: no miolo, que é medido inteiro. */
  estilo?: StyleProp<ViewStyle>;
  /** Papel, nome, eventos do mouse e afins do nó do balão. */
  propsDoBalao?: Omit<ViewProps, 'style' | 'children' | 'onLayout'>;
  balaoRef?: RefObject<View | null>;
  testID?: string;
  children: ReactNode;
}

/**
 * O balão de uma dica ou popover (15/12): num portal fora do modal e do cartão (`ui/camadaDoBalao`), posto pela regra
 * única `dominio/lugarDoBalao` (vira de lado e desliza para ficar inteiro na janela). Abre invisível, mede o miolo, se
 * põe no lugar e só então aparece; com a página ou a folha rolando (ou a janela mudando), mede de novo. Largura máxima e
 * quebra de linha: nenhuma linha estoura. Marca `data-balao` para o teste-guarda achar. Sem animação.
 */
export function BalaoAncorado({ ancora, aoFechar, lado, alinhar, largura, larguraMaxima = 320, estilo, propsDoBalao, balaoRef, testID, children }: Props) {
  const caixa = useRef<View | null>(null);
  const tamanho = useRef<Tamanho | null>(null);
  const [medida, setMedida] = useState<Medida | null>(null);

  const medir = useCallback(() => {
    const t = tamanho.current;
    if (!t) return;
    medirNaJanela(ancora.current, (r) => {
      const pai = elementoDaWeb(caixa.current)?.offsetParent?.getBoundingClientRect();
      const nova: Medida = { ancora: r, tamanho: t, janela: janelaAgora(), base: { x: pai?.left ?? 0, y: pai?.top ?? 0 } };
      setMedida((antes) => (mesma(antes, nova) ? antes : nova));
    });
  }, [ancora]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined;
    let quadro = 0;
    const depois = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(medir);
    };
    window.addEventListener('scroll', depois, true);
    window.addEventListener('resize', depois);
    return () => {
      cancelAnimationFrame(quadro);
      window.removeEventListener('scroll', depois, true);
      window.removeEventListener('resize', depois);
    };
  }, [medir]);

  const janela = medida?.janela ?? janelaAgora();
  const teto = larguraDoBalao(largura ?? larguraMaxima, janela.largura);
  const lugar = medida ? lugarDoBalao(medida.ancora, { largura: largura ? teto : medida.tamanho.largura, altura: medida.tamanho.altura }, janela, { lado, alinhar }) : null;
  const guardar = (no: View | null) => {
    caixa.current = no;
    if (balaoRef) balaoRef.current = no;
  };

  return (
    <CamadaDoBalao aoFechar={aoFechar}>
      <View ref={guardar} testID={testID} {...propsDoBalao} {...({ dataSet: { balao: 'sim' } } as object)}
        pointerEvents={lugar ? propsDoBalao?.pointerEvents ?? 'auto' : 'none'}
        style={[
          estilos.balao, largura ? { width: teto } : { maxWidth: teto },
          lugar && medida
            ? [{ left: lugar.esquerda - medida.base.x, top: lugar.topo - medida.base.y }, lugar.alturaMaxima !== undefined && [estilos.rola, { maxHeight: lugar.alturaMaxima }]]
            : estilos.medindo,
        ]}>
        <View style={estilo} onLayout={(e) => {
          tamanho.current = { largura: Math.ceil(e.nativeEvent.layout.width), altura: Math.ceil(e.nativeEvent.layout.height) };
          medir();
        }}>
          {children}
        </View>
      </View>
    </CamadaDoBalao>
  );
}

/** Mouse sai do gatilho a caminho do balão: um instante antes de fechar (WCAG 1.4.13, o balão pode ser alcançado). */
export const FECHAR_APOS = 150;

/**
 * A dica curta de passar o mouse ou focar (motivo de botão, @ da rede, nome do ícone): abre com o mouse em cima e no
 * foco; fecha ao sair (com o instante para chegar ao balão) e no blur; o Esc a dispensa sem tirar o foco, e a tecla segue
 * para quem mais a escuta (folha, menu). `ativa` falso: nunca abre.
 */
export function useDicaDePassar(ativa: boolean) {
  const [mouse, setMouse] = useState(false);
  const [foco, setFoco] = useState(false);
  const [dispensada, setDispensada] = useState(false);
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aberta = ativa && (mouse || foco) && !dispensada;
  useTeclado(aberta, ({ key }) => {
    if (key === 'Escape') setDispensada(true);
  });
  useEffect(() => () => { if (relogio.current) clearTimeout(relogio.current); }, []);
  const parar = () => {
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = null;
  };
  return {
    aberta,
    entrar: () => { parar(); setDispensada(false); setMouse(true); },
    sair: () => { parar(); relogio.current = setTimeout(() => setMouse(false), FECHAR_APOS); },
    /** No balão: o mouse que chega segura a dica aberta. */
    ficar: parar,
    focar: () => { setDispensada(false); setFoco(true); },
    desfocar: () => setFoco(false),
  };
}

/**
 * O desenho da dica curta: fundo `texto` e letra `fundo` (o das redes e do motivo do botão), até 264 px, com quebra de
 * linha. Fora da leitura (`aria-hidden`): quem usa põe o mesmo texto como descrição do gatilho.
 */
export function DicaEscura({ ancora, texto, lado = 'abaixo', alinhar, aoEntrar, aoSair, testID }: {
  ancora: RefObject<View | null>; texto: string; lado?: LadoDoBalao; alinhar?: AlinhamentoDoBalao;
  aoEntrar?: () => void; aoSair?: () => void; testID?: string;
}) {
  const { cores } = useTema();
  const web = Platform.OS === 'web';
  const mouse = web && aoEntrar ? {
    onPointerEnter: aoEntrar,
    onPointerLeave: aoSair,
  } : {};
  return (
    <BalaoAncorado ancora={ancora} lado={lado} alinhar={alinhar} larguraMaxima={LARGURA_DA_DICA_ESCURA} testID={testID}
      propsDoBalao={{ 'aria-hidden': true, pointerEvents: aoEntrar ? 'auto' : 'none', ...mouse }}
      estilo={[estilos.dica, { backgroundColor: cores.texto }]}>
      <Texto style={[estilos.textoDaDica, { color: cores.fundo }]}>{texto}</Texto>
    </BalaoAncorado>
  );
}

export const LARGURA_DA_DICA_ESCURA = 264;

const estilos = StyleSheet.create({
  balao: { position: 'absolute' },
  medindo: { left: 0, top: 0, opacity: 0 },
  rola: { overflow: 'scroll' },
  dica: { paddingHorizontal: espaco(1), paddingVertical: espaco(0.5), borderRadius: RAIO_CONTROLE },
  textoDaDica: { fontFamily: fontes.medio, fontSize: 13, lineHeight: 18 },
});
