import { ChevronDown, ChevronsDownUp, ChevronsUpDown, ChevronUp, type LucideIcon } from 'lucide-react-native';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { compactarChips } from '../../dominio/chipsCompactos';
import { colunasDoPrescrito } from '../../dominio/prescritoDaAtualizacao';
import { deslocamentoParaVer } from '../../dominio/rolagemHorizontal';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Divisor } from '../../ui/Divisor';
import { elementoDaWeb, FaixaRolavel, FOLGA_DA_FAIXA } from '../../ui/FaixaRolavel';
import { IconeBotao } from '../../ui/IconeBotao';
import { sobre } from '../../ui/sobre';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';
import { CartoesDoFormulario, type CartaoDoFormulario } from '../marca/CartoesDoFormulario';
import { ChipDaSessao } from '../treino/ChipDaSessao';

/**
 * Os blocos do "Prescrição no envio" (ajustes de 11/12 em `docs/planos/prescricao-no-envio-10-12.md`): cada dia do treino,
 * cada refeição e cada momento dos suplementos é um bloco (poço `superficie2`, contorno `divisor`, cantos de controle) com
 * o cabeçalho numa faixa `superficie3`. Dias e refeições abrem e fecham (nascem abertos, D5) e têm atalhos no topo da aba,
 * numa `FaixaRolavel`, com o ícone de recolher/expandir todos na mesma linha. Os blocos ficam lado a lado em colunas
 * independentes desde 22/12 (`BlocosEmColunas`).
 */

/**
 * Os blocos em colunas (22/12, `docs/planos/prescricao-no-envio-22-12.md`), pelo mecanismo das telas da consultoria
 * (`CartoesDoFormulario`: vão fixo, coluna decidida pelo `peso`, altura pelo conteúdo). `umaColuna`: "Ver ao lado".
 */
export function BlocosEmColunas({ cartoes, umaColuna }: { cartoes: readonly CartaoDoFormulario[]; umaColuna?: boolean }) {
  const { largura, aoMedir } = useFaixaDeLargura();
  return (
    <View onLayout={aoMedir}>
      <CartoesDoFormulario colunas={umaColuna ? 1 : colunasDoPrescrito(largura, cartoes.length)} vao={espaco(1.5)} cartoes={cartoes} />
    </View>
  );
}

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
  // A primeira que rola de fato (caixa com `overflow: auto` que cresce com o conteúdo não rola e fica de fora).
  const alvo = caixaQueRola(el);
  if (!alvo) return;
  const topo = alvo === document.scrollingElement ? 0 : alvo.getBoundingClientRect().top;
  // O do DOM: o `ScrollView` do react-native-web troca o `scrollTo` do nó pelo dele ({ x, y }), que leria `top` como 0.
  const rolarNoDom: (opcoes: ScrollToOptions) => void = Element.prototype.scrollTo;
  rolarNoDom.call(alvo, { top: Math.max(0, alvo.scrollTop + el.getBoundingClientRect().top - topo - margem), behavior: suave ? 'smooth' : 'auto' });
  el.querySelector<HTMLElement>('[role="button"], button')?.focus({ preventScroll: true });
}

export interface AtalhoDoBloco {
  chave: string;
  /** "Seg", "R1": abre o nome acessível ("Seg, ir para Segunda · Inferiores"). */
  rotulo: string;
  /** O nome inteiro, na dica e no nome acessível ("Segunda · Inferiores"). */
  titulo: string;
  /** O que o chip mostra (o mesmo das abas de sessão do editor): ícone, apoio (dia, horário), nome e a caixinha. */
  Icone: LucideIcon;
  apoio?: string | null;
  nome: string;
  contagem?: string | number | null;
  /** Bloco que abre e fecha (o momento dos suplementos não abre). */
  recolhivel: boolean;
  /**
   * O nome do chip compacto ("Qui", "A"), quando os completos não cabem na faixa: sem o apoio, com o ícone e a contagem.
   * Só compacta se todos os atalhos o têm (os dias do treino; refeições e momentos, não).
   */
  nomeCompacto?: string;
}

/** "Recolher todos" (dias) ou "Recolher todas" (refeições), e o nome acessível com o que recolhe. */
export interface TextosDoRecolher { genero: 'o' | 'a'; oQue: string }

/**
 * O bloco à vista: o de topo mais baixo entre os que passaram da `linha` (a base do topo grudado), ou o primeiro; lado a
 * lado com o mesmo topo, o da esquerda. No fim da rolagem (`noFim`), contam também os que ainda aparecem abaixo da linha: os
 * últimos blocos (Domingo, Ceia) não chegam a ela. O escolhido
 * pelo clique vale enquanto a rolagem o leva até a vista e enquanto ele está nela (a rolagem suave passa pelos do meio).
 */
export function blocoAVista(topos: { chave: string; topo: number; base: number }[], linha: number, alturaDaJanela: number,
  escolhido: { chave: string; viu: boolean } | null, noFim = false): { ativo: string | null; escolhido: { chave: string; viu: boolean } | null } {
  const visivel = (t: { topo: number; base: number }) => t.base > linha && t.topo < alturaDaJanela;
  if (escolhido) {
    const b = topos.find((t) => t.chave === escolhido.chave);
    const ve = !!b && visivel(b);
    if (ve || (b && !escolhido.viu)) return { ativo: escolhido.chave, escolhido: { chave: escolhido.chave, viu: escolhido.viu || ve } };
  }
  let ativo: { chave: string; topo: number } | null = null;
  for (const t of topos) if ((t.topo <= linha + 1 || (noFim && visivel(t))) && (!ativo || t.topo > ativo.topo)) ativo = t;
  return { ativo: ativo?.chave ?? topos[0]?.chave ?? null, escolhido: null };
}

/** A primeira caixa que rola de fato acima do nó (o painel, quando rola por dentro), senão a página. */
function caixaQueRola(el: HTMLElement): Element | null {
  let caixa = el.parentElement;
  while (caixa && !(/(auto|scroll)/.test(getComputedStyle(caixa).overflowY) && caixa.scrollHeight > caixa.clientHeight)) caixa = caixa.parentElement;
  return caixa ?? document.scrollingElement;
}

/**
 * Atalhos dos blocos (`docs/planos/chips-prescricao-no-envio.md`): o mesmo chip das abas de sessão do editor de treino
 * (`ChipDaSessao`), numa `FaixaRolavel` (parada quando cabem), com o chip do bloco à vista destacado (acompanha a rolagem
 * e entra na vista da faixa). Encostado à direita na mesma linha, fora da faixa e depois de um fio vertical, o ícone de
 * "Expandir todos" (algum bloco fechado) ou "Recolher todos" (todos abertos), com o texto na dica e no nome acessível.
 * O atalho abre o bloco fechado e rola até ele.
 */
export function AtalhosDosBlocos({ atalhos, estado, margem, rotuloDoGrupo, recolher }: {
  atalhos: AtalhoDoBloco[]; estado: BlocosRecolhiveis; margem: number; rotuloDoGrupo: string; recolher?: TextosDoRecolher;
}) {
  const { cores, fatorTexto } = useTema();
  const reduzido = useMovimentoReduzido();
  const [ativo, setAtivo] = useState<string | null>(null);
  const escolhido = useRef<{ chave: string; viu: boolean } | null>(null);
  const linhaRef = useRef<View>(null);
  const rolagem = useRef<ScrollView>(null);
  const temBlocos = !!recolher && atalhos.some((a) => a.recolhivel);
  const comAtalhos = atalhos.length > 1 && Platform.OS === 'web';
  const { no } = estado;
  const chaves = atalhos.map((a) => a.chave).join('\n');
  // Compacto: a largura dos chips completos (medida só enquanto eles estão na tela, pela assinatura do que mostram e do
  // tamanho do texto) contra a da faixa. Mudou o conteúdo, mede de novo.
  const podeCompactar = atalhos.every((a) => a.nomeCompacto);
  const assinatura = JSON.stringify([fatorTexto, atalhos.map((a) => [a.chave, a.apoio, a.nome, a.contagem])]);
  const [larguraCompleta, setLarguraCompleta] = useState<{ assinatura: string; largura: number } | null>(null);
  const [larguraDaFaixa, setLarguraDaFaixa] = useState<number | null>(null);
  const compacto = podeCompactar && compactarChips(larguraCompleta?.assinatura === assinatura ? larguraCompleta.largura : null, larguraDaFaixa);

  // O destaque acompanha a rolagem (da página ou do painel: a escuta é no documento, na captura).
  useEffect(() => {
    if (!comAtalhos) return;
    let quadro = 0;
    const medir = () => {
      quadro = 0;
      const linha = Math.max(elementoDaWeb(linhaRef.current)?.getBoundingClientRect().bottom ?? 0, margem) + espaco(1);
      const nos = chaves.split('\n').map((chave) => [chave, elementoDaWeb(no(chave))] as const);
      const topos = nos.flatMap(([chave, el]) => {
        const r = el?.getBoundingClientRect();
        return r ? [{ chave, topo: r.top, base: r.bottom }] : [];
      });
      const primeiro = nos.find(([, el]) => el)?.[1];
      const caixa = primeiro ? caixaQueRola(primeiro) : null;
      const noFim = !!caixa && caixa.scrollTop > 0 && caixa.scrollTop + caixa.clientHeight >= caixa.scrollHeight - 2;
      const r = blocoAVista(topos, linha, window.innerHeight, escolhido.current, noFim);
      escolhido.current = r.escolhido;
      setAtivo(r.ativo);
    };
    const pedir = () => { if (!quadro) quadro = requestAnimationFrame(medir); };
    document.addEventListener('scroll', pedir, { capture: true, passive: true });
    window.addEventListener('resize', pedir);
    pedir();
    return () => {
      cancelAnimationFrame(quadro);
      document.removeEventListener('scroll', pedir, { capture: true });
      window.removeEventListener('resize', pedir);
    };
  }, [comAtalhos, chaves, margem, no]);

  // O chip destacado entra na vista da faixa (sem mexer no resto da página).
  useEffect(() => {
    const faixa = elementoDaWeb(rolagem.current?.getScrollableNode?.());
    const chip = faixa?.querySelector<HTMLElement>('[aria-current]');
    if (!faixa || !chip) return;
    const [c, f] = [chip.getBoundingClientRect(), faixa.getBoundingClientRect()];
    const destino = deslocamentoParaVer({ x: c.left - f.left + faixa.scrollLeft, largura: c.width }, { x: faixa.scrollLeft, largura: faixa.clientWidth }, FOLGA_DA_FAIXA, faixa.scrollWidth);
    if (destino !== null) faixa.scrollLeft = destino;
  }, [ativo, compacto]);

  if (!comAtalhos && !temBlocos) return null;
  const irPara = (a: AtalhoDoBloco) => {
    escolhido.current = { chave: a.chave, viu: false };
    setAtivo(a.chave);
    estado.abrir(a.chave);
    // O bloco fechado abre antes de rolar: espera o desenho do conteúdo para a conta da posição valer.
    requestAnimationFrame(() => rolarAteOBloco(estado.no(a.chave), margem, !reduzido));
  };
  const acao = `${estado.todosAbertos ? 'Recolher' : 'Expandir'} tod${recolher?.genero ?? 'o'}s`;
  const destacado = ativo ?? atalhos[0]?.chave;
  return (
    <View ref={linhaRef} style={estilos.linha}>
      {comAtalhos ? (
        <FaixaRolavel ref={rolagem} setasDoTeclado style={estilos.faixa} estiloDaRolagem={estilos.rolagem} contentContainerStyle={estilos.conteudoDaRolagem}
          onLayout={podeCompactar ? (e) => setLarguraDaFaixa(e.nativeEvent.layout.width - 2 * ANEL) : undefined}>
          <View role="group" aria-label={rotuloDoGrupo} style={estilos.atalhos}
            onLayout={podeCompactar && !compacto ? (e) => setLarguraCompleta({ assinatura, largura: e.nativeEvent.layout.width }) : undefined}>
            {atalhos.map((a) => (
              <ChipDaSessao key={a.chave} papel="button" Icone={a.Icone} apoio={compacto ? null : a.apoio} nome={compacto ? a.nomeCompacto ?? a.nome : a.nome}
                contagem={a.contagem}
                ativo={a.chave === destacado} dica={a.titulo} aoTocar={() => irPara(a)}
                rotuloAcessivel={a.rotulo === a.titulo ? `Ir para ${a.titulo}` : `${a.rotulo}, ir para ${a.titulo}`} />
            ))}
          </View>
        </FaixaRolavel>
      ) : <View style={estilos.faixa} />}
      {temBlocos && recolher ? (
        <View testID="recolher-todos" ref={(n) => elementoDaWeb(n)?.setAttribute('title', acao)} style={estilos.recolher}>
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
  // O vão das abas de sessão do editor (`FaixaDeChips`).
  atalhos: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  // O fio separa o ícone dos atalhos (não é mais um atalho) e encosta no alvo de 44 dele (o desenho tem 12 px de folga
  // dentro). O ícone fica fora da faixa que rola.
  fio: { width: 1, height: espaco(3) },
  recolher: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  // Sem `overflow: hidden` (cortaria o anel de foco do cabeçalho): a faixa tem os cantos de dentro.
  bloco: { borderRadius: RAIO_CONTROLE },
  cantosDeCima: { borderTopLeftRadius: RAIO_CONTROLE - 1, borderTopRightRadius: RAIO_CONTROLE - 1 },
  cantosTodos: { borderRadius: RAIO_CONTROLE - 1 },
  faixaDoCabecalho: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.75) },
  conteudoDoCabecalho: { flex: 1, minWidth: 0 },
});
