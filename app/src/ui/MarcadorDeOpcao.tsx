import { Plus } from 'lucide-react-native';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ViewStyle } from 'react-native';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { deslocamentoParaVer, type Faixa } from '../dominio/rolagemHorizontal';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, type CorDeIdentificacao, espaco, fontes, misturar, RAIO_CONTROLE } from '../tema/tokens';
import { DicaDoBotao } from './DicaDoBotao';
import { Esmaecido, LARGURA_ESMAECIDO, useEsmaecimento } from './FaixaDeChips';
import { RECUO_DA_ALCA } from './medidasDaAlca';
import { sobre } from './sobre';
import { Texto } from './Texto';
import { useMovimentoReduzido } from './useMovimentoReduzido';

/** Diâmetro do círculo da letra. */
const DIAMETRO = 24;

/**
 * Círculo com a letra da opção da refeição ("A", "B"), no editor de dieta e na dieta do aluno (25/11, "as opções ficaram
 * meio sumidas"). Selecionada: preenchido na cor de ação, letra em `sobreAcao` (≥ 4,5:1 sobre `acao` em todas as cores e
 * paletas, `tema/tokens.test.ts`). As outras: contorno `bordaCampo` (3:1) e letra em `texto`. Só desenho: o nome
 * acessível fica com quem o usa ("Opção A, …"). `cor` (variações da dieta, 22/12): o círculo na cor de categoria do item, a
 * mesma dos dias dele; preenchido na selecionada, com a letra na `superficie` (o par da identificação sobre o cartão, ≥ 4,5:1).
 */
export function MarcadorDeOpcao({ letra, selecionado, cor }: { letra: string; selecionado: boolean; cor?: CorDeIdentificacao }) {
  const { cores } = useTema();
  const cheio = cor?.cor ?? cores.acao;
  return (
    <View aria-hidden testID="marcador-de-opcao"
      style={[estilos.circulo, selecionado ? { backgroundColor: cheio, borderColor: cheio } : { backgroundColor: cor?.fundo ?? 'transparent', borderColor: cor?.cor ?? cores.bordaCampo }]}>
      <Texto style={[estilos.letra, { color: selecionado ? (cor ? cores.superficie : cores.sobreAcao) : cor?.cor ?? cores.texto }]}>{letra}</Texto>
    </View>
  );
}

export interface AbaDaOpcao {
  valor: string;
  letra: string;
  /** Cor de categoria do círculo; sem ela, o de sempre (cor de ação na aberta). */
  cor?: CorDeIdentificacao;
  /** "Opção A": em negrito na aberta. */
  titulo: string;
  /** Nome da aba para o leitor de tela ("Opção A, 98 kcal, conta no total do dia"). */
  rotuloAcessivel: string;
  /** Antes do círculo (o ícone de problema da validação). */
  antes?: ReactNode;
  /** Depois do título, na mesma linha ("98 kcal", "vazia", em texto secundário). */
  detalhe?: ReactNode;
  /** Na linha de baixo (o selo "Conta no total do dia"). */
  abaixo?: ReactNode;
}

interface PropsDasAbas {
  /** Nome da lista de abas para o leitor de tela ("Opções de 12:00 · Almoço"). */
  rotulo: string;
  abas: AbaDaOpcao[];
  aberta: string;
  aoAbrir: (valor: string) => void;
  /**
   * Logo depois da última aba, fora da rolagem e da lista de abas (o "+ Nova opção"): a faixa só ocupa o que as abas pedem,
   * então ele fica colado a elas e, quando não cabem, sempre inteiro à vista na ponta.
   */
  depois?: ReactNode;
  /**
   * O ⋯ da aba aberta (o menu da opção). Fica sobre a ponta direita dela, que ganha o espaço do botão, mas fora da lista
   * de abas e do gatilho: botão dentro de `tab` ou de `tablist` é aninhamento inválido (APG). Na ordem do Tab vem logo
   * depois da aba aberta.
   */
  acaoDaAberta?: ReactNode;
  /** O ⋯ em todas as abas (variações da dieta, 22/12), no lugar do só da aberta: a mesma posição e as mesmas regras. */
  acaoDeCada?: (valor: string) => ReactNode;
  /** Conteúdo que cobre a aba deste valor (o campo de renomear no lugar), também fora da lista de abas. */
  noLugarDa?: { valor: string; conteudo: ReactNode };
  /** Logo abaixo das abas, antes do painel (a frase de apoio). */
  apoio?: ReactNode;
  /** Guarda a aba de cada opção, para quem precisa pôr o foco nela (depois de criar ou excluir). */
  registrar?: (valor: string, aba: View | null) => void;
  /** A opção aberta (`tabpanel`). Sem ele, só a faixa (o conteúdo vem depois, fora das abas). */
  children?: ReactNode;
  /**
   * Põe algo em volta de cada aba (o editor: o `ChipArrastavel`, com a alça em todas desde 22/12). A alça fica por cima do
   * recuo da esquerda da aba, nunca dentro do gatilho: ele escolhe a aba no `mousedown`. Com ele, as medidas são as da
   * volta inteira.
   */
  envolver?: (aba: ReactNode, valor: string, indice: number) => ReactNode;
  /** Cor que o esmaecido das pontas pinta: a do que está atrás da faixa (padrão `superficie`, dentro de cartão). */
  fundo?: string;
}

/** Largura do anel de foco (2 px) mais o afastamento (2 px) do `:focus-visible` do `global.css` (o mesmo do `ui/Abas`). */
const FOLGA_DO_ANEL = 4;
/** O gatilho (web) fica 1 px mais alto que a lista; sem este pixel a borda de baixo do anel perde 1 px. */
const PIXEL_DO_GATILHO = 1;
/** Altura do sublinhado da aba aberta. */
const INDICADOR = 2;

/**
 * Abas das opções da refeição (editor de dieta e dieta do aluno), no padrão Tabs da APG pelo mesmo primitivo do `ui/Abas`
 * (`@rn-primitives/tabs`, o Radix na web: setas, Home/End, Tab entra na aba aberta, `aria-selected` e o `tabpanel` ligado
 * à aba). Peça própria porque cada aba começa pelo `MarcadorDeOpcao` e o `ui/Abas` não tem esse encaixe; o resto é o
 * desenho dele: sublinhado de 2 px e título na cor de ação (em negrito) na aberta, as abas rolam na horizontal com a borda
 * esmaecida quando não cabem, o `depois` fica fora da rolagem e a aba aberta (a recém-criada também) vem para a vista.
 * Sempre dentro de um cartão: o esmaecido pinta com a `superficie` (não o fundo da página, que deixava um retângulo
 * mais escuro ao lado da aba no tema escuro).
 */
export function AbasDasOpcoes({ rotulo, abas, aberta, aoAbrir, depois, acaoDaAberta, acaoDeCada, noLugarDa, apoio, registrar, children, envolver, fundo: fundoPedido }: PropsDasAbas) {
  const { cores } = useTema();
  const fundo = fundoPedido ?? cores.superficie;
  const { direita, esquerda, medidas } = useEsmaecimento();
  const reduzido = useMovimentoReduzido();
  const rolagem = useRef<ScrollView>(null);
  // Medidas lidas na rolagem e no layout, sem estado: rolar não redesenha as abas.
  const caixas = useRef<Partial<Record<string, Faixa>>>({});
  const vista = useRef({ x: 0, largura: 0, total: 0 });
  const mostrar = (valor: string, animado: boolean) => {
    const caixa = caixas.current[valor];
    const { x, largura, total } = vista.current;
    if (!caixa || !largura) return;
    const destino = deslocamentoParaVer(caixa, { x, largura }, LARGURA_ESMAECIDO, total);
    if (destino !== null) rolagem.current?.scrollTo({ x: destino, animated: animado && !reduzido });
  };
  const mostrarAtual = useRef(mostrar);
  useEffect(() => { mostrarAtual.current = mostrar; });
  // Trocou a aba (toque, seta, opção criada): a nova vem para a vista. Na montagem as medidas ainda não chegaram.
  useEffect(() => { mostrarAtual.current(aberta, true); }, [aberta]);
  // Onde cada aba está (no conteúdo da rolagem), para o ⋯ ficar na ponta dela; até medir, o ⋯ não aparece.
  const [posicoes, setPosicoes] = useState<Partial<Record<string, { x: number; y: number; largura: number; altura: number }>>>({});
  const comAcao = (sel: boolean) => !!acaoDeCada || (sel && !!acaoDaAberta);
  // `x` vem da lista das abas, que fica depois da folga do anel no conteúdo da rolagem.
  const guardar = (valor: string, sel: boolean, { x, y, width, height }: { x: number; y: number; width: number; height: number }) => {
    caixas.current[valor] = { x: x + FOLGA_DO_ANEL, largura: width };
    if (sel) mostrar(valor, false);
    setPosicoes((p) => {
      const c = p[valor];
      return c && c.x === x && c.y === y && c.largura === width && c.altura === height ? p : { ...p, [valor]: { x, y, largura: width, altura: height } };
    });
  };
  // A aba que alarga (nome novo, kcal) empurra as seguintes, que só mudam de lugar: mede todas de novo.
  const medir = (valor: string, sel: boolean) => (e: LayoutChangeEvent) => { guardar(valor, sel, e.nativeEvent.layout); medirDeNovo.current(); };
  // A caixa de cada aba (o filho direto da lista: o invólucro do `envolver` ou a própria aba), para medir de novo quando a ordem muda (arrastar ou ⋯, 21/12): a aba que
  // só muda de lugar não muda de tamanho, e na web o `onLayout` não avisa; o ⋯ ficava no lugar antigo.
  const nos = useRef(new Map<string, View>());
  const guardarNo = (valor: string, no: View | null) => { if (no) nos.current.set(valor, no); else nos.current.delete(valor); };
  const ordem = abas.map((a) => a.valor).join(' ');
  const medirDeNovo = useRef(() => {});
  useEffect(() => {
    medirDeNovo.current = () => nos.current.forEach((no, valor) => no.measure?.((x, y, width, height) => guardar(valor, valor === aberta, { x, y, width, height })));
  });
  useEffect(() => { medirDeNovo.current(); }, [ordem]);
  return (
    <Tabs value={aberta} onValueChange={aoAbrir} style={estilos.raiz}>
      <View style={[estilos.faixa, { borderBottomColor: cores.divisor }]}>
        <View testID="faixa-das-abas" style={[estilos.area, depois ? estilos.areaJusta : null]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} ref={rolagem} scrollEventThrottle={medidas.scrollEventThrottle} style={estilos.rolagem} contentContainerStyle={estilos.conteudoRolagem}
            onLayout={(e: LayoutChangeEvent) => { medidas.onLayout(e); vista.current.largura = e.nativeEvent.layout.width; mostrar(aberta, false); }}
            onContentSizeChange={(w: number) => { medidas.onContentSizeChange(w); vista.current.total = w; mostrar(aberta, false); }}
            onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => { medidas.onScroll(e); vista.current.x = e.nativeEvent.contentOffset.x; }}>
            <TabsList accessibilityLabel={rotulo} style={estilos.lista}>
              {abas.map((a, i) => {
                const sel = a.valor === aberta;
                const aba = (
                  <TabsTrigger key={a.valor} value={a.valor} ref={(no: View | null) => { registrar?.(a.valor, no); if (!envolver) guardarNo(a.valor, no); }}
                    accessibilityRole="tab" accessibilityLabel={a.rotuloAcessivel} accessibilityState={{ selected: sel }}
                    onLayout={envolver ? undefined : medir(a.valor, sel)}
                    style={[estilos.aba, envolver ? estilos.abaComAlca : null, comAcao(sel) ? estilos.abaComAcao : null, { borderColor: sel ? cores.acao : 'transparent' }]}>
                    <View style={estilos.conteudo}>
                      {a.antes}
                      <MarcadorDeOpcao letra={a.letra} selecionado={sel} cor={a.cor} />
                      <Texto style={[estilos.titulo, { color: sel ? cores.acao : cores.texto, fontFamily: sel ? fontes.negrito : fontes.medio }]}>{a.titulo}</Texto>
                      {a.detalhe}
                    </View>
                    {a.abaixo}
                  </TabsTrigger>
                );
                return envolver ? (
                  <View key={a.valor} onLayout={medir(a.valor, sel)} ref={(no: View | null) => guardarNo(a.valor, no)}>{envolver(aba, a.valor, i)}</View>
                ) : aba;
              })}
            </TabsList>
            {abas.map(({ valor }) => {
              const p = posicoes[valor];
              if (!p) return null;
              const lugar = { top: FOLGA_DO_ANEL + p.y, height: p.altura };
              if (noLugarDa?.valor === valor) return <View key={valor} style={[estilos.noLugar, lugar, { left: FOLGA_DO_ANEL + p.x, width: p.largura, backgroundColor: fundo }]}>{noLugarDa.conteudo}</View>;
              // O ⋯ ocupa os últimos 44 px da aba (o espaço que ela reserva).
              return comAcao(valor === aberta) ? (
                <View key={valor} style={[estilos.acaoDaAba, lugar, { left: FOLGA_DO_ANEL + p.x + p.largura - ALVO_TOQUE }]}>
                  {acaoDeCada ? acaoDeCada(valor) : acaoDaAberta}
                </View>
              ) : null;
            })}
          </ScrollView>
          {direita ? <Esmaecido cor={fundo} lado="direita" /> : null}
          {esquerda ? <Esmaecido cor={fundo} lado="esquerda" /> : null}
        </View>
        {depois ? <View style={estilos.depois}>{depois}</View> : null}
      </View>
      {apoio}
      {children === undefined ? null : <TabsContent value={aberta}>{children}</TabsContent>}
    </Tabs>
  );
}

/**
 * A próxima aba ainda por criar ("+ Nova opção" da dieta, "+ Nova semana" do treino; 25/11, peça comum desde 14/12): contorno
 * tracejado (o mesmo tom do contorno do `Botao acao`) com o texto na cor de ação e sem fundo, para ser achada sem pesar mais
 * que as abas. Alvo de 44 px; desabilitada fica cinza. `dica`: o que acontece ao criar (dica do navegador na web e
 * `accessibilityHint`). `motivo`: desabilitada, a dica do `DicaDoBotao` (no PC; abaixo disso quem usa escreve o motivo
 * perto da faixa). O `Botao` não tem desenho tracejado.
 */
export function NovaAba({ rotulo, rotuloAcessivel, dica, motivo, aoTocar, desabilitado = false }: {
  /** O texto depois do "+" ("Nova opção", "Nova"). */
  rotulo: string;
  rotuloAcessivel: string;
  dica?: string;
  motivo?: string;
  aoTocar: () => void;
  desabilitado?: boolean;
}) {
  const { cores } = useTema();
  const reduzido = useMovimentoReduzido();
  const corDoTexto = desabilitado ? cores.textoSuave : cores.acao;
  const contorno = desabilitado ? cores.borda : misturar(cores.acaoSuave, cores.acao, 0.35);
  const comTitulo = Platform.OS === 'web' && !desabilitado && !!dica;
  // O react-native-web não repassa `title`: vai direto no nó, como o `aria-disabled` do `DicaDoBotao`.
  const titulo = (no: unknown) => {
    if (comTitulo && no && typeof (no as HTMLElement).setAttribute === 'function') (no as HTMLElement).setAttribute('title', dica);
  };
  const botao = (
    <Pressable ref={comTitulo ? titulo : undefined} accessibilityRole="button" accessibilityLabel={rotuloAcessivel}
      accessibilityHint={desabilitado ? (motivo ?? dica) : dica}
      accessibilityState={{ disabled: desabilitado }} disabled={desabilitado} onPress={aoTocar} style={estilos.novaAlvo}>
      {(estado) => {
        const ativo = sobre(estado) && !desabilitado;
        return (
          <View style={[estilos.novaDesenho, !reduzido && Platform.OS === 'web' ? estilos.novaTransicao : null,
            { borderColor: ativo ? cores.acao : contorno, backgroundColor: ativo ? cores.acaoSuave : 'transparent' }]}>
            <Plus size={16} color={corDoTexto} strokeWidth={2.25} />
            <Texto style={[estilos.novaTexto, { color: corDoTexto }]}>{rotulo}</Texto>
          </View>
        );
      }}
    </Pressable>
  );
  return desabilitado && motivo ? <DicaDoBotao rotulo={rotuloAcessivel} motivo={motivo}>{() => botao}</DicaDoBotao> : botao;
}

const estilos = StyleSheet.create({
  circulo: { width: DIAMETRO, height: DIAMETRO, borderRadius: DIAMETRO / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  letra: { fontFamily: fontes.negrito, fontSize: 13, lineHeight: 16 },
  raiz: { gap: espaco(1.5) },
  faixa: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), borderBottomWidth: 1 },
  // A rolagem corta o que passa da caixa, e o anel de foco passa da aba: a folga do anel fica dentro do conteúdo e a área
  // avança a mesma folga para os lados (à esquerda sai da faixa sem rolar; à direita entra no vão do `depois`). Não
  // estica quando há o `depois` (25/11): o "+ Nova opção" fica logo depois da última aba; sem espaço, a área encolhe e
  // rola. Sem ele (dieta do aluno), a área ocupa a faixa como antes.
  area: { position: 'relative', flex: 1, minWidth: 0, marginHorizontal: -FOLGA_DO_ANEL },
  areaJusta: { flexGrow: 0, flexShrink: 1, flexBasis: 'auto' },
  depois: { flexShrink: 0 },
  lista: { flexDirection: 'row' },
  rolagem: { marginTop: -FOLGA_DO_ANEL, marginBottom: -(FOLGA_DO_ANEL + PIXEL_DO_GATILHO) },
  conteudoRolagem: { flexDirection: 'row', paddingHorizontal: FOLGA_DO_ANEL, paddingTop: FOLGA_DO_ANEL, paddingBottom: FOLGA_DO_ANEL + PIXEL_DO_GATILHO },
  aba: {
    minHeight: ALVO_TOQUE + INDICADOR,
    paddingHorizontal: espaco(1.5),
    paddingVertical: espaco(0.5),
    // O gatilho do RNR é `flex-row` pela classe: em coluna, o `abaixo` desce para baixo do título.
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'flex-start',
    gap: 2,
    // O gatilho do RNR traz borda, cantos e fundo na aba ativa; aqui a aba ativa é só o sublinhado (como no `ui/Abas`).
    borderWidth: 0,
    borderBottomWidth: INDICADOR,
    borderRadius: 0,
    backgroundColor: 'transparent',
    marginBottom: -1,
  },
  // Com a alça (editor), o recuo do começo é o lugar dela e o do fim aperta, para caberem mais abas na faixa.
  abaComAlca: { paddingLeft: RECUO_DA_ALCA, paddingRight: espaco(1) },
  // A aba com o ⋯ guarda à direita o alvo dele (44); o desenho compacto de 32 fica centrado ali.
  abaComAcao: { paddingRight: ALVO_TOQUE },
  acaoDaAba: { position: 'absolute', width: ALVO_TOQUE, justifyContent: 'center', alignItems: 'center' },
  noLugar: { position: 'absolute', justifyContent: 'center' },
  conteudo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  titulo: { fontSize: 15 },
  novaAlvo: { minHeight: ALVO_TOQUE, justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  novaDesenho: {
    flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: 36, paddingHorizontal: espaco(1.5),
    borderWidth: 1, borderStyle: 'dashed', borderRadius: RAIO_CONTROLE,
  },
  novaTexto: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20 },
  // Só na web (o RN não anima estilo), como o `Botao`.
  novaTransicao: { transitionProperty: 'background-color, border-color', transitionDuration: '120ms' } as ViewStyle,
});
