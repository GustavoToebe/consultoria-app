import { Check, ChevronDown } from 'lucide-react-native';
import { useEffect, useId, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type NativeSyntheticEvent, type StyleProp, type TextInput, type TextInputKeyPressEventData, type ViewStyle } from 'react-native';

import { comDigitado, destaqueInicial, filtrarOpcoesSuspensas, moverDestaque, posicaoDaLista, VAO_DO_PAINEL, type OpcaoSuspensa } from '../dominio/escolhaSuspensa';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL, RAIO, RAIO_CONTROLE } from '../tema/tokens';
import type { Ancora } from './Calendario';
import { Campo, MensagemDeErro, useAnunciarErro } from './Campo';
import { depoisDoToque } from './depoisDoToque';
import { coresDoDesabilitado } from './desabilitado';
import { Folha } from './Folha';
import { sobre } from './sobre';
import { Texto } from './Texto';
import { useRotuloSemCorte } from './useRotuloSemCorte';

/** O que o `gatilho` recebe para desenhar o próprio botão: quem abre a lista e se ela está aberta. */
export interface GatilhoDaEscolha { abrir: () => void; aberta: boolean }

interface Props<T> {
  rotulo: string;
  valor: T;
  opcoes: readonly OpcaoSuspensa<T>[];
  aoMudar: (valor: T) => void;
  /** Nome da lista (diálogo no PC, título da folha no celular); padrão o rótulo. */
  titulo?: string;
  /**
   * Lista curta, sem busca: o foco vai à opção escolhida e as setas, Home, End, Enter e Espaço andam e escolhem. Sem nada escolhido,
   * o foco fica na própria lista (nenhuma opção destacada) e a seta para baixo vai à primeira.
   */
  semBusca?: boolean;
  /** Rótulo do campo de busca; padrão "Buscar campo" (a importação). */
  rotuloDaBusca?: string;
  /** Texto da busca sem resultado; padrão "Nenhum campo encontrado.". */
  textoVazio?: string;
  /**
   * Texto livre: a opção do que foi digitado na busca (ex.: "Usar “Lanches”"), ou nula. Se o valor dela já é uma das
   * opções, vale a de lá, no topo; senão vai no fim (`comDigitado`). A regra do texto é de quem chama (`dominio/`).
   */
  digitado?: { opcao: (texto: string) => OpcaoSuspensa<T> | null; maxLength?: number };
  /**
   * Lista grande demais para abrir inteira (463 bancos): devolve só o que aparece para o texto da busca ('' = ao abrir), e `opcoes`
   * segue com todas, para o botão achar o rótulo do valor. Sem isto, filtra `opcoes` aqui.
   */
  filtrar?: (texto: string) => OpcaoSuspensa<T>[];
  /** Linhas do valor no botão fechado; padrão 1. Mais quando o fim do valor (um fator, por exemplo) não pode sumir. */
  linhasDoValor?: number;
  /**
   * Nome acessível no lugar do rótulo quando o visível é curto ("RIR" vira "Série 1 · RIR"); deve começar com o que se
   * lê na tela (WCAG 2.5.3). O botão fica "<rotuloAcessivel>: <valor>. Escolher.".
   */
  rotuloAcessivel?: string;
  /** Altura: o chamador pode passar `minHeight` aqui (vem depois do estilo do botão). */
  style?: StyleProp<ViewStyle>;
  /** Botão próprio no lugar do campo (um "Trocar" ao lado do valor já mostrado); a lista e as regras são as mesmas. */
  gatilho?: (g: GatilhoDaEscolha) => ReactNode;
  /** O rótulo fica fora, em cima (quem chama o desenha): o botão mostra só o valor; o nome acessível não muda. */
  rotuloFora?: boolean;
  /** Não abre, sai do Tab e fica no cinza único do desabilitado (`ui/desabilitado`); o valor continua à vista. */
  desabilitado?: boolean;
  /** Por que está desabilitado: vai no `accessibilityHint` (o texto visível fica com quem chama, perto do campo). */
  motivo?: string;
  /** Desenho decorativo antes do rótulo de cada opção da lista (a bandeira do país no `CampoDeTelefone`); o rótulo é que é lido. */
  iconeDaOpcao?: (opcao: OpcaoSuspensa<T>) => ReactNode;
  /** Depois de escolher, o foco vai aqui em vez de voltar ao botão (o número, no `CampoDeTelefone`); o Esc continua voltando ao botão. */
  focarDepoisDeEscolher?: () => void;
  /** Texto do botão enquanto nenhuma opção está escolhida ("Escolher"); padrão "—". */
  semEscolha?: string;
  /** Borda de erro e a mensagem embaixo do botão (quem usa deixa o campo numa coluna). */
  erro?: string | null;
  /** Saiu do campo: o foco foi para outro lugar, ou a lista fechou sem escolha. Para mostrar o erro do que ficou vazio. */
  aoSair?: () => void;
  /** Para levar o foco ao botão (o primeiro campo que falta). */
  ref?: Ref<{ focus: () => void } | null>;
}

const LARGURA_MINIMA = 300;
const ALTURA_DA_LISTA = 320;
const FOLGA = 16;
/** Altura da busca antes da primeira medida (rótulo + campo + respiro). */
const ALTURA_DA_BUSCA = 92;

/**
 * Escolha única com busca (o campo de cada coluna na importação, referência de 30/10). O botão mostra o rótulo em cima
 * e o valor embaixo. No PC (janela ≥ 768 px) a lista abre colada ao botão, por cima da tela (embaixo, ou em cima se
 * faltar espaço; a lista encolhe para nunca sair da janela), com a busca já focada: setas andam, Enter escolhe, Esc fecha e o foco volta ao botão. No celular a
 * mesma lista abre numa `Folha`. Regras puras em `dominio/escolhaSuspensa`.
 */
export function EscolhaSuspensa<T extends string | number | null>({
  rotulo, valor, opcoes, aoMudar, titulo, semBusca, rotuloDaBusca, textoVazio, digitado, linhasDoValor = 1, rotuloAcessivel, style, desabilitado, motivo, gatilho, rotuloFora,
  iconeDaOpcao, focarDepoisDeEscolher, semEscolha, erro, aoSair, filtrar, ref,
}: Props<T>) {
  const { cores } = useTema();
  const { width } = useWindowDimensions();
  /** Aberta: colada ao botão (PC) ou numa folha (celular). */
  const [aberta, setAberta] = useState<Ancora | 'folha' | null>(null);
  const botao = useRef<View>(null);
  const escolhida = opcoes.find((o) => o.valor === valor);
  const texto = escolhida?.rotulo ?? semEscolha ?? '—';
  const convite = !escolhida && !!semEscolha;
  const nome = rotuloAcessivel ?? rotulo;
  const inativo = coresDoDesabilitado(cores);
  const semCorte = useRotuloSemCorte(rotulo);
  const abrir = () => {
    if (width < LARGURA_MENU_LATERAL) setAberta('folha');
    else botao.current?.measureInWindow((x, y, w, h) => setAberta({ x, y, w, h }));
  };
  const focar = () => {
    if (Platform.OS !== 'web') return;
    const no = botao.current as unknown as HTMLElement | null;
    // Com `gatilho`, o `botao` é a caixa em volta do botão de quem chama: o foco vai ao botão de dentro.
    (gatilho ? no?.querySelector<HTMLElement>('[role="button"],[role="tab"],button') : no)?.focus?.();
  };
  useImperativeHandle(ref, () => ({ focus: focar }));
  const fechar = (escolheu = false) => {
    setAberta(null);
    if (!escolheu) aoSair?.();
    // O foco volta ao botão que abriu a lista (teclado e leitor de tela continuam de onde estavam), ou vai a quem chama pediu
    // depois de uma escolha: no mesmo quadro, senão este foco no botão venceria o de lá.
    if (escolheu && focarDepoisDeEscolher) {
      requestAnimationFrame(focarDepoisDeEscolher);
      return;
    }
    if (Platform.OS === 'web') requestAnimationFrame(focar);
  };
  return (
    <>
      {gatilho ? <View ref={botao} collapsable={false}><DoGatilho gatilho={gatilho} abrir={abrir} aberta={!!aberta} /></View> : <Pressable
        ref={botao}
        collapsable={false}
        accessibilityRole="button"
        accessibilityLabel={convite ? `${nome}: ${texto}.` : `${nome}: ${texto}. Escolher.`}
        accessibilityState={{ expanded: !!aberta, disabled: !!desabilitado }}
        accessibilityHint={desabilitado ? motivo : erro ?? undefined}
        aria-invalid={erro ? true : undefined}
        aria-haspopup="listbox"
        disabled={desabilitado}
        onPress={abrir}
        // Com a lista aberta o foco foi para ela, não para outro campo.
        onBlur={aoSair ? () => { if (!aberta) depoisDoToque(aoSair); } : undefined}
        style={(estado) => [estilos.botao, rotuloFora ? estilos.botaoSoValor : null, desabilitado ? { borderColor: inativo.borda, backgroundColor: inativo.fundo }
          : { borderColor: cores.bordaCampo, backgroundColor: sobre(estado) ? cores.sobre : cores.campo },
          erro && !desabilitado ? [estilos.comErro, { borderColor: cores.perigo }] : null, style]}>
        <View style={estilos.textos}>
          {rotuloFora ? null : <View onLayout={semCorte.aoMedir}><Texto variante="pequeno">{semCorte.texto}</Texto></View>}
          {escolhida?.cor ? (
            <View style={estilos.comBolinha}>
              <Bolinha cor={escolhida.cor} />
              <Texto style={[estilos.valor, estilos.encolhe]} cor={desabilitado ? inativo.texto : undefined} numberOfLines={linhasDoValor}>{texto}</Texto>
            </View>
          ) : <Texto style={estilos.valor} cor={desabilitado ? inativo.texto : convite ? cores.textoSuave : undefined} numberOfLines={linhasDoValor}>{texto}</Texto>}
        </View>
        {/* Valor em semi e seta na cor do texto, como na `EscolhaEmFolha` ao lado. */}
        <ChevronDown size={18} color={desabilitado ? inativo.texto : cores.texto} strokeWidth={desabilitado ? 2 : 2.5} />
      </Pressable>}
      {erro ? <ErroDaEscolha erro={erro} nome={nome} /> : null}
      {aberta ? (
        <Lista ancora={aberta === 'folha' ? null : aberta} rotulo={titulo ?? rotulo} valor={valor} opcoes={opcoes} aoFechar={() => fechar()}
          semBusca={!!semBusca} rotuloDaBusca={rotuloDaBusca ?? 'Buscar campo'} textoVazio={textoVazio ?? 'Nenhum campo encontrado.'} digitado={digitado} filtrar={filtrar}
          iconeDaOpcao={iconeDaOpcao} aoEscolher={(v) => { aoMudar(v); fechar(true); }} />
      ) : null}
    </>
  );
}

function ErroDaEscolha({ erro, nome }: { erro: string; nome: string }) {
  useAnunciarErro(erro, nome);
  return <View style={estilos.erro}><MensagemDeErro erro={erro} /></View>;
}

/** Chama o `gatilho` dentro de um componente (os `props` chegam por JSX, sem passar o `ref` a uma função na render). */
function DoGatilho({ gatilho, abrir, aberta }: GatilhoDaEscolha & { gatilho: (g: GatilhoDaEscolha) => ReactNode }) {
  return <>{gatilho({ abrir, aberta })}</>;
}

function Lista<T extends string | number | null>({ ancora, rotulo, valor, opcoes, aoEscolher, aoFechar, semBusca, rotuloDaBusca, textoVazio, digitado, filtrar, iconeDaOpcao }: {
  ancora: Ancora | null; rotulo: string; valor: T; opcoes: readonly OpcaoSuspensa<T>[]; aoEscolher: (valor: T) => void; aoFechar: () => void;
  semBusca: boolean; rotuloDaBusca: string; textoVazio: string; digitado?: Props<T>['digitado']; filtrar?: Props<T>['filtrar']; iconeDaOpcao?: Props<T>['iconeDaOpcao'];
}) {
  const { cores } = useTema();
  const { width, height } = useWindowDimensions();
  const [filtro, setFiltro] = useState('');
  const [alturaMedida, setAlturaDaBusca] = useState(ALTURA_DA_BUSCA);
  const alturaDaBusca = semBusca ? 0 : alturaMedida;
  const visiveisDoFiltro = (t: string) => comDigitado(filtrar ? filtrar(t) : filtrarOpcoesSuspensas(opcoes, t), opcoes, digitado ? digitado.opcao(t) : null);
  const visiveis = visiveisDoFiltro(filtro);
  const [destaque, setDestaque] = useState(() => destaqueInicial(visiveis, valor, semBusca));
  const atual = Math.min(destaque, visiveis.length - 1);
  const prefixo = `opcao-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const busca = useRef<TextInput>(null);
  const itens = useRef<(View | null)[]>([]);
  // A busca (ou, sem busca, a opção escolhida; sem nenhuma, a lista) já abre focada; o `autoFocus` sozinho perde para o foco que o
  // `Modal` põe no painel ao abrir.
  const caixaDaLista = useRef<View>(null);
  const [primeiroFoco] = useState(() => destaqueInicial(visiveis, valor, semBusca));
  const tentativasDeFoco = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    // Tenta de novo (30, 120 e 300 ms) enquanto o foco não pousou: uma lista que monta devagar (os países com bandeira) ou o `Modal`
    // de uma folha podem ficar com o foco depois do primeiro quadro. Janela curta, para não roubar o foco de quem já navega.
    const alvo = () => (semBusca ? itens.current[primeiroFoco] ?? caixaDaLista.current : busca.current) as unknown as HTMLElement | null;
    const ativo = () => (globalThis as { document?: { activeElement: unknown } }).document?.activeElement;
    const tentativas = [30, 120, 300].map((ms) => setTimeout(() => {
      const el = alvo();
      if (el && ativo() !== el) el.focus?.();
    }, ms));
    tentativasDeFoco.current = tentativas;
    return () => tentativas.forEach(clearTimeout);
  }, [semBusca, primeiroFoco]);

  const mostrar = (i: number) => {
    setDestaque(i);
    if (Platform.OS !== 'web') return;
    const doc = (globalThis as { document?: { getElementById: (id: string) => { scrollIntoView?: (o: object) => void } | null } }).document;
    doc?.getElementById(`${prefixo}-${i}`)?.scrollIntoView?.({ block: 'nearest' });
  };
  const escolherDestacada = () => {
    const o = visiveis[atual];
    if (o) aoEscolher(o.valor);
  };
  const tecla = (e: NativeSyntheticEvent<TextInputKeyPressEventData>) => {
    const k = e.nativeEvent.key;
    if (k === 'ArrowDown' || k === 'ArrowUp') {
      e.preventDefault();
      mostrar(moverDestaque(atual, visiveis.length, k));
    }
  };
  // Sem busca, o teclado anda pelas opções (web). Escuta na captura do documento, como o `MenuDaVisao`: o `Pressable`
  // do react-native-web para a propagação do teclado. O Esc continua com o `Modal`/`Folha` de cima (fecha só a lista).
  const teclaRef = useRef<(e: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    teclaRef.current = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        // Só numa opção (a focada): o Enter no "Fechar" da folha continua fechando.
        const o = visiveis[itens.current.indexOf(e.target as unknown as View)];
        if (!o) return;
        e.preventDefault();
        e.stopPropagation();
        aoEscolher(o.valor);
        return;
      }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      // Quem já navega pelas setas não perde o foco para uma nova tentativa do foco inicial.
      tentativasDeFoco.current.forEach(clearTimeout);
      const i = moverDestaque(atual, visiveis.length, e.key);
      setDestaque(i);
      (itens.current[i] as unknown as HTMLElement | null)?.focus?.();
    };
  });
  useEffect(() => {
    if (!semBusca || Platform.OS !== 'web') return undefined;
    const ouvir = (e: KeyboardEvent) => teclaRef.current(e);
    document.addEventListener('keydown', ouvir, true);
    return () => document.removeEventListener('keydown', ouvir, true);
  }, [semBusca]);

  const campoDeBusca = semBusca ? null : (
    <View style={estilos.busca} onLayout={(e) => setAlturaDaBusca(e.nativeEvent.layout.height)}>
      <Campo ref={busca} rotulo={rotuloDaBusca} valor={filtro} autoCorrect={false} onKeyPress={tecla} onSubmitEditing={escolherDestacada} submitBehavior="submit"
        maxLength={digitado?.maxLength} aoMudar={(t) => { setFiltro(t); setDestaque(destaqueInicial(visiveisDoFiltro(t), valor)); }} />
    </View>
  );
  const lista = (
    // `listbox` não está no tipo `Role` do RN, mas o react-native-web o repassa.
    <View ref={caixaDaLista} {...({ role: 'listbox', tabIndex: semBusca && primeiroFoco < 0 ? -1 : undefined } as object)} aria-label={rotulo}>
      {visiveis.length === 0 ? <Texto variante="suave" style={estilos.vazio} accessibilityLiveRegion="polite">{textoVazio}</Texto> : null}
      {visiveis.map((o, i) => {
        const escolhida = o.valor === valor;
        return (
          <Pressable key={String(o.valor)} ref={(no) => { itens.current[i] = no; }} nativeID={`${prefixo}-${i}`} role="option" aria-selected={escolhida}
            accessibilityLabel={o.detalhe ? `${o.rotulo}, ${o.detalhe}` : o.rotulo}
            onHoverIn={() => setDestaque(i)} onFocus={() => setDestaque(i)} onPress={() => aoEscolher(o.valor)}
            style={[estilos.opcao, { backgroundColor: escolhida ? cores.sobre : i === atual ? cores.sobre : 'transparent', borderColor: escolhida ? cores.bordaCampo : 'transparent' }]}>
            {iconeDaOpcao ? <View aria-hidden>{iconeDaOpcao(o)}</View> : null}
            {o.cor ? <Bolinha cor={o.cor} /> : null}
            <View style={estilos.textos}>
              <Texto style={[estilos.rotuloOpcao, { color: cores.texto }]}>{o.rotulo}</Texto>
              {o.detalhe ? <Texto variante="pequeno">{o.detalhe}</Texto> : null}
            </View>
            {escolhida ? <Check size={18} color={cores.texto} strokeWidth={2.5} /> : null}
          </Pressable>
        );
      })}
    </View>
  );

  if (!ancora) return <Folha visivel titulo={rotulo} aoFechar={aoFechar}>{campoDeBusca}{lista}</Folha>;

  const largura = Math.min(Math.max(ancora.w, LARGURA_MINIMA), width - 2 * FOLGA);
  const esquerda = Math.max(FOLGA, Math.min(ancora.x, width - largura - FOLGA));
  const embaixo = height - (ancora.y + ancora.h) - FOLGA;
  const emCima = ancora.y - FOLGA;
  const { abreEmbaixo, alturaMaxima } = posicaoDaLista(embaixo, emCima, alturaDaBusca, ALTURA_DA_LISTA, 2 * ALVO_TOQUE);
  const posicao = abreEmbaixo ? { top: ancora.y + ancora.h + VAO_DO_PAINEL } : { bottom: height - ancora.y + VAO_DO_PAINEL };
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={aoFechar}>
      <Pressable style={StyleSheet.absoluteFill} onPress={aoFechar} accessibilityLabel={`Fechar ${rotulo}`} />
      <View accessibilityViewIsModal role="dialog" aria-label={rotulo}
        style={[estilos.painel, posicao, { left: esquerda, width: largura, backgroundColor: cores.superficie, borderColor: cores.borda }]}>
        {campoDeBusca}
        <ScrollView style={{ maxHeight: alturaMaxima }} keyboardShouldPersistTaps="handled">{lista}</ScrollView>
      </View>
    </Modal>
  );
}

/** A cor do tipo, decorativa: o nome da opção é que é lido. */
function Bolinha({ cor }: { cor: string }) {
  return <View aria-hidden testID="bolinha-da-opcao" style={[estilos.bolinha, { backgroundColor: cor }]} />;
}

const estilos = StyleSheet.create({
  botao: {
    alignSelf: 'stretch',
    minHeight: ALVO_TOQUE + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1),
    paddingHorizontal: espaco(1.5),
    paddingVertical: espaco(0.5),
    borderWidth: 1,
    borderRadius: RAIO_CONTROLE,
  },
  // Borda de 2 px, como no `Campo`: o respiro cede 1 px e nada mexe.
  comErro: { borderWidth: 2, paddingHorizontal: espaco(1.5) - 1, paddingVertical: espaco(0.5) - 1 },
  erro: { marginTop: espaco(0.5) },
  // Só o valor (o rótulo fora): a altura de um campo, para ficar igual aos outros da linha.
  botaoSoValor: { minHeight: ALVO_TOQUE },
  textos: { flex: 1, gap: 1 },
  valor: { fontFamily: fontes.semi, fontSize: 15 },
  comBolinha: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  encolhe: { flexShrink: 1 },
  bolinha: { width: 8, height: 8, borderRadius: 4 },
  painel: {
    position: 'absolute',
    zIndex: 9999,
    borderWidth: 1,
    borderRadius: RAIO,
    overflow: 'hidden',
  },
  busca: { padding: espaco(1) },
  opcao: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.5), borderWidth: 1 },
  rotuloOpcao: { fontFamily: fontes.semi },
  vazio: { padding: espaco(1.5) },
});
