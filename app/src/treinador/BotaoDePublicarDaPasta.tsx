import { CalendarClock, ChevronDown, Send, X, type LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode, type Ref, type RefObject } from 'react';
import { Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View, type TextInput } from 'react-native';

import { useHojeEmBrasilia } from '../aluno/useDiaDeHoje';
import { proximoItemDoMenu } from '../dominio/agendaCalendario';
import { textoDaFaixa } from '../dominio/liberacaoDePlano';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, coresDoBotaoPrincipal, espaco, fontes, LARGURA_MENU_LATERAL, misturar, RAIO, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import type { Ancora } from '../ui/Calendario';
import { CampoData } from '../ui/Campos';
import { Folha } from '../ui/Folha';
import { coresDoDesabilitado } from '../ui/desabilitado';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';

const LARGURA_DO_MENU = 240;
const LARGURA_DO_POPOVER = 340;
const FOLGA = espaco(1);
/** "Libera em 15/12" cabe sem mudar de largura de um dia para outro (o selo não empurra nada ao trocar a data). */
const LARGURA_DO_SELO = 164;

const elementoDaWeb = (no: unknown): HTMLElement | null => (typeof HTMLElement !== 'undefined' && no instanceof HTMLElement ? no : null);
/** Leva o foco a um nó (web), depois que o `Modal` que estava por cima sai do DOM. */
export const focarDepois = (no: RefObject<View | TextInput | null>, ms = 0) => {
  if (Platform.OS === 'web') setTimeout(() => elementoDaWeb(no.current)?.focus(), ms);
};

/**
 * "Publicar alterações (N) | ▾" (11/12, tarde; Menu Button da WAI-ARIA APG): a parte principal é o `Botao` de sempre e
 * publica (agora, ou na data do selo); o ▾ abre o menu "Publicar agora" e "Agendar…", colado ao botão e aberto para cima
 * quando não cabe embaixo (a barra fica no pé da folha), como o ⋯ do `MenuDoBloco`. Com o botão desabilitado (o motivo
 * aparece embaixo dele, P5) o ▾ sai: não há o que publicar de nenhum jeito.
 */
export function BotaoDividido({
  refPrincipal, refSeta, rotulo, rotuloAcessivel, agendado, primario, carregando, desabilitado, motivo, esticar, aoPublicar, aoPublicarAgora, aoAgendar,
  menu, larguraDoMenu = LARGURA_DO_MENU, rotuloDaSeta = 'Mais opções de publicação', larguraMinima,
}: {
  refPrincipal: Ref<View>;
  refSeta: RefObject<View | null>;
  rotulo: string;
  rotuloAcessivel: string;
  agendado: boolean;
  primario: boolean;
  carregando: boolean;
  /** Nada a publicar de nenhum jeito: o botão desabilitado e sem o ▾. */
  desabilitado: boolean;
  /** Por que está desabilitado, embaixo do botão (P5); sem ele, quem chama já disse ("Tudo publicado"). */
  motivo?: string;
  /** Barra estreita: o botão ocupa a linha de baixo (a parte principal estica, o ▾ fica com 44). */
  esticar: boolean;
  aoPublicar: () => void;
  aoPublicarAgora?: () => void;
  aoAgendar?: () => void;
  /**
   * Conteúdo próprio do ▾ no lugar de "Publicar agora"/"Agendar…" (o editor da pasta, 18/12: caixas por plano e "Salvar
   * rascunho de todos"); vira um diálogo, não um menu. Recebe `fechar` (com o que fazer depois).
   */
  menu?: (fechar: (depois?: () => void) => void) => ReactNode;
  larguraDoMenu?: number;
  rotuloDaSeta?: string;
  /** Editor da pasta (21/12): a largura do maior rótulo, e o ▾ fica (desabilitado) sem nada a publicar: a barra não anda. */
  larguraMinima?: number;
}) {
  const { cores, bordas } = useTema();
  const { width, height } = useWindowDimensions();
  const [ancora, setAncora] = useState<Ancora | null>(null);
  const [alturaDoMenu, setAlturaDoMenu] = useState(0);
  const itens = useRef<(View | null)[]>([]);
  const aberto = ancora !== null;
  const comSeta = !desabilitado || larguraMinima !== undefined;
  const setaParada = carregando || desabilitado;
  const principal = coresDoBotaoPrincipal(cores);

  const abrir = () => refSeta.current?.measureInWindow((x, y, w, h) => setAncora({ x, y, w, h }));
  const fechar = (depois?: () => void) => {
    setAncora(null);
    if (depois) depois();
    else focarDepois(refSeta);
  };
  // O do conteúdo próprio (`menu`): sem ler a ref no desenho; o foco volta ao ▾ pelo efeito.
  const [devolverFoco, setDevolverFoco] = useState(0);
  useEffect(() => {
    if (devolverFoco) focarDepois(refSeta);
  }, [devolverFoco, refSeta]);
  const fecharMenu = (depois?: () => void) => {
    setAncora(null);
    if (depois) depois();
    else setDevolverFoco((v) => v + 1);
  };

  useEffect(() => {
    if (!aberto || Platform.OS !== 'web') return undefined;
    const relogio = setTimeout(() => elementoDaWeb(itens.current[0])?.focus(), 0);
    // Na captura do documento: o `Pressable` do react-native-web para a propagação do teclado.
    const ouvir = (e: KeyboardEvent) => {
      const els = itens.current.map(elementoDaWeb).filter((el): el is HTMLElement => !!el);
      const destino = proximoItemDoMenu(e.key, els.indexOf(document.activeElement as HTMLElement), els.length);
      if (destino === null) return;
      e.preventDefault();
      els[destino]?.focus();
    };
    document.addEventListener('keydown', ouvir, true);
    return () => {
      clearTimeout(relogio);
      document.removeEventListener('keydown', ouvir, true);
    };
  }, [aberto]);

  const esquerda = ancora ? Math.max(FOLGA, Math.min(ancora.x + ancora.w - larguraDoMenu, width - larguraDoMenu - FOLGA)) : 0;
  const embaixo = ancora ? ancora.y + ancora.h + espaco(0.5) : 0;
  const topo = ancora && alturaDoMenu && embaixo + alturaDoMenu > height - FOLGA ? Math.max(FOLGA, ancora.y - espaco(0.5) - alturaDoMenu) : embaixo;
  // Primário: o ▾ é o mesmo botão (fio de 1 px na cor do rótulo a 35% entre os dois); secundário: o poço com contorno.
  const cinza = coresDoDesabilitado(cores);
  const corDaSeta = desabilitado ? cinza.texto : primario ? principal.texto : cores.texto;
  const fio = desabilitado ? cinza.borda : primario ? misturar(principal.fundo, principal.texto, 0.35) : cores.borda;

  return (
    <View style={[estilos.dividido, esticar && estilos.esticar]} {...({ dataSet: { colados: 'sim' } } as object)}>
      {/* Estreito, sem o ícone: "Agendar publicação (N)" cabe numa linha ao lado do selo em 390 px. */}
      <Botao ref={refPrincipal} rotulo={rotulo} rotuloAcessivel={rotuloAcessivel} tipo={primario ? 'primario' : 'secundario'} Icone={esticar ? undefined : agendado ? CalendarClock : Send}
        carregando={carregando} desabilitado={desabilitado} motivo={motivo} cheio={esticar} aoTocar={aoPublicar}
        style={[esticar && estilos.esticar, comSeta && estilos.principalColado, larguraMinima ? { minWidth: larguraMinima } : null]} />
      {comSeta ? (
        <Pressable ref={refSeta} collapsable={false} onPress={abrir} disabled={setaParada} accessibilityRole="button" accessibilityLabel={rotuloDaSeta}
          aria-haspopup={menu ? 'dialog' : 'menu'} aria-expanded={aberto} accessibilityState={{ expanded: aberto, disabled: setaParada }}
          style={(e) => [estilos.seta, {
            opacity: carregando ? 0.5 : 1,
            ...(desabilitado ? { backgroundColor: cinza.fundo, borderColor: cinza.borda } : primario
              ? { backgroundColor: sobre(e) && !carregando ? principal.fundoAoPassar : principal.fundo, borderColor: sobre(e) && !carregando ? principal.fundoAoPassar : principal.fundo }
              : { backgroundColor: cores.superficie2, borderColor: sobre(e) && !carregando ? cores.bordaCampo : cores.borda }),
          }, { borderLeftColor: fio }]}>
          <ChevronDown size={18} color={corDaSeta} strokeWidth={2} />
        </Pressable>
      ) : null}
      {ancora ? (
        <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={() => fechar()}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => fechar()} accessibilityLabel="Fechar as opções de publicação" />
          <View role={menu ? 'dialog' : 'menu'} aria-label={menu ? rotuloDaSeta : 'Opções de publicação'} accessibilityViewIsModal onLayout={(e) => setAlturaDoMenu(Math.round(e.nativeEvent.layout.height))}
            style={[estilos.menu, { width: larguraDoMenu, maxWidth: width - 2 * FOLGA, top: topo, left: esquerda, backgroundColor: cores.superficie, borderColor: cores.borda, borderWidth: bordas.bloco }]}>
            {menu ? menu(fecharMenu) : (
              <>
                <ItemDoMenu refDoItem={(no) => { itens.current[0] = no; }} Icone={Send} rotulo="Publicar agora" descricao="O aluno já vê as alterações." aoTocar={() => fechar(aoPublicarAgora)} />
                <View role="separator" style={[estilos.divisor, { backgroundColor: cores.divisor }]} />
                <ItemDoMenu refDoItem={(no) => { itens.current[1] = no; }} Icone={CalendarClock} rotulo="Agendar…" descricao="Escolha o dia em que o aluno passa a ver." aoTocar={() => fechar(aoAgendar)} />
              </>
            )}
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

function ItemDoMenu({ Icone, rotulo, descricao, aoTocar, refDoItem }: { Icone: LucideIcon; rotulo: string; descricao: string; aoTocar: () => void; refDoItem: (no: View | null) => void }) {
  const { cores } = useTema();
  return (
    <Pressable ref={refDoItem} role="menuitem" accessibilityLabel={rotulo} accessibilityHint={descricao} onPress={aoTocar}
      style={(e) => [estilos.item, sobre(e) && { backgroundColor: cores.sobre }]}>
      <Icone size={18} color={cores.texto} strokeWidth={2} aria-hidden />
      <View style={estilos.textos}>
        <Texto style={estilos.rotulo} numberOfLines={1}>{rotulo}</Texto>
        <Texto variante="pequeno">{descricao}</Texto>
      </View>
    </Pressable>
  );
}

/**
 * O selo da data escolhida, à esquerda do botão (11/12, tarde): o chip removível dos filtros aplicados (`BarraDeFiltros`),
 * na altura do botão, com largura fixa ("Libera em 15/12", com o relógio dos "Agendado para" das linhas) e o ✕; tocar
 * tira a data e volta a publicar agora. Na barra estreita só a data ("15/12", `curto`): o texto inteiro não cabe ao lado
 * do botão em 390 px. O nome diz a ação e a data inteira.
 */
export function SeloDaData({ texto, curto, aoTirar }: { texto: string; curto?: string; aoTirar: () => void }) {
  const { cores } = useTema();
  return (
    <Pressable testID="selo-da-data" accessibilityRole="button" accessibilityLabel={`Tirar a data e publicar agora: ${texto}`} onPress={aoTirar}
      style={(e) => [estilos.selo, !curto && { minWidth: LARGURA_DO_SELO }, { borderColor: cores.bordaCampo, backgroundColor: sobre(e) ? cores.superficie3 : cores.superficie2 }]}>
      {curto ? null : <CalendarClock size={16} color={cores.texto} strokeWidth={2} aria-hidden />}
      <Texto variante="pequeno" cor={cores.texto} numberOfLines={1} style={estilos.textoDoSelo}>{curto ?? texto}</Texto>
      <X size={14} color={cores.texto} strokeWidth={2.5} aria-hidden />
    </Pressable>
  );
}

/**
 * "Agendar…" (11/12, tarde): no PC um popover colado ao botão (aberto para cima, alinhado pela direita), no celular a
 * folha de baixo (o teclado não cobre o campo). O campo "Liberar em" com as regras de sempre (`erro` vem de quem usa:
 * `erroDoCampo` ou o 422), a linha do que acontece e "Agendar publicação (N)", que só fixa a data na barra: quem publica é
 * o botão principal, que passa a dizer o mesmo. Esc, tocar fora ou o X da folha fecham sem mudar nada.
 */
export function AgendarPublicacao({ ancora, valor, aoMudar, erro, refData, rotulo, rotuloAcessivel, primario, aoConfirmar, aoFechar }: {
  /** `null` = no celular (folha). */
  ancora: Ancora | null;
  valor: string;
  aoMudar: (texto: string) => void;
  erro: string | null;
  refData: RefObject<TextInput | null>;
  rotulo: string;
  rotuloAcessivel: string;
  primario: boolean;
  aoConfirmar: () => void;
  aoFechar: () => void;
}) {
  const { cores, bordas } = useTema();
  const { width, height } = useWindowDimensions();
  const hoje = useHojeEmBrasilia();
  const [altura, setAltura] = useState(0);
  // O campo já abre focado; o `autoFocus` sozinho perde para o foco que o `Modal` põe no painel ao abrir.
  useEffect(() => {
    focarDepois(refData, 30);
  }, [refData]);
  const corpo = (
    <>
      <CampoData ref={refData} rotulo="Liberar em" valor={valor} erro={erro} aoMudar={aoMudar} />
      {/* Com erro, a mensagem do campo já diz a faixa: a ajuda não se repete (a regra da `EscolhaDaLiberacaoDoPlano`). */}
      <Texto variante="pequeno">{erro ? 'Até lá, o aluno continua com o que já via.' : `${textoDaFaixa(hoje)} Até lá, o aluno continua com o que já via.`}</Texto>
    </>
  );
  const botao = <Botao rotulo={rotulo} rotuloAcessivel={rotuloAcessivel} tipo={primario ? 'primario' : 'secundario'} Icone={CalendarClock} aoTocar={aoConfirmar} />;
  if (!ancora || width < LARGURA_MENU_LATERAL) {
    return <Folha visivel titulo="Agendar publicação" aoFechar={aoFechar} rodape={botao}>{corpo}</Folha>;
  }
  const largura = Math.min(LARGURA_DO_POPOVER, width - 2 * FOLGA);
  const esquerda = Math.max(FOLGA, Math.min(ancora.x + ancora.w - largura, width - largura - FOLGA));
  const acima = ancora.y - espaco(1) - altura;
  const topo = altura && acima < FOLGA ? Math.min(ancora.y + ancora.h + espaco(1), height - altura - FOLGA) : acima;
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={aoFechar}>
      <Pressable style={StyleSheet.absoluteFill} onPress={aoFechar} accessibilityLabel="Fechar sem agendar" />
      <View role="dialog" aria-label="Agendar publicação" accessibilityViewIsModal onLayout={(e) => setAltura(Math.round(e.nativeEvent.layout.height))}
        style={[estilos.popover, { top: topo, left: esquerda, width: largura, opacity: altura ? 1 : 0, backgroundColor: cores.superficie, borderColor: cores.borda, borderWidth: bordas.bloco }]}>
        <Texto variante="bloco">Agendar publicação</Texto>
        {corpo}
        <View style={estilos.acoesDoPopover}>{botao}</View>
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  dividido: { flexDirection: 'row', alignItems: 'flex-start' },
  esticar: { flexGrow: 1, flexShrink: 1 },
  // Os dois lados se encostam: a parte principal perde os cantos da direita e o ▾ os da esquerda.
  principalColado: { borderTopRightRadius: 0, borderBottomRightRadius: 0 },
  seta: {
    width: ALVO_TOQUE, minHeight: ALVO_TOQUE, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderLeftWidth: 1,
    borderTopRightRadius: RAIO_CONTROLE, borderBottomRightRadius: RAIO_CONTROLE,
  },
  menu: { position: 'absolute', width: LARGURA_DO_MENU, borderRadius: RAIO, paddingVertical: espaco(0.5), overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE + espaco(1), paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.5) },
  textos: { flexShrink: 1, gap: 2 },
  rotulo: { fontFamily: fontes.semi },
  divisor: { height: 1, marginHorizontal: espaco(1.5) },
  selo: {
    minHeight: ALVO_TOQUE, flexShrink: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(0.75),
    paddingHorizontal: espaco(1.25), borderWidth: 1, borderRadius: RAIO_CONTROLE,
  },
  textoDoSelo: { fontFamily: fontes.medio },
  popover: { position: 'absolute', borderRadius: RAIO, padding: espaco(2), gap: espaco(1.5) },
  acoesDoPopover: { flexDirection: 'row', justifyContent: 'flex-end' },
});
