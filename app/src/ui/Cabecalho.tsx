import { Link, router, usePathname, type Href } from 'expo-router';
import { ArrowLeft, WifiOff } from 'lucide-react-native';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';

import { artigoDaTela } from '../dominio/ajudaDaTela';
import { escalar } from '../dominio/preferencias';
import { deixarParaONavegador, type CliqueDoNavegador } from '../dominio/cliqueDeLink';
import { mesmaTela } from '../dominio/mesmaTela';
import { voltarAutomatico } from '../dominio/telas';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL } from '../tema/tokens';
import { AjudaDoCabecalho } from './AjudaDoCabecalho';
import { useSaidaGuardada } from './GuardaDeSaida';
import { IconeBotao } from './IconeBotao';
import type { ItemComIcone } from './ListaComIcones';
import { MarcaTitulo } from './MarcaTitulo';
import { Selo } from './Selo';
import { Texto } from './Texto';

/** Um passo da trilha. O último é a tela atual e nunca é link. */
export interface PassoDaTrilha {
  rotulo: string;
  href?: Href;
  /** Navegação própria do clique simples (a pasta do editor: `router.dismissTo` com a guarda); o `href` segue para Ctrl+clique. */
  aoTocar?: () => void;
}

interface Props {
  titulo?: string;
  /** "Alunos › Fulano › Plano de treino", só com o menu lateral; no celular fica a seta de voltar. */
  trilha?: PassoDaTrilha[];
  /** Dado abaixo do título, sempre à vista (nome do aluno, período). O que explica a tela vai em `descricao`. */
  subtitulo?: string;
  /**
   * O que a tela é e para que serve: não fica na tela, vai para o ⓘ "Sobre esta tela" logo depois do título
   * (`AjudaDoCabecalho`), com o "Saiba mais" da Ajuda quando a tela tem artigo (`dominio/ajudaDaTela`).
   */
  descricao?: string;
  /** Regras curtas com ícone no mesmo ⓘ, embaixo da `descricao` (Sem registro: o que conta, as faixas, o aviso). */
  descricaoEmLista?: readonly ItemComIcone[];
  acoes?: ReactNode;
  /** Peça pequena à esquerda do título (a foto do aluno na ficha). Fica na mesma linha, depois da seta de voltar. */
  antesDoTitulo?: ReactNode;
  /** Botão de ícone logo depois do título, antes do ⓘ (o lápis "Editar nome" do modelo de treino). Fica fora do h1. */
  aoLadoDoTitulo?: ReactNode;
  /**
   * Selo depois do ⓘ, na mesma linha do título e centrado na primeira linha dele (10/12: "O aluno ainda não vê" ou
   * "Publicado" do editor de treino). Fica fora do h1; título longo quebra e o selo segue na primeira linha.
   */
  depoisDaAjuda?: ReactNode;
  /**
   * Faixa do editor (cabeçalho único do modelo de treino, 27/11): o título quebra antes de as `acoes` descerem de linha e,
   * se ainda assim descerem (janela estreita), elas ficam à direita. Sem isto, o arranjo de sempre.
   */
  acoesNaLinha?: boolean;
  /**
   * `sempre` (área do aluno, sem menu lateral) ou `celular` (treinador: no PC a marca já está no menu). Regra única:
   * a marca só aparece no Início de cada área (`/treinador`, `/aluno`); nas outras telas o pedido é ignorado.
   */
  mostrarMarca?: 'sempre' | 'celular';
  /**
   * Seta de voltar. Sem histórico (link aberto direto na web), vai para este endereço. Sem isto, as telas abertas fora
   * da barra inferior (Equipe, Ajuda, Atualizações...) ganham a seta para a tela de origem quando a barra está à vista
   * (`voltarAutomatico`).
   */
  voltar?: Href;
  /** O que a seta faz, no lugar do `router.back()` (o editor de treino aberto pela pasta volta à pasta). Só com `voltar`. */
  aoVoltar?: () => void;
  /**
   * Editor de treino (09/12): com a trilha à vista, a seta pequena (32 px) abre a linha da trilha e o título fica sozinho
   * na linha de baixo, com as `acoes` à direita. Sem a trilha (celular), a seta de sempre, ao lado do título.
   */
  setaNaTrilha?: boolean;
  /**
   * Peça no meio da linha do título, entre ele e as `acoes` (o seletor de planos da pasta dos editores, 11/12). Sem espaço
   * para ela, as ações e 320 px de título, desce para uma linha própria logo abaixo do título. Só os editores a passam.
   */
  meio?: ReactNode;
}

/**
 * Peça fixa no canto de cima à direita de todo `Cabecalho` da área (o sino do treinador, N4 de 21/12). Quem dá é o layout
 * da área; fora dele (aluno, público, travas) não há nada. Fica fora das `acoes`: elas descem de linha na janela estreita e
 * o sino continua no mesmo lugar em toda tela.
 */
export const ContextoDoTopo = createContext<ReactNode>(null);

/**
 * Topo das telas: marca do treinador (ou título da página), selo de "sem conexão" e ações à direita. O título é o
 * único h1 da tela (a marca sem título vira o h1 nas telas públicas e do aluno).
 */
export function Cabecalho({ titulo, subtitulo, descricao, descricaoEmLista, trilha, acoes, antesDoTitulo, aoLadoDoTitulo, depoisDaAjuda, acoesNaLinha, mostrarMarca, voltar: voltarPedido, aoVoltar, setaNaTrilha, meio }: Props) {
  const { marca, offline, usuario } = useSessao();
  const { cores, fatorTexto } = useTema();
  const { width } = useWindowDimensions();
  const caminho = usePathname();
  const { confirmar, pendente } = useSaidaGuardada();
  const [balaoAberto, setBalaoAberto] = useState(false);
  const fixo = useContext(ContextoDoTopo);
  // Medidas (só com `meio`): a linha, a peça do meio (em qualquer lugar), as ações e o título na largura natural dele (o
  // recuo da coluna do título, depois da seta e da foto, mais a linha do título, que com `meio` não estica).
  const [medidas, setMedidas] = useState({ linha: 0, meio: 0, alturaDoMeio: 0, acoes: 0, recuoDoTitulo: 0, titulo: 0 });
  const medir = (chave: 'linha' | 'meio' | 'acoes' | 'titulo' | 'recuoDoTitulo') => (e: LayoutChangeEvent) => {
    const { x, width, height } = e.nativeEvent.layout;
    const valor = Math.round(chave === 'recuoDoTitulo' ? x : width);
    const altura = chave === 'meio' ? Math.round(height) : null;
    setMedidas((m) => (m[chave] === valor && (altura === null || m.alturaDoMeio === altura) ? m
      : { ...m, [chave]: valor, ...(altura === null ? null : { alturaDoMeio: altura }) }));
  };
  // Na linha só se o título inteiro (sem quebrar), a peça e as ações cabem, com um respiro de cada lado da peça. Na linha o
  // título fica na largura natural, então a conta não muda ao subir (não oscila).
  const meioNaLinha = !!meio && medidas.meio > 0 && medidas.titulo > 0
    && medidas.linha >= medidas.recuoDoTitulo + medidas.titulo + medidas.meio + medidas.acoes + 2 * espaco(1) + 2 * espaco(2);
  const naRaiz = caminho === '/treinador' || caminho === '/aluno';
  const comMarca = naRaiz && (mostrarMarca === 'sempre' || (mostrarMarca === 'celular' && width < LARGURA_MENU_LATERAL));
  // O aluno tem a barra inferior em qualquer largura; o treinador, só abaixo do menu lateral.
  const comBarraInferior = usuario?.papel === 'ALUNO' || width < LARGURA_MENU_LATERAL;
  const voltar = voltarPedido ?? (voltarAutomatico(caminho, comBarraInferior) as Href | undefined);
  const comTrilha = !!trilha && trilha.length > 1 && width >= LARGURA_MENU_LATERAL;
  const setaPequena = !!setaNaTrilha && comTrilha;
  const seta = voltar ? (
    <IconeBotao
      Icone={ArrowLeft}
      rotulo="Voltar"
      moldura
      compacto={setaPequena}
      aoTocar={() => (aoVoltar ? aoVoltar() : confirmar(() => (router.canGoBack() ? router.back() : router.replace(voltar))))}
    />
  ) : null;
  // C1: a trilha é navegação (`<nav aria-label="Trilha">` na web), nunca título: o h1 é só o título da tela.
  const linhaDaTrilha = trilha && comTrilha ? (
    <View style={estilos.trilha} role="navigation" aria-label="Trilha">
      {setaPequena ? <View style={estilos.setaNaTrilha}>{seta}</View> : null}
      {trilha.map((p, i) => (
        // Passo longo trunca com reticências; o texto inteiro fica na dica do navegador (`title`) e no nome do link.
        <View key={`${i}:${p.rotulo}`} style={estilos.passo} ref={(no) => dicaDoPasso(no, p.rotulo)}>
          {i > 0 ? <Texto variante="pequeno" accessible={false}>›</Texto> : null}
          {p.href && i < trilha.length - 1 ? (
            <Link href={p.href} accessibilityRole="link" style={estilos.alvoPasso}
              onPress={(e) => {
                // A mesma tela não sai e não pergunta. Com alteração pendente a trilha pergunta antes; sem, o
                // link segue como sempre. Ctrl/Cmd+clique abre outra guia, e a guia atual não perde nada.
                if (p.href && mesmaTela(caminho, p.href)) {
                  e.preventDefault();
                  return;
                }
                if (p.aoTocar) {
                  if (deixarParaONavegador(e as unknown as CliqueDoNavegador)) return;
                  e.preventDefault();
                  p.aoTocar();
                  return;
                }
                if (!pendente() || !p.href || deixarParaONavegador(e as unknown as CliqueDoNavegador)) return;
                e.preventDefault();
                const destino = p.href;
                confirmar(() => router.navigate(destino));
              }}>
              <Texto variante="suave" numberOfLines={1} style={[estilos.link, estilos.rotuloDoPasso, { color: cores.textoSuave }]}>{p.rotulo}</Texto>
            </Link>
          ) : (
            <Texto variante="suave" numberOfLines={1} style={[estilos.rotuloDoPasso, { fontFamily: fontes.semi, color: cores.texto }]}>{p.rotulo}</Texto>
          )}
        </View>
      ))}
    </View>
  ) : null;
  // Na linha: no meio do vão entre o título e as ações, centrada na primeira linha do título. Abaixo: começa no alinhamento do título.
  const pecaDoMeio = meio ? (
    <View key="meio" style={meioNaLinha ? [estilos.meioNaLinha, { marginTop: (escalar(LINHA_DO_TITULO, fatorTexto) - medidas.alturaDoMeio) / 2 }] : estilos.meioAbaixo}>
      <View onLayout={medir('meio')} style={meioNaLinha ? null : estilos.meioMedido}>{meio}</View>
    </View>
  ) : null;
  const linha = (
    // Com o balão aberto, o cabeçalho sobe por cima do que vem depois (cartões e a barra grudada dos editores, z 10).
    // A chave impede o React de reaproveitar aqui o nó da peça fixa quando a trilha chega: nó reaproveitado não ganha o
    // `onLayout` na web, e o `meio` não subiria para a linha do título.
    <View key="linha" style={[estilos.cabecalho, balaoAberto ? estilos.porCima : null]} onLayout={meio ? medir('linha') : undefined}>
      <View style={[estilos.inicio, acoesNaLinha ? estilos.inicioNaLinha : null, meioNaLinha ? estilos.inicioAoLadoDoMeio : null]}>
        {seta && !setaPequena ? <View style={estilos.seta}>{seta}</View> : null}
        {antesDoTitulo}
        <View style={estilos.esquerda} onLayout={meio ? medir('recuoDoTitulo') : undefined}>
          {setaPequena ? null : linhaDaTrilha}
          {comMarca ? <MarcaTitulo marca={marca} nivel={titulo ? undefined : 1} /> : null}
          {titulo ? (
            // O h1 é só o título; o ⓘ fica fora dele, na mesma linha. Título longo quebra e o ⓘ segue ao lado.
            <View style={[estilos.linhaDoTitulo, meio ? estilos.linhaNatural : null]} onLayout={meio ? medir('titulo') : undefined}>
              <Texto variante="titulo" nivel={1} style={estilos.titulo}>{titulo}</Texto>
              {aoLadoDoTitulo ? <View style={estilos.aoLadoDoTitulo}>{aoLadoDoTitulo}</View> : null}
              {descricao ? <AjudaDoCabecalho texto={descricao} itens={descricaoEmLista} artigo={artigoDaTela(caminho)} aoMudar={setBalaoAberto} /> : null}
              {depoisDaAjuda ? <View style={[estilos.depoisDaAjuda, { minHeight: escalar(LINHA_DO_TITULO, fatorTexto) }]}>{depoisDaAjuda}</View> : null}
            </View>
          ) : null}
          {subtitulo ? <Texto variante="suave">{subtitulo}</Texto> : null}
          {/* O aluno já vê o selo de sincronização, que diz se está sem conexão. */}
          {/* A linha segura o selo à esquerda: a pílula com ícone se centra no eixo cruzado, e numa coluna iria ao meio. */}
          {offline && usuario?.papel !== 'ALUNO' ? <View style={estilos.linhaDoSelo}><Selo texto="Sem conexão" tipo="neutro" Icone={WifiOff} /></View> : null}
        </View>
      </View>
      {/* O meio é sempre o mesmo nó (com chave): na linha, entre o título e as ações; sem espaço, depois das ações, numa
          linha só dele (`flexBasis: 100%`). Trocar de lugar move o nó e não o remonta: o seletor dos editores não pisca. */}
      {[
        ...(meio && meioNaLinha ? [pecaDoMeio] : []),
        acoes ? <View key="acoes" onLayout={meio ? medir('acoes') : undefined} style={[estilos.acoes, acoesNaLinha ? estilos.acoesNaLinha : null, setaPequena ? { marginTop: (escalar(LINHA_DO_TITULO, fatorTexto) - ALVO_TOQUE) / 2 } : null]}>{acoes}</View> : null,
        ...(meio && !meioNaLinha ? [pecaDoMeio] : []),
      ]}
    </View>
  );
  // Com a seta na trilha (editores no PC): a trilha (com a seta) numa linha só dela, em cima; embaixo, o título com as ações
  // centradas na primeira linha dele. A peça fixa vai para o fim da linha da trilha, como na ficha do aluno: numa coluna ao
  // lado do título ela tirava 52 px das ações, e em 1280 o "Publicar" descia sozinho para outra linha (22/12).
  if (setaPequena) {
    return (
      <View style={[estilos.empilhado, balaoAberto ? estilos.porCima : null]}>
        {fixo ? (
          <View style={[estilos.comFixo, estilos.trilhaComFixo]}>
            <View style={estilos.antesDoFixo}>{linhaDaTrilha}</View>
            <View style={[estilos.fixo, estilos.fixoNaTrilha]}>{fixo}</View>
          </View>
        ) : linhaDaTrilha}
        {linha}
      </View>
    );
  }
  if (!fixo) return linha;
  // A peça fixa à direita, centrada na primeira linha do título; a linha (título, meio e ações) fica com o resto da largura.
  // No PC as ações ficam nessa linha, a partir do topo: aí a peça acompanha as ações, não o título.
  const fixoComAsAcoes = !!acoes && width >= LARGURA_MENU_LATERAL;
  return (
    <View style={[estilos.comFixo, balaoAberto ? estilos.porCima : null]}>
      <View style={[estilos.antesDoFixo, balaoAberto ? estilos.porCima : null]}>{linha}</View>
      <View style={[estilos.fixo, { marginTop: fixoComAsAcoes ? 0 : (escalar(LINHA_DO_TITULO, fatorTexto) - ALVO_TOQUE) / 2 }]}>{fixo}</View>
    </View>
  );
}



/** Altura da primeira linha do título (`Texto variante="titulo"`), a mesma do `AjudaDoCabecalho`. */
const LINHA_DO_TITULO = 32;

/** Web: o texto inteiro do passo na dica do navegador, para o passo truncado. No nativo não há dica (o passo nem aparece). */
function dicaDoPasso(no: unknown, rotulo: string) {
  if (Platform.OS === 'web' && no && typeof (no as HTMLElement).setAttribute === 'function') (no as HTMLElement).setAttribute('title', rotulo);
}

const estilos = StyleSheet.create({
  cabecalho: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: espaco(1),
  },
  inicio: { flexDirection: 'row', alignItems: 'flex-start', flexShrink: 1, gap: espaco(0.5) },
  // O alvo da seta tem 44 px (moldura de 40 por dentro): a margem a centra na primeira linha do título (30 px).
  seta: { marginRight: espaco(0.5), marginTop: -7 },
  // A seta pequena abre a linha da trilha: o alvo de 44 encosta no início, e o desenho de 32 alinha com a borda do título.
  setaNaTrilha: { marginLeft: -6 },
  empilhado: { gap: espaco(0.5) },
  esquerda: { flexShrink: 1, gap: espaco(0.5) },
  porCima: { zIndex: 11 },
  linhaDoTitulo: { flexDirection: 'row', alignItems: 'flex-start' },
  titulo: { flexShrink: 1 },
  // A trilha é a primeira linha: os passos têm 44 px de alvo, mas a margem negativa evita um buraco acima do título.
  trilha: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(0.5), marginTop: -espaco(1.5) },
  passo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minWidth: 0, maxWidth: '100%' },
  // Teto do passo da trilha: nome de aluno ou de plano comprido não empurra os outros passos para outra linha.
  rotuloDoPasso: { maxWidth: 280 },
  linhaDoSelo: { flexDirection: 'row' },
  alvoPasso: { minHeight: ALVO_TOQUE, justifyContent: 'center', paddingVertical: 12 },
  link: { textDecorationLine: 'underline' },
  acoes: { flexDirection: 'row', gap: espaco(1), flexWrap: 'wrap', justifyContent: 'flex-end', maxWidth: '100%' },
  // Base de 320 que cresce: a linha só quebra quando nem 320 px de título cabem ao lado das ações (o título quebra antes).
  inicioNaLinha: { flexGrow: 1, flexBasis: 320 },
  acoesNaLinha: { marginLeft: 'auto', flexShrink: 0 },
  // O lápis segue o ⓘ: alvo de 44 na primeira linha do título, com um respiro do texto.
  aoLadoDoTitulo: { marginLeft: espaco(0.5) },
  depoisDaAjuda: { justifyContent: 'center', marginLeft: espaco(1), flexShrink: 1, minWidth: 0 },
  // Com o `meio` na linha, o título fica na largura natural (a conta garante que cabe) e o meio, centrado no vão até as ações.
  inicioAoLadoDoMeio: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  linhaNatural: { alignSelf: 'flex-start', maxWidth: '100%' },
  meioNaLinha: { flexGrow: 1, alignItems: 'center', paddingHorizontal: espaco(2) },
  // Linha própria embaixo do título e das ações (o `gap` da linha dá 8 px; a margem completa os 12 de antes).
  meioAbaixo: { flexBasis: '100%', flexDirection: 'row', marginTop: espaco(0.5) },
  meioMedido: { maxWidth: '100%' },
  comFixo: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  antesDoFixo: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  fixo: { flexShrink: 0 },
  // Sobe o mesmo que a `trilha`, para a peça ficar no centro dos passos.
  fixoNaTrilha: { marginTop: -espaco(1.5) },
  // As ações sobem 6 px para centrar no título: sem este respiro elas encostavam na peça.
  trilhaComFixo: { marginBottom: espaco(0.75) },
});
