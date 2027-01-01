import { router, usePathname, type Href } from 'expo-router';
import { Check, ChevronRight } from 'lucide-react-native';
import { Children, createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View, type PointerEvent } from 'react-native';

import { mesmaTela } from '../dominio/mesmaTela';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_MENU_EXPANDIDO, LARGURA_MENU_LATERAL, RAIO, RAIO_CONTROLE } from '../tema/tokens';
import {
  BORDA_DA_LINHA, DIREITA_DO_BOTAO_AO_LADO, ESPACO_ENTRE_COLUNAS, estiloDaColuna, larguraDosBotoesAoLado, margensDoCabecalho, RECUO_DA_LINHA,
  type ColunaDaLista,
} from './colunasDaLista';
import { useSaidaGuardada } from './GuardaDeSaida';
import { propsDeLink } from './propsDeLink';
import { rotuloDaLinha, type SeloDaLinha } from './rotuloDaLinha';
import { Selo } from './Selo';
import { sobre } from './sobre';
import { Texto } from './Texto';

export { rotuloDaLinha, type ColunaDaLista, type SeloDaLinha };

/** Células da linha, uma por chave de coluna (as que faltarem ficam vazias). */
export type CelulasDaLinha = Readonly<Record<string, ReactNode>>;

interface Base {
  titulo: string;
  /** O título numa linha só, com reticências e o nome inteiro na dica (web). */
  tituloEmUmaLinha?: boolean;
  /** Linha pequena com números ("6 sessões · 32 exercícios", "Data: 12/10"). */
  metadados?: string;
  /** Linha de valores com marca própria, logo abaixo dos metadados (os macros da Biblioteca, `ui/ValoresDaDieta`). */
  valores?: ReactNode;
  /** Texto suave, até 2 linhas. */
  descricao?: string;
  /** Só o que pede atenção, sempre com texto (nunca a cor da marca). */
  selos?: SeloDaLinha[];
  /** Miniatura ou caixa de marcar, à esquerda. Com `href`, fica fora do link (tocar nela não abre a tela). */
  inicio?: ReactNode;
  /** Nome acessível do link; padrão "título, metadados, selos". */
  rotulo?: string;
  /**
   * O mouse ou o foco parou na linha-link por `PARADA_NA_LINHA` ms (a lista de alunos pré-carrega a ficha, 15/12). Só com
   * `href`; passar por cima sem parar não chama.
   */
  aoPararEmCima?: () => void;
  /** Borda na cor do texto (item escolhido, como no Catálogo). */
  marcado?: boolean;
  /** Título riscado (compromisso cancelado), sempre com um selo que diga o porquê. */
  riscado?: boolean;
  /** Linha apagada (0,6), por exemplo o que já está na biblioteca. Ações e `children` não apagam. */
  esmaecido?: boolean;
  /** Conteúdo embaixo da linha, dentro da mesma borda (as instruções abertas do Catálogo). */
  children?: ReactNode;
  /**
   * Linha em colunas (lista de alunos): no PC (a partir de `LARGURA_DAS_COLUNAS`) as `celulas` ficam alinhadas ao
   * `CabecalhoDasColunas` com a mesma `definicao`, no lugar de título, metadados e selos, e a linha vira linha de tabela:
   * sem caixa (borda e fundo), com divisória embaixo e realce no hover (a `ListaDeLinhas emColunas` tira o espaço entre
   * elas). Abaixo disso a linha continua empilhada e na caixa, com a célula da primeira coluna no lugar do título e os
   * metadados e selos embaixo dela.
   */
  colunas?: { definicao: readonly ColunaDaLista[]; celulas: CelulasDaLinha };
}

/** A linha inteira abre outra tela: na web é um `<a href>` e não tem botão dentro. */
export type LinhaComLink = Base & {
  href: Href; aoAbrir?: () => void; acoes?: never; aoTocarTextos?: never; rotuloDosTextos?: never; hrefDosTextos?: never; acoesAoLado?: never; marcar?: never;
  /**
   * Uma ação só de ícone (`IconeBotao moldura`, o lápis de editar) antes da seta, que fica por último. O botão é irmão do
   * `<a>`, nunca filho (linha-link não tem botão dentro): fica por cima do link, no espaço que ele deixa vazio antes da
   * seta. Assim a seta e quase toda a linha continuam sendo o link, e o leitor de tela lê o link e depois o botão, sem
   * repetir nada. Ocupa `LARGURA_AO_LADO`, que o `CabecalhoDasColunas aoLado` desconta.
   */
  aoLado?: ReactNode;
  /** Quantos botões cabem no `aoLado` (padrão 1), o mesmo número do cabeçalho: sem reservar, o segundo cobriria o nome. */
  botoesAoLado?: number;
};
/**
 * A linha tem botões à direita (no celular, embaixo); `aoTocarTextos` faz tocar no nome agir também (Catálogo).
 * `rotuloDosTextos` torna esse toque um alvo próprio, focável e com nome (o "Ver <nome>" do Planejamento); sem ele, o toque
 * é só um atalho do mouse e do dedo, fora do foco e do leitor de tela. Com `hrefDosTextos` o link vira `<a href>` na web
 * (Enter abre, e o clique direito oferece nova guia); sem ele, o `role="link"` do react-native-web não abre pelo Enter.
 * `acoesAoLado`: ações só de ícone (o lápis) ficam à direita também no celular, em vez de sozinhas numa linha embaixo.
 */
export type LinhaComAcoes = Base & { href?: never; aoAbrir?: never; acoes?: ReactNode; aoTocarTextos?: () => void; rotuloDosTextos?: string; hrefDosTextos?: Href; acoesAoLado?: boolean; marcar?: never; aoLado?: never };
/**
 * A linha inteira é a caixa de marcar (Selecionar dos alunos): um só alvo, role checkbox, com a caixa só desenhada à
 * esquerda. Sem seta, sem `href`, sem `inicio` nem ações: nunca link e caixa juntos.
 */
export type LinhaDeMarcar = Base & {
  href?: never; aoAbrir?: never; acoes?: never; aoTocarTextos?: never; rotuloDosTextos?: never; hrefDosTextos?: never; acoesAoLado?: never; inicio?: never; aoLado?: never;
  marcar: { marcado: boolean; aoMudar: () => void };
};
export type PropsDaLinha = LinhaComLink | LinhaComAcoes | LinhaDeMarcar;

/**
 * Linha de largura total das listas de registros (o formato do Planejamento por coleção): título, metadados e descrição,
 * selos e, à direita, as ações ou a seta do link. No PC (a partir do menu lateral) tudo numa linha; no celular, os textos
 * em cima e as ações embaixo. Ou abre outra tela (`href`), ou tem ações (`acoes`), ou a linha toda marca (`marcar`),
 * nunca duas: botão dentro de link quebra o leitor de tela e o Ctrl+clique.
 */
/**
 * A lista em colunas só vira colunas com o menu aberto por inteiro: com o menu só de ícones (768 a 1023 px) as colunas
 * apertavam e os textos ficavam cortados, então ali a linha fica empilhada, como no celular (Gustavo, 30/10).
 */
export const LARGURA_DAS_COLUNAS = LARGURA_MENU_EXPANDIDO;

/** A `ListaDeLinhas divisorias` avisa as linhas de dentro (padrão desligado: a linha continua na caixa). */
const DivisoriasDaLista = createContext(false);

/** A dica nativa do navegador (`title`) com o texto inteiro, para o que corta com reticências; no celular não há hover. */
export const comDica = (texto: string) => (el: View | null) => {
  if (Platform.OS === 'web' && el && 'setAttribute' in el && typeof el.setAttribute === 'function') el.setAttribute('title', texto);
};

/** Quanto o mouse ou o foco fica na linha antes do `aoPararEmCima`. */
export const PARADA_NA_LINHA = 250;

export function LinhaDaLista(p: PropsDaLinha) {
  const parada = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pararParada = () => { if (parada.current) clearTimeout(parada.current); parada.current = null; };
  const comecarParada = () => {
    if (!p.aoPararEmCima || parada.current) return;
    const aoParar = p.aoPararEmCima;
    parada.current = setTimeout(() => { parada.current = null; aoParar(); }, PARADA_NA_LINHA);
  };
  useEffect(() => pararParada, []);
  const { cores } = useTema();
  const { width } = useWindowDimensions();
  const largo = width >= (p.colunas ? LARGURA_DAS_COLUNAS : LARGURA_MENU_LATERAL);
  const [ativo, setAtivo] = useState(false);
  const [foco, setFoco] = useState(false);
  const divisorias = useContext(DivisoriasDaLista);
  const caminho = usePathname();
  const { confirmar } = useSaidaGuardada();
  const selos = p.selos ?? [];
  const escolhida = !!(p.marcado || p.marcar?.marcado);
  // Em colunas no PC a linha é linha de tabela: sem caixa, só a divisória embaixo (a borda transparente mantém o 1 px
  // que o cabeçalho desconta). A linha marcada no Selecionar tem a seleção neutra: contorno forte e `superficie3`.
  // Na lista com divisórias também não há caixa, nas duas larguras; a divisória é da lista, entre as linhas.
  const tabela = !!p.colunas && largo;
  const semCaixa = tabela || divisorias;
  const caixa = semCaixa
    ? [estilos.linhaDeTabela, escolhida
      ? { borderColor: cores.bordaCampo }
      : divisorias
        ? { borderColor: 'transparent' }
        : { borderTopColor: 'transparent', borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: cores.divisor }]
    : { borderColor: escolhida ? cores.bordaCampo : cores.divisor };
  const fundo = (aceso: boolean) => ({ backgroundColor: aceso || escolhida ? cores.sobre : semCaixa ? 'transparent' : cores.superficie2 });
  const apagado = p.esmaecido ? estilos.esmaecido : null;

  const colunas = p.colunas;
  const textos = (
    <View style={estilos.textos}>
      {colunas && colunas.definicao.length ? colunas.celulas[colunas.definicao[0].chave] ?? null
        // O nome que abre outra tela (`rotuloDosTextos`) tem a marca de link do app: sublinhado, na cor do texto.
        : p.tituloEmUmaLinha
          ? <View ref={comDica(p.titulo)}><Texto variante="bloco" numberOfLines={1}>{p.titulo}</Texto></View>
          : <Texto variante="bloco" style={[p.aoTocarTextos && p.rotuloDosTextos ? estilos.tituloDoLink : undefined, p.riscado && estilos.riscado]}>{p.titulo}</Texto>}
      {p.metadados ? <Texto variante="pequeno" numerico>{p.metadados}</Texto> : null}
      {p.valores ?? null}
      {p.descricao ? <Texto variante="suave" numberOfLines={2}>{p.descricao}</Texto> : null}
      {selos.length && !largo ? <SelosDaLinha selos={selos} /> : null}
    </View>
  );
  // No PC os selos ganham coluna própria, entre os textos e as ações; no celular ficam embaixo dos textos.
  const miolo = colunas && largo
    ? <Celulas definicao={colunas.definicao} celulas={colunas.celulas} />
    : selos.length && largo
      ? <View style={estilos.mioloLargo}>{textos}<SelosDaLinha selos={selos} /></View>
      : textos;

  if (p.marcar) {
    const { marcado, aoMudar } = p.marcar;
    // A linha toda é o alvo (checkbox); a caixa é só desenho. O realce do mouse sobe para o contêiner, como no link.
    return (
      <View style={[estilos.contorno, caixa, fundo(ativo)]}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={p.rotulo ?? p.titulo}
          accessibilityState={{ checked: marcado }}
          aria-checked={marcado}
          onPress={aoMudar}
          onHoverIn={() => setAtivo(true)}
          onHoverOut={() => setAtivo(false)}
          onPressIn={() => setAtivo(true)}
          onPressOut={() => setAtivo(false)}
          style={estilos.link}>
          <View style={[estilos.linkConteudo, apagado]}>
            <View style={estilos.fixo}><DesenhoDaCaixa marcado={marcado} /></View>
            {miolo}
          </View>
        </Pressable>
        {p.children}
      </View>
    );
  }

  if (p.href !== undefined) {
    const href = p.href;
    // Abrir outra tela passa pela guarda de saída (a ficha com os dados em edição pergunta antes, D7).
    // A mesma tela (o recorde da semana dentro da própria ficha) não sai e não pergunta.
    const navegar = p.aoAbrir ?? (() => router.navigate(href));
    const abrir = () => { if (!mesmaTela(caminho, href)) confirmar(navegar); };
    const link = (
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={p.rotulo ?? rotuloDaLinha(p.titulo, p.metadados, selos)}
        {...propsDeLink(href, abrir)}
        onHoverIn={() => { setAtivo(true); comecarParada(); }}
        onHoverOut={() => { setAtivo(false); pararParada(); }}
        onFocus={comecarParada}
        onBlur={pararParada}
        onPressIn={() => setAtivo(true)}
        onPressOut={() => setAtivo(false)}
        style={[estilos.link, p.inicio ? estilos.linkDepoisDoInicio : null]}>
        <View style={[estilos.linkConteudo, apagado]}>
          {miolo}
          {/* O lugar do botão ao lado: o link fica vazio ali e o botão fica por cima, antes da seta. */}
          {p.aoLado ? <View style={[estilos.lugarDoAoLado, { width: larguraDosBotoesAoLado(p.botoesAoLado ?? 1) }]} /> : null}
          <View testID="seta-da-linha" style={estilos.fixo}><ChevronRight size={20} color={cores.textoSuave} /></View>
        </View>
      </Pressable>
    );
    // O `inicio` e o `aoLado` são irmãos do link, dentro da mesma borda: a caixa do Selecionar marca sem abrir a ficha e o
    // lápis abre a edição. O realce do mouse sobe para o contêiner, para a linha acender inteira (sem `overflow: hidden`,
    // que cortaria o anel de foco); com o mouse no lápis a linha apaga e acende o lápis, que é outro alvo.
    return (
      <View style={[estilos.contorno, caixa, fundo(ativo)]}>
        <View style={estilos.linhaDoLink}>
          {p.inicio ? <View style={[estilos.inicioDoLink, apagado]}>{p.inicio}</View> : null}
          {link}
          {p.aoLado ? <View style={estilos.aoLado}>{p.aoLado}</View> : null}
        </View>
        {p.children}
      </View>
    );
  }

  const conteudo = p.aoTocarTextos
    ? p.rotuloDosTextos
      // O nome abre outra tela (Planejamento): alvo próprio, no foco e no leitor de tela, que lê também metadados e selos.
      ? <Pressable role="link" accessibilityLabel={rotuloDaLinha(p.rotuloDosTextos, p.metadados, selos)}
        {...(p.hrefDosTextos ? propsDeLink(p.hrefDosTextos, p.aoTocarTextos) : { onPress: p.aoTocarTextos })}
        style={(st) => [estilos.toqueDosTextos, estilos.linkDosTextos, { backgroundColor: sobre(st) ? cores.sobre : 'transparent' }]}>{miolo}</Pressable>
      // Tocar no nome também marca (Catálogo); o foco e o leitor de tela ficam na caixa, por isso este toque não é focável.
      : <Pressable focusable={false} accessible={false} onPress={p.aoTocarTextos} style={estilos.toqueDosTextos}>{miolo}</Pressable>
    : miolo;
  const principal = p.inicio
    ? <View style={[estilos.comInicio, apagado]}><View style={estilos.fixo}>{p.inicio}</View>{conteudo}</View>
    : apagado ? <View style={[estilos.comInicio, apagado]}>{conteudo}</View> : conteudo;
  // Na lista com divisórias a linha com ações também acende: mouse em cima, foco num dos botões dela (o `onFocus` do
  // react-native-web sobe dos filhos) ou o conteúdo de baixo aberto (as instruções do Catálogo). Só o mouse: com o dedo,
  // tocar no lápis acenderia a linha junto, como se fossem um alvo só, e rolar faria a linha piscar.
  const realce = divisorias ? {
    onPointerEnter: (e: PointerEvent) => { if (e.nativeEvent.pointerType === 'mouse') setAtivo(true); },
    onPointerLeave: () => setAtivo(false),
    onFocus: () => setFoco(true), onBlur: () => setFoco(false),
  } : null;
  return (
    <View {...realce} style={[estilos.contorno, caixa, fundo(divisorias && (ativo || foco || !!p.children))]}>
      <View style={[estilos.linha, largo || p.acoesAoLado ? estilos.linhaLarga : null]}>
        {principal}
        {p.acoes ? <View style={[estilos.acoes, p.acoesAoLado ? estilos.fixo : null]}>{p.acoes}</View> : null}
      </View>
      {p.children}
    </View>
  );
}

function SelosDaLinha({ selos }: { selos: readonly SeloDaLinha[] }) {
  return <View style={estilos.selos}>{selos.map((s) => <Selo key={s.texto} texto={s.texto} tipo={s.tipo} Icone={s.Icone} pilula={s.pilula} />)}</View>;
}

function Celulas({ definicao, celulas }: { definicao: readonly ColunaDaLista[]; celulas: CelulasDaLinha }) {
  return (
    <View style={[estilos.colunas, estilos.colunasDaLinha]}>
      {definicao.map((c) => <View key={c.chave} style={[estilos.celula, estiloDaColuna(c)]}>{celulas[c.chave] ?? null}</View>)}
    </View>
  );
}

/**
 * Cabeçalho das colunas de uma lista em colunas (texto `rotulo`, em `textoSuave`, com divisor embaixo), só no PC; no
 * celular não aparece, porque a linha fica empilhada. `marcar` e `aoLado` dizem como são as linhas embaixo (caixa à
 * esquerda no Selecionar; ação ao lado e seta fora dele), para as colunas caírem no mesmo lugar. É só visual: o nome
 * acessível de cada linha já diz o que ela mostra.
 */
export function CabecalhoDasColunas({ colunas, marcar, aoLado }: { colunas: readonly ColunaDaLista[]; marcar?: boolean; aoLado?: boolean | number }) {
  const { cores } = useTema();
  const { width } = useWindowDimensions();
  if (width < LARGURA_DAS_COLUNAS) return null;
  const { antes, depois } = margensDoCabecalho({ marcar, aoLado });
  const recuo = BORDA_DA_LINHA + RECUO_DA_LINHA;
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" aria-hidden
      style={[estilos.colunas, estilos.cabecalho, { borderBottomColor: cores.divisor, paddingLeft: recuo + antes, paddingRight: recuo + depois }]}>
      {colunas.map((c) => <View key={c.chave} style={estiloDaColuna(c)}><Texto variante="rotulo" numberOfLines={1}>{c.rotulo}</Texto></View>)}
    </View>
  );
}

/**
 * Linhas de uma lista, uma embaixo da outra, com o mesmo espaço que as linhas têm dentro de um `Cartao`. `emColunas`: as
 * linhas usam `colunas`; no PC (a partir de `LARGURA_DAS_COLUNAS`) viram linhas de tabela, encostadas uma na outra e
 * separadas só pela divisória de cada uma.
 */
export function ListaDeLinhas({ children, emColunas, divisorias }: {
  children: ReactNode;
  emColunas?: boolean;
  /**
   * Superfície comum (a Biblioteca): nas duas larguras as linhas ficam sem caixa, encostadas, com uma divisória
   * `divisor` só entre elas (nem em cima da primeira nem embaixo da última), e acendem em `superficie3` no hover, no
   * foco e com o conteúdo de baixo aberto; a escolhida (`marcado`) mantém a seleção neutra. Desligada, nada muda.
   */
  divisorias?: boolean;
}) {
  const { width } = useWindowDimensions();
  if (divisorias) {
    const linhas = Children.toArray(children);
    return (
      <DivisoriasDaLista.Provider value>
        <View style={estilos.listaDeTabela}>
          {linhas.flatMap((linha, i) => (i ? [<Divisoria key={`divisoria-${i}`} />, linha] : [linha]))}
        </View>
      </DivisoriasDaLista.Provider>
    );
  }
  return <View style={emColunas && width >= LARGURA_DAS_COLUNAS ? estilos.listaDeTabela : estilos.lista}>{children}</View>;
}

function Divisoria() {
  const { cores } = useTema();
  return <View style={[estilos.divisoria, { backgroundColor: cores.divisor }]} />;
}

/**
 * Caixa de marcar sozinha, para o `inicio` da linha (Selecionar dos alunos, Catálogo): 44 px de toque com a caixa de 24
 * no meio. A `CaixaSelecao` não serve aqui porque já é uma linha inteira com o texto da opção.
 */
export function CaixaDaLinha({ rotulo, marcado, aoMudar, desabilitado }: { rotulo: string; marcado: boolean; aoMudar: () => void; desabilitado?: boolean }) {
  const { cores } = useTema();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={rotulo}
      accessibilityState={{ checked: marcado, disabled: !!desabilitado }}
      aria-checked={marcado}
      aria-disabled={!!desabilitado}
      disabled={desabilitado}
      onPress={aoMudar}
      style={(estado) => [estilos.alvoDaCaixa, { backgroundColor: sobre(estado) && !desabilitado ? cores.sobre : 'transparent' }]}>
      <DesenhoDaCaixa marcado={marcado} />
    </Pressable>
  );
}

/**
 * O quadrado da caixa de marcar (seleção invertida), sem toque: usado pela `CaixaDaLinha`, pela linha que marca e pela opção
 * de lista com várias escolhas (folha "Escolher exercício"), onde a linha inteira é a opção e não pode ter controle dentro.
 */
export function DesenhoDaCaixa({ marcado }: { marcado: boolean }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.caixa, { backgroundColor: marcado ? cores.texto : cores.campo, borderColor: marcado ? cores.texto : cores.bordaCampo }]}>
      {marcado ? <Check size={18} color={cores.fundo} strokeWidth={3} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: espaco(2) },
  listaDeTabela: { gap: 0 },
  divisoria: { height: 1 },
  contorno: { borderWidth: BORDA_DA_LINHA, borderRadius: RAIO },
  // Linha de tabela: cantos retos, para o realce encostar na divisória de cima e na de baixo.
  linhaDeTabela: { borderRadius: 0 },
  esmaecido: { opacity: 0.6 },
  riscado: { textDecorationLine: 'line-through' },
  // Seta, caixa e miniatura nunca encolhem quando o nome é comprido.
  fixo: { flexShrink: 0 },
  // Igual à `LinhaDeModelo` de antes: o Planejamento não muda.
  linha: { padding: espaco(1.5), gap: espaco(1), minHeight: ALVO_TOQUE },
  linhaLarga: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(2) },
  textos: { flexShrink: 1, flexGrow: 1, minWidth: 0, gap: espaco(0.5) },
  mioloLargo: { flexShrink: 1, flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: espaco(2) },
  selos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.75) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  comInicio: { flexShrink: 1, flexGrow: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  toqueDosTextos: { flexShrink: 1, flexGrow: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', minHeight: ALVO_TOQUE },
  // O link do nome: 44 px também na largura e o realce do hover um pouco além do texto, sem tirá-lo do alinhamento.
  linkDosTextos: { minWidth: ALVO_TOQUE, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(0.5), marginHorizontal: -espaco(0.5) },
  tituloDoLink: { textDecorationLine: 'underline' },
  linhaDoLink: { flexDirection: 'row', alignItems: 'stretch' },
  inicioDoLink: { flexShrink: 0, justifyContent: 'center', paddingLeft: espaco(1) },
  link: { flex: 1, borderRadius: RAIO, padding: RECUO_DA_LINHA, minHeight: ALVO_TOQUE + espaco(1), justifyContent: 'center' },
  linkDepoisDoInicio: { paddingLeft: espaco(1) },
  linkConteudo: { flexDirection: 'row', alignItems: 'center', gap: RECUO_DA_LINHA },
  // Colunas: as medidas vêm de `colunasDaLista` (o cabeçalho usa as mesmas).
  colunas: { flexDirection: 'row', alignItems: 'center', gap: ESPACO_ENTRE_COLUNAS },
  colunasDaLinha: { flex: 1, minWidth: 0 },
  celula: { justifyContent: 'center' },
  cabecalho: { paddingBottom: espaco(1.25), borderBottomWidth: 1 },
  // O lugar do botão ao lado, dentro do link e vazio; o botão fica por cima dele (`box-none`: o toque em volta do botão,
  // acima e abaixo, continua chegando ao link).
  lugarDoAoLado: { flexShrink: 0 },
  aoLado: { position: 'absolute', top: 0, bottom: 0, right: DIREITA_DO_BOTAO_AO_LADO, justifyContent: 'center', pointerEvents: 'box-none' },
  alvoDaCaixa: { width: ALVO_TOQUE, height: ALVO_TOQUE, borderRadius: RAIO, alignItems: 'center', justifyContent: 'center' },
  caixa: { width: 24, height: 24, borderWidth: 1, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
});
