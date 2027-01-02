import { CircleAlert, type LucideIcon } from 'lucide-react-native';
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { Cartao } from './Cartao';
import { NumeroInvertido } from './NumeroInvertido';
import { sobre } from './sobre';
import { Texto } from './Texto';

/**
 * "Nesta página" num cartão (lote de 30/11; primeiro uso: o editor de questionário, depois mobilidade, Termos e Ajuda).
 *
 * Props:
 * - `itens`: as seções na ordem da página. Cada uma tem `chave` (única), `numero` (o quadradinho "1", "2"…) OU `icone`
 *   (um Lucide no mesmo quadradinho, para o que não é seção numerada: "Instruções", "Seu contato"), `titulo` (até duas
 *   linhas, depois "…"; o texto do usuário vai como está, emoji incluído), `meta` (linha secundária, "6 perguntas · 2
 *   obrigatórias"), `pendencia` (o que precisa ser corrigido ali e impede de seguir, seja publicar ou salvar: ⊗ e o texto
 *   em `perigo` embaixo da meta, o "Corrigir" da tabela 4.5; no nome acessível, "a corrigir: …"), `dica` (o que o toque
 *   faz, para o leitor de tela, quando não é ir até a seção) e `rotulo` (o nome acessível no lugar do título, quando o
 *   texto da página traz o número: "1. O que é este aplicativo", nos Termos).
 * - `atual`: posição do item à vista (fundo `acaoSuave`, barra de 2 px na cor de ação à esquerda, título em 600 e
 *   `aria-current="location"`); fora da lista (-1), nenhum.
 *   Ao lado do título do cartão, onde a pessoa está: "Seção 3 de 6" (só as numeradas contam; numa lista sem números, "3 de 6").
 * - `aoEscolher(posicao)`: o toque (quem chama rola até a seção e marca o item).
 * - `rodape`: embaixo da lista, depois de um divisor (o resumo do que a página tem). Fica sempre à vista: só a lista rola.
 * - `aria`: nome do `navigation` ("Seções do questionário"). `titulo`: o rótulo de cima, "Nesta página" por padrão.
 * - `style`: o contêiner de fora (largura, `sticky`, altura). Com altura definida o cartão a ocupa inteira e a lista rola
 *   por dentro; sem altura, ele tem a altura do conteúdo.
 * - `fixo` (web): o topo do `sticky`, em px. O cartão para ao rolar e nunca passa da base da janela: a altura máxima é a
 *   janela menos onde o cartão está agora (abaixo do cabeçalho, com a página no topo; no `fixo`, grudado), com 16 px de
 *   respiro; a lista rola por dentro e o rodapé fica à vista. Com pouco conteúdo, a altura do conteúdo (não estica).
 * - `alturaMaxima` (com `fixo`): teto a mais, para a lista que vai até o fim da página: o recuo de baixo empurra para cima
 *   o cartão mais alto que a janela menos ele (`useAlturaDaColunaGrudada`).
 * - `papel`: o papel de cada item, `button` (padrão) ou `link` (a Ajuda, cujos tópicos são âncoras na página).
 *
 * O hover é o fundo neutro `sobre`; o foco do teclado é o anel do `global.css` (`:focus-visible`), com a folga de 4 px
 * da lista para ele não ser cortado pela rolagem. A cor nunca é o único sinal: o ativo também muda o peso e o
 * `aria-current`, e a pendência tem ícone e texto.
 */
export interface ItemDeSecao {
  chave: string;
  numero?: number;
  icone?: LucideIcon;
  titulo: string;
  meta?: string | null;
  pendencia?: string | null;
  dica?: string;
  rotulo?: string;
}

interface Props {
  itens: readonly ItemDeSecao[];
  atual: number;
  aoEscolher: (posicao: number) => void;
  rodape?: ReactNode;
  aria: string;
  titulo?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  fixo?: number;
  alturaMaxima?: number;
  /** Altura do conteúdo ao lado: o cartão grudado para também no fim da linha dele, senão o `sticky` o empurra para cima. */
  alturaDaLinha?: number;
  papel?: 'button' | 'link';
  /** A lista rola com a barra fina do app (`data-rolagem-fina` do `global.css`), não a nativa com setas (o editor de mobilidade, 11/12). */
  rolagemFina?: boolean;
}

/** Onde o item está entre as seções: as numeradas contam só entre si ("Instruções" e "Seu contato" ficam de fora). */
function posicaoNoIndice(itens: readonly ItemDeSecao[], i: number): { n: number; total: number } | null {
  const item = itens[i];
  if (!item) return null;
  const numeradas = itens.filter((x) => x.numero !== undefined);
  if (!numeradas.length) return { n: i + 1, total: itens.length };
  return item.numero === undefined ? null : { n: numeradas.indexOf(item) + 1, total: numeradas.length };
}

export function IndiceDeSecoes({ itens, atual, aoEscolher, rodape, aria, titulo = 'Nesta página', testID, style, fixo, alturaMaxima = Number.POSITIVE_INFINITY, alturaDaLinha, papel = 'button', rolagemFina = false }: Props) {
  const { cores, bordas, modo, preferencias } = useTema();
  // O `dataSet` do react-native-web vira `data-*` no DOM; clara no escuro com "Barras de rolagem escuras" desligada.
  const barra: object = rolagemFina ? { dataSet: { rolagemFina: modo === 'ESCURO' && !preferencias.barrasEscuras ? 'clara' : 'tema' } } : {};
  const fora = useRef<View>(null);
  const teto = useTetoNaJanela(fixo, fora, alturaDaLinha);
  // `sticky` não está no tipo do React Native; o react-native-web o passa direto ao CSS.
  const grudado = teto === undefined ? null : ({ position: 'sticky', top: fixo, maxHeight: Math.min(teto, alturaMaxima) } as unknown as ViewStyle);
  const aqui = posicaoNoIndice(itens, atual);
  return (
    <View ref={fora} role="navigation" aria-label={aria} testID={testID} style={[estilos.fora, style, grudado]}>
      <Cartao style={estilos.cartao}>
        <View style={estilos.topo}>
          <Texto variante="secao">{titulo}</Texto>
          {aqui && aqui.total > 1 ? <Texto variante="pequeno" numerico testID="posicao-no-indice">{`${itens[atual].numero === undefined ? '' : 'Seção '}${aqui.n} de ${aqui.total}`}</Texto> : null}
        </View>
        <ScrollView {...barra} style={estilos.rolagem} contentContainerStyle={estilos.lista}>
          <View role="list" style={estilos.itens}>
            {itens.map((item, i) => <Item key={item.chave} item={item} posicao={posicaoNoIndice(itens, i)} ativo={i === atual} papel={papel} aoTocar={() => aoEscolher(i)} />)}
          </View>
        </ScrollView>
        {rodape ? <View style={[estilos.rodape, { borderTopColor: cores.divisor, borderTopWidth: bordas.bloco }]}>{rodape}</View> : null}
      </Cartao>
    </View>
  );
}

function Item({ item, posicao, ativo, papel, aoTocar }: { item: ItemDeSecao; posicao: { n: number; total: number } | null; ativo: boolean; papel: 'button' | 'link'; aoTocar: () => void }) {
  const { cores } = useTema();
  const { numero, icone: Icone, titulo, meta, pendencia, dica } = item;
  // O número do quadradinho é decorativo: quem não o traz no `rotulo` diz a posição no fim do nome.
  const secao = numero !== undefined && !item.rotulo && posicao ? `seção ${posicao.n} de ${posicao.total}` : null;
  const rotulo = [item.rotulo ?? titulo, meta, pendencia ? `a corrigir: ${pendencia}` : null, secao].filter(Boolean).join(', ');
  return (
    <View role="listitem">
      <Pressable accessibilityRole={papel} aria-current={ativo ? 'location' : undefined} accessibilityLabel={rotulo} accessibilityHint={dica}
        onPress={aoTocar}
        style={(estado) => [estilos.item, { backgroundColor: ativo ? cores.acaoSuave : sobre(estado) ? cores.sobre : 'transparent' }]}>
        {ativo ? <View aria-hidden style={[estilos.barra, { backgroundColor: cores.acao }]} /> : null}
        {numero !== undefined ? <NumeroInvertido numero={numero} invertido={ativo} /> : Icone ? (
          <View aria-hidden style={[estilos.icone, ativo ? { backgroundColor: cores.superficie3, borderColor: cores.bordaCampo } : { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
            <Icone size={16} color={ativo ? cores.texto : cores.textoSuave} strokeWidth={2} />
          </View>
        ) : null}
        <View style={estilos.textos}>
          <Texto numberOfLines={2} style={{ color: cores.texto, fontFamily: ativo ? fontes.semi : fontes.medio }}>{titulo}</Texto>
          {meta ? <Texto variante="pequeno" numerico numberOfLines={1}>{meta}</Texto> : null}
          {pendencia ? (
            <View style={estilos.pendencia} testID="pendencia-da-secao">
              <CircleAlert aria-hidden size={14} color={cores.perigo} strokeWidth={2.25} style={estilos.iconeDaPendencia} />
              <Texto variante="pequeno" numerico numberOfLines={2} cor={cores.perigo} style={estilos.textoDaPendencia}>{pendencia}</Texto>
            </View>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

/**
 * Web, com `fixo`: a altura máxima do cartão, da posição dele agora até 16 px acima da base da janela (o `sticky` sozinho
 * só vale grudado; com a página no topo o cabeçalho empurra o cartão para baixo e a base passava da janela). Relida a cada
 * quadro de rolagem (de qualquer rolagem, na captura) e ao mudar a janela; só muda o estado quando o valor muda. Fora da
 * web ou sem `fixo`, `undefined`. Também nas colunas laterais da Ajuda (`ajuda/NavegacaoDaAjuda.useColunaLateral`), que passam
 * `alturaDaLinha`: o cartão da altura da janela para também no fim da linha dele; mais alto que o resto dela, no fim da página
 * o `sticky` o puxava para cima e o topo saía da janela.
 */
export function useTetoNaJanela(fixo: number | undefined, ref: RefObject<View | null>, alturaDaLinha?: number): number | undefined {
  const { height } = useWindowDimensions();
  const web = Platform.OS === 'web' && typeof window !== 'undefined';
  const [teto, setTeto] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (fixo === undefined || !web) return undefined;
    let quadro = 0;
    const medir = () => {
      quadro = 0;
      const no: unknown = ref.current;
      if (!(no instanceof HTMLElement)) return;
      const cima = Math.max(fixo, no.getBoundingClientRect().top);
      const fimDaLinha = alturaDaLinha && no.parentElement ? no.parentElement.getBoundingClientRect().top + alturaDaLinha : Infinity;
      setTeto(Math.max(MINIMO_DO_CARTAO, Math.floor(Math.min(window.innerHeight - espaco(2), fimDaLinha) - cima)));
    };
    const pedir = () => { if (!quadro) quadro = requestAnimationFrame(medir); };
    window.addEventListener('scroll', pedir, { capture: true, passive: true });
    window.addEventListener('resize', pedir);
    medir();
    return () => {
      window.removeEventListener('scroll', pedir, { capture: true });
      window.removeEventListener('resize', pedir);
      if (quadro) cancelAnimationFrame(quadro);
    };
  }, [fixo, web, ref, height, alturaDaLinha]);
  if (fixo === undefined || !web) return undefined;
  return teto ?? Math.max(MINIMO_DO_CARTAO, height - fixo - espaco(2));
}

/** Abaixo disto a janela é baixa demais: o cartão fica com o título e uns três itens e a página rola. */
const MINIMO_DO_CARTAO = 200;

const estilos = StyleSheet.create({
  fora: { alignSelf: 'flex-start', flexShrink: 0 },
  // O contêiner de fora manda na altura; o cartão a ocupa e corta o fundo do item ativo nos cantos.
  cartao: { flexGrow: 1, flexShrink: 1, minHeight: 0, padding: 0, gap: 0, overflow: 'hidden' },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: espaco(1), paddingHorizontal: espaco(2), paddingTop: espaco(2), paddingBottom: espaco(1) },
  // Cresce até a altura do conteúdo e encolhe (rolando) quando o cartão é mais baixo que a lista.
  rolagem: { flexGrow: 1, flexShrink: 1, minHeight: 0 },
  // A folga (4 px em cima, 8 dos lados) deixa o anel de foco inteiro dentro da rolagem; o quadradinho fica a 16 px da
  // borda, alinhado com o título e o rodapé.
  lista: { paddingHorizontal: espaco(1), paddingTop: 4, paddingBottom: espaco(1) },
  itens: { gap: 2 },
  item: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(1), paddingVertical: espaco(0.75), borderRadius: RAIO_CONTROLE, overflow: 'hidden' },
  barra: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 2 },
  icone: { minWidth: 28, minHeight: 28, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  pendencia: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(0.5) },
  // O ícone de 14 no meio da primeira linha (18 de altura).
  iconeDaPendencia: { marginTop: 2 },
  textoDaPendencia: { flexShrink: 1, minWidth: 0 },
  rodape: { paddingHorizontal: espaco(2), paddingVertical: espaco(2), gap: espaco(2) },
});
