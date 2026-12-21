import { Link, router, usePathname, type Href } from 'expo-router';
import { Info } from 'lucide-react-native';
import { useEffect, useId, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type PointerEvent } from 'react-native';

import { deixarParaONavegador, type CliqueDoNavegador } from '../dominio/cliqueDeLink';
import { mesmaTela } from '../dominio/mesmaTela';
import { escalar } from '../dominio/preferencias';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE } from '../tema/tokens';
import { BalaoAncorado, elementoDaWeb, foraDe } from './Balao';
import { useSaidaGuardada } from './GuardaDeSaida';
import { ListaComIcones, type ItemComIcone } from './ListaComIcones';
import { sobre } from './sobre';
import { useTabEntreGatilhoEBalao } from './tabDoBalao';
import { Texto } from './Texto';

/** O nome do botão e do balão. */
const ROTULO = 'Sobre esta tela';
const LARGURA_DO_BALAO = 320;
/** Mouse: um instante antes de abrir (passar por cima a caminho de outro lugar não pisca o balão) e antes de fechar (o vão até o balão). */
const ABRIR_APOS = 250;
const FECHAR_APOS = 200;
/** Altura de linha do título do cabeçalho (`tipografia.titulo`): o alvo de 44 px se centra nela, sem crescer a linha. */
const LINHA_DO_TITULO = 32;

/** Quem abriu: o mouse fecha ao sair, o teclado ao perder o foco; o toque (e o clique) só fecha com outro toque, fora ou Esc. */
type Origem = 'mouse' | 'teclado' | 'toque';

/**
 * O ⓘ "Sobre esta tela" logo depois do título do cabeçalho: guarda a descrição da tela, que sai da tela (pedido de 25/11).
 * Abre com o mouse em cima (com um instante de espera), no foco do teclado (`:focus-visible`; o foco do clique não) e no
 * toque ou clique (alterna). Esc, tocar fora, o mouse sair (só o que o mouse abriu) e o foco sair (o que o teclado ou o
 * toque abriu) fecham; o Esc devolve o foco ao ⓘ. O mouse pode entrar no balão (WCAG 1.4.13) e o Tab passa do ⓘ ao
 * "Saiba mais" (e dele ao que vem depois do ⓘ). Sem animação (as caixas ancoradas do app abrem sem ela), então o "Reduzir
 * movimento" já vale. A descrição é a descrição acessível do ⓘ (`aria-describedby` na web, `accessibilityHint` no
 * celular); o texto do balão fica fora da leitura para não ser lido duas vezes.
 * O balão (15/12) mora num portal fora do modal e do cartão (`ui/Balao`), inteiro na janela pela regra
 * `dominio/lugarDoBalao` (vira de lado e desliza), e só é montado aberto (fechado, um `role=dialog` oculto no DOM
 * confundia quem procura diálogo aberto); a descrição do `aria-describedby` fica num nó oculto à parte, sempre montado.
 * Como o portal fica longe do ⓘ no DOM, o Tab do ⓘ ao "Saiba mais" e de volta é refeito (`ui/tabDoBalao`). No celular, o
 * portal é um `Modal` transparente; tocar fora fecha.
 */
export function AjudaDoCabecalho({ texto, itens, artigo, aoMudar }: {
  texto: string;
  /** Regras curtas com ícone embaixo do texto (o padrão "Quem recebe e por onde"; Sem registro, 15/12). */
  itens?: readonly ItemComIcone[];
  artigo: Href | null;
  /** Avisa quem desenha o cabeçalho que o balão abriu ou fechou (ele sobe por cima da barra grudada dos editores). */
  aoMudar?: (aberto: boolean) => void;
}) {
  const { cores, bordas, fatorTexto } = useTema();
  const web = Platform.OS === 'web';
  const idDoBalao = useId();
  const idDoTexto = useId();
  const [origem, setOrigem] = useState<Origem | null>(null);
  const envolve = useRef<View>(null);
  const botao = useRef<View>(null);
  const balao = useRef<View>(null);
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  // O Esc devolve o foco ao ⓘ: esse foco (visível, depois de uma tecla) não pode reabrir o balão.
  const devolvendo = useRef(false);
  const aberto = origem !== null;

  const limparRelogio = () => {
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = null;
  };
  useEffect(() => limparRelogio, []);

  const abrir = (quem: Origem) => {
    limparRelogio();
    setOrigem(quem);
    aoMudar?.(true);
  };
  const fechar = (devolverFoco = false) => {
    limparRelogio();
    setOrigem(null);
    aoMudar?.(false);
    if (!devolverFoco) return;
    devolvendo.current = true;
    botao.current?.focus();
    devolvendo.current = false;
  };

  // Esc: segura o `keydown` e fecha no `keyup`, antes do ouvinte do `Modal` (bolha no `document`), que fecharia a folha por baixo.
  useEffect(() => {
    if (!web || !aberto) return undefined;
    const segurar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === 'keyup') fechar(origem !== 'mouse');
    };
    document.addEventListener('keydown', segurar, true);
    document.addEventListener('keyup', segurar, true);
    return () => {
      document.removeEventListener('keydown', segurar, true);
      document.removeEventListener('keyup', segurar, true);
    };
  });
  // Clique fora do ⓘ e do balão (que moram em lugares diferentes do DOM) fecha.
  useEffect(() => {
    if (!web || !aberto) return undefined;
    const fora = (e: MouseEvent) => { if (foraDe(e.target, envolve.current, balao.current)) fechar(); };
    document.addEventListener('mousedown', fora);
    return () => document.removeEventListener('mousedown', fora);
  });
  useTabEntreGatilhoEBalao(web && aberto, botao, balao, () => fechar());

  const conteudo = (
    <>
      <View aria-hidden={web} importantForAccessibility={web ? 'no-hide-descendants' : 'auto'} style={itens?.length ? estilos.comItens : undefined}>
        <Texto>{texto}</Texto>
        {itens?.length ? <ListaComIcones itens={itens} compacta /> : null}
      </View>
      {artigo ? <SaibaMais href={artigo} aoTocar={() => fechar()} /> : null}
    </>
  );
  const caixa = { backgroundColor: cores.superficie2, borderColor: cores.divisor, borderWidth: bordas.bloco };

  // O alvo de 44 px centrado na primeira linha do título, com margens negativas: o cabeçalho não fica mais alto.
  const meio = (escalar(LINHA_DO_TITULO, fatorTexto) - ALVO_TOQUE) / 2;
  const entrar = (e: PointerEvent) => {
    if (e.nativeEvent.pointerType !== 'mouse') return;
    limparRelogio();
    if (!origem) relogio.current = setTimeout(() => abrir('mouse'), ABRIR_APOS);
  };
  const sair = (e: PointerEvent) => {
    if (e.nativeEvent.pointerType !== 'mouse') return;
    limparRelogio();
    if (origem === 'mouse') relogio.current = setTimeout(() => fechar(), FECHAR_APOS);
  };
  // O foco que sai do ⓘ para o "Saiba mais" fica: só fecha quando vai para fora do ⓘ e do balão.
  const aoSairDoFoco = () => setTimeout(() => {
    if (foraDe(document.activeElement, envolve.current, balao.current) && (origem === 'teclado' || origem === 'toque')) fechar();
  }, 0);
  const doMouse = web ? { onPointerEnter: entrar, onPointerLeave: sair, onBlur: aoSairDoFoco } : {};

  return (
    <View ref={envolve} collapsable={false} style={[estilos.envolve, { marginVertical: meio }, aberto && estilos.porCima]} {...doMouse}>
      <Pressable
        ref={botao}
        accessibilityRole="button"
        accessibilityLabel={ROTULO}
        accessibilityHint={web ? undefined : texto}
        aria-describedby={web ? idDoTexto : undefined}
        aria-haspopup="dialog"
        aria-expanded={aberto}
        aria-controls={web && aberto ? idDoBalao : undefined}
        accessibilityState={{ expanded: aberto }}
        {...({ dataSet: { dica: 'clicar' } } as object)}
        onPress={() => (aberto ? fechar() : abrir('toque'))}
        onFocus={() => {
          if (devolvendo.current || !elementoDaWeb(botao.current)?.matches(':focus-visible')) return;
          if (aberto) setOrigem('teclado');
          else abrir('teclado');
        }}
        style={estilos.alvo}>
        {(estado) => (
          <View style={[estilos.desenho, { backgroundColor: sobre(estado) || aberto ? cores.sobreNaFaixa : 'transparent' }]}>
            <Info size={18} color={aberto ? cores.texto : cores.textoSuave} strokeWidth={2} />
          </View>
        )}
      </Pressable>
      {/* A descrição do ⓘ (alvo do `aria-describedby`) fica sempre no DOM, oculta; o balão só existe aberto. */}
      {web ? <View id={idDoTexto} style={estilos.oculto}><Texto>{[texto, ...(itens ?? []).map((i) => (typeof i.texto === 'string' ? i.texto : ''))].join(' ')}</Texto></View> : null}
      {aberto ? (
        <BalaoAncorado ancora={botao} balaoRef={balao} aoFechar={() => fechar()} largura={LARGURA_DO_BALAO} estilo={[estilos.balao, caixa]}
          propsDoBalao={{ id: idDoBalao, role: 'dialog', 'aria-label': ROTULO, accessibilityViewIsModal: !web,
            ...(web ? { onPointerEnter: entrar, onPointerLeave: sair, onBlur: aoSairDoFoco } : {}) }}>
          {conteudo}
        </BalaoAncorado>
      ) : null}
    </View>
  );
}

/**
 * "Saiba mais": o link de texto do app (`LinkTexto`), com o fechar do balão antes de sair. A mesma guarda de saída:
 * com alteração pendente pergunta antes; Ctrl+clique abre outra guia e o balão fecha do mesmo jeito.
 */
function SaibaMais({ href, aoTocar }: { href: Href; aoTocar: () => void }) {
  const { cores } = useTema();
  const caminho = usePathname();
  const { confirmar, pendente } = useSaidaGuardada();
  return (
    <Link href={href} accessibilityRole="link" style={estilos.alvoDoLink}
      onPress={(clique: CliqueDoNavegador & { preventDefault?: () => void }) => {
        aoTocar();
        if (mesmaTela(caminho, href)) {
          clique.preventDefault?.();
          return;
        }
        if (!pendente() || deixarParaONavegador(clique)) return;
        clique.preventDefault?.();
        confirmar(() => router.navigate(href));
      }}>
      <Texto style={[estilos.link, { color: cores.texto }]}>Saiba mais</Texto>
    </Link>
  );
}

const estilos = StyleSheet.create({
  envolve: { position: 'relative', flexShrink: 0 },
  porCima: { zIndex: 10 },
  comItens: { gap: espaco(1.5) },
  alvo: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  desenho: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  balao: { borderRadius: RAIO, paddingHorizontal: espaco(2), paddingTop: espaco(1.5), paddingBottom: espaco(1.5), gap: espaco(0.5) },
  oculto: { display: 'none' },
  alvoDoLink: { minHeight: ALVO_TOQUE, paddingVertical: 11, justifyContent: 'center', alignSelf: 'flex-start', marginBottom: -espaco(1) },
  link: { fontFamily: fontes.semi, textDecorationLine: 'underline' },
});
