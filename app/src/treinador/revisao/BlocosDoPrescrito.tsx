import { ChevronDown, ChevronsDownUp, ChevronsUpDown, ChevronUp } from 'lucide-react-native';
import { type ReactNode, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Divisor } from '../../ui/Divisor';
import { elementoDaWeb, FaixaRolavel } from '../../ui/FaixaRolavel';
import { IconeBotao } from '../../ui/IconeBotao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';

/**
 * Os blocos do "Prescrição no envio" (ajustes de 11/12 em `docs/planos/prescricao-no-envio-10-12.md`): cada dia do treino,
 * cada refeição e cada momento dos suplementos é um bloco (poço `superficie2`, contorno `divisor`, cantos de controle) com
 * o cabeçalho numa faixa `superficie3`. Dias e refeições abrem e fecham (nascem abertos, D5) e têm atalhos no topo da aba,
 * numa `FaixaRolavel`, com o ícone de recolher/expandir todos na mesma linha.
 */

export interface BlocosRecolhiveis {
  fechados: ReadonlySet<string>;
  alternar: (chave: string) => void;
  abrir: (chave: string) => void;
  todosAbertos: boolean;
  alternarTodos: () => void;
  /** O nó de cada bloco, para o atalho rolar até ele. */
  registrar: (chave: string, no: View | null) => void;
  no: (chave: string) => View | null;
}

/** Blocos fechados por versão: trocar de versão (ou de atualização, pelo "Próxima") volta a abrir todos. */
export function useBlocosRecolhiveis(chaves: readonly string[], chaveDaVersao: string): BlocosRecolhiveis {
  const [estado, setEstado] = useState<{ versao: string; fechados: ReadonlySet<string> }>({ versao: chaveDaVersao, fechados: new Set() });
  const fechados = estado.versao === chaveDaVersao ? estado.fechados : new Set<string>();
  const nos = useRef(new Map<string, View>());
  const definir = (novo: Set<string>) => setEstado({ versao: chaveDaVersao, fechados: novo });
  const todosAbertos = chaves.every((c) => !fechados.has(c));
  return {
    fechados,
    todosAbertos,
    alternar: (chave) => {
      const novo = new Set(fechados);
      if (novo.has(chave)) novo.delete(chave);
      else novo.add(chave);
      definir(novo);
    },
    abrir: (chave) => {
      if (!fechados.has(chave)) return;
      const novo = new Set(fechados);
      novo.delete(chave);
      definir(novo);
    },
    alternarTodos: () => definir(todosAbertos ? new Set(chaves) : new Set()),
    registrar: (chave, no) => {
      if (no) nos.current.set(chave, no);
      else nos.current.delete(chave);
    },
    no: (chave) => nos.current.get(chave) ?? null,
  };
}

/**
 * Rola a primeira caixa com rolagem acima do bloco (o painel, quando rola por dentro; senão a página) até ele ficar logo
 * abaixo de `margem` (o topo grudado do painel ou a barra do app), e leva o foco ao cabeçalho dele sem rolar de novo.
 * Na mão, e não com `scrollIntoView`: este rolaria também o apoio e a página inteira para alinhar o bloco ao topo deles.
 * shortcut: só na web (a revisão do treinador é web); no celular o atalho não rola — usar o ScrollView da `Tela` se a revisão for para o app.
 */
function rolarAteOBloco(no: unknown, margem: number, suave: boolean) {
  const el = elementoDaWeb(no);
  if (!el) return;
  let caixa = el.parentElement;
  // A primeira que rola de fato (caixa com `overflow: auto` que cresce com o conteúdo não rola e fica de fora).
  while (caixa && !(/(auto|scroll)/.test(getComputedStyle(caixa).overflowY) && caixa.scrollHeight > caixa.clientHeight)) caixa = caixa.parentElement;
  const alvo = caixa ?? document.scrollingElement;
  if (!alvo) return;
  const topo = caixa ? caixa.getBoundingClientRect().top : 0;
  // O do DOM: o `ScrollView` do react-native-web troca o `scrollTo` do nó pelo dele ({ x, y }), que leria `top` como 0.
  const rolarNoDom: (opcoes: ScrollToOptions) => void = Element.prototype.scrollTo;
  rolarNoDom.call(alvo, { top: Math.max(0, alvo.scrollTop + el.getBoundingClientRect().top - topo - margem), behavior: suave ? 'smooth' : 'auto' });
  el.querySelector<HTMLElement>('[role="button"], button')?.focus({ preventScroll: true });
}

export interface AtalhoDoBloco {
  chave: string;
  /** "Seg", "R1". */
  rotulo: string;
  /** O nome inteiro, na dica e no nome acessível ("Segunda · Inferiores"). */
  titulo: string;
  /** Dia de folga: apagado (texto secundário), mas leva até a linha dele. */
  apagado?: boolean;
  /** Bloco que abre e fecha (a folga não abre). */
  recolhivel: boolean;
}

/** "Recolher todos" (dias) ou "Recolher todas" (refeições), e o nome acessível com o que recolhe. */
export interface TextosDoRecolher { genero: 'o' | 'a'; oQue: string }

/**
 * Atalhos dos blocos ("Seg Ter … Dom"; "R1 R2 R3") numa `FaixaRolavel` (parada quando cabem) e, encostado à direita na
 * mesma linha, fora da faixa e depois de um fio vertical, o ícone de "Expandir todos" (algum bloco fechado) ou "Recolher
 * todos" (todos abertos), com o texto na dica e no nome acessível (ajuste de 11/12: o botão de texto roubava os atalhos).
 * O atalho abre o bloco fechado e rola até ele.
 */
export function AtalhosDosBlocos({ atalhos, estado, margem, rotuloDoGrupo, recolher }: {
  atalhos: AtalhoDoBloco[]; estado: BlocosRecolhiveis; margem: number; rotuloDoGrupo: string; recolher: TextosDoRecolher;
}) {
  const { cores } = useTema();
  const reduzido = useMovimentoReduzido();
  const temBlocos = atalhos.some((a) => a.recolhivel);
  const comAtalhos = atalhos.length > 1 && Platform.OS === 'web';
  if (!comAtalhos && !temBlocos) return null;
  const irPara = (a: AtalhoDoBloco) => {
    estado.abrir(a.chave);
    // O bloco fechado abre antes de rolar: espera o desenho do conteúdo para a conta da posição valer.
    requestAnimationFrame(() => rolarAteOBloco(estado.no(a.chave), margem, !reduzido));
  };
  const acao = `${estado.todosAbertos ? 'Recolher' : 'Expandir'} tod${recolher.genero}s`;
  return (
    <View style={estilos.linha}>
      {comAtalhos ? (
        <FaixaRolavel setasDoTeclado style={estilos.faixa} estiloDaRolagem={estilos.rolagem} contentContainerStyle={estilos.conteudoDaRolagem}>
          <View role="group" aria-label={rotuloDoGrupo} style={estilos.atalhos}>
            {atalhos.map((a) => (
              <Pressable key={a.chave} accessibilityRole="button" accessibilityLabel={a.rotulo === a.titulo ? `Ir para ${a.titulo}` : `${a.rotulo}, ir para ${a.titulo}`}
                ref={(no) => elementoDaWeb(no)?.setAttribute('title', a.titulo)} onPress={() => irPara(a)}
                style={(e) => [estilos.atalho, { backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
                <Texto numberOfLines={1} style={[estilos.textoDoAtalho, { color: a.apagado ? cores.textoSuave : cores.texto }]}>{a.rotulo}</Texto>
              </Pressable>
            ))}
          </View>
        </FaixaRolavel>
      ) : <View style={estilos.faixa} />}
      {temBlocos ? (
        <View testID="recolher-todos" ref={(no) => elementoDaWeb(no)?.setAttribute('title', acao)} style={estilos.recolher}>
          {comAtalhos ? <Divisor style={estilos.fio} /> : null}
          <IconeBotao Icone={estado.todosAbertos ? ChevronsDownUp : ChevronsUpDown} rotulo={`${acao} ${recolher.genero}s ${recolher.oQue}`}
            cor={cores.textoSuave} aoTocar={estado.alternarTodos} />
        </View>
      ) : null}
    </View>
  );
}

/** O poço de um bloco; `registrar` guarda o nó para o atalho rolar até ele. */
export function Bloco({ children, registrar, style }: { children: ReactNode; registrar?: (no: View | null) => void; style?: StyleProp<ViewStyle> }) {
  const { cores, bordas } = useTema();
  return (
    <View ref={registrar} collapsable={false}
      style={[estilos.bloco, { backgroundColor: cores.superficie2, borderColor: cores.divisor, borderWidth: bordas.bloco }, style]}>
      {children}
    </View>
  );
}

/**
 * A faixa do cabeçalho que abre e fecha o bloco: um título de nível 3 com o botão dentro (padrão "Accordion" da APG),
 * `aria-expanded` e `aria-controls` no corpo aberto. `conteudo` é o que vai na faixa, antes da seta.
 */
export function CabecalhoQueRecolhe({ aberto, aoAlternar, rotuloAcessivel, idDoCorpo, estiloDoTitulo, children }: {
  aberto: boolean; aoAlternar: () => void; rotuloAcessivel: string; idDoCorpo: string; estiloDoTitulo?: ViewStyle; children: ReactNode;
}) {
  const { cores } = useTema();
  const Seta = aberto ? ChevronUp : ChevronDown;
  return (
    <View role="heading" aria-level={3}>
      <Pressable accessibilityRole="button" accessibilityLabel={rotuloAcessivel} accessibilityState={{ expanded: aberto }} aria-expanded={aberto}
        {...(Platform.OS === 'web' && aberto ? ({ 'aria-controls': idDoCorpo } as object) : null)}
        onPress={aoAlternar}
        style={(e) => [estilos.faixaDoCabecalho, estiloDoTitulo, aberto ? [estilos.cantosDeCima, { borderBottomWidth: 1, borderBottomColor: cores.divisor }] : estilos.cantosTodos,
          { backgroundColor: sobre(e) ? cores.sobre : cores.superficie3 }]}>
        <View style={estilos.conteudoDoCabecalho}>{children}</View>
        <Seta size={18} color={cores.textoSuave} strokeWidth={2} />
      </Pressable>
    </View>
  );
}

/** A faixa do cabeçalho de um bloco que não recolhe (momento dos suplementos): só o título de nível 3. */
export function CabecalhoFixo({ children }: { children: ReactNode }) {
  const { cores } = useTema();
  return (
    <View role="heading" aria-level={3} style={[estilos.faixaDoCabecalho, estilos.cantosDeCima, { backgroundColor: cores.superficie3, borderBottomWidth: 1, borderBottomColor: cores.divisor }]}>
      {children}
    </View>
  );
}

/** Título da faixa do cabeçalho (nome do dia, da refeição ou do momento). */
export const estiloDoTituloDoBloco = { fontFamily: fontes.semi, fontSize: 15, lineHeight: 21 } as const;

const ANEL = 4;

const estilos = StyleSheet.create({
  // Vão de `ANEL`: a rolagem passa 4 px da faixa (o anel de foco do último atalho) e encosta no fio.
  linha: { flexDirection: 'row', alignItems: 'center', gap: ANEL },
  faixa: { flex: 1, minWidth: 0 },
  // A rolagem corta o anel de foco (2 px + 2 px de folga, global.css): a folga entra no conteúdo e sai na margem.
  rolagem: { margin: -ANEL },
  conteudoDaRolagem: { padding: ANEL },
  atalhos: { flexDirection: 'row' },
  // Alvo de 44 × 44; hover no `sobre`, foco no anel do app.
  atalho: { minWidth: ALVO_TOQUE, minHeight: ALVO_TOQUE, paddingHorizontal: espaco(0.75), alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  textoDoAtalho: { fontFamily: fontes.semi, fontSize: 13, lineHeight: 18 },
  // O fio separa o ícone dos atalhos (não é mais um atalho) e encosta no alvo de 44 dele (o desenho tem 12 px de folga
  // dentro): sete atalhos de 44 + fio + ícone cabem nos 358 do conteúdo do apoio de 400. O ícone fica fora da faixa que rola.
  fio: { width: 1, height: espaco(3) },
  recolher: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  // Sem `overflow: hidden` (cortaria o anel de foco do cabeçalho): a faixa tem os cantos de dentro.
  bloco: { borderRadius: RAIO_CONTROLE },
  cantosDeCima: { borderTopLeftRadius: RAIO_CONTROLE - 1, borderTopRightRadius: RAIO_CONTROLE - 1 },
  cantosTodos: { borderRadius: RAIO_CONTROLE - 1 },
  faixaDoCabecalho: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.75) },
  conteudoDoCabecalho: { flex: 1, minWidth: 0 },
});
